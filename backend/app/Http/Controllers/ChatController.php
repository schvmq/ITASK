<?php

namespace App\Http\Controllers;

use App\Events\MessageDeleted;
use App\Events\MessageRestored;
use App\Events\MessageSent;
use App\Events\MessagesRead;
use App\Models\Activity;
use App\Models\Chat;
use App\Models\ChatReadState;
use App\Models\ChatUserPreference;
use App\Models\Committee;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Notifications\NewChatMessageNotification;
use App\Notifications\TaskAssignedNotification;
use App\Services\Chat\ChatAuthorizationService;
use App\Services\Chat\ChatConversationListService;
use App\Services\Chat\ChatProvisioningService;
use App\Services\Notifications\NotificationService;
use App\Services\ProjectProgressService;
use App\Services\SharedPropsService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ChatController extends Controller
{
    public function __construct(
        protected ProjectProgressService $progressService,
        protected ?ChatAuthorizationService $authService = null,
        protected ?ChatProvisioningService $provisioningService = null,
        protected ?ChatConversationListService $conversationListService = null
    ) {
        $this->authService = $this->authService ?? app(ChatAuthorizationService::class);
        $this->provisioningService = $this->provisioningService ?? app(ChatProvisioningService::class);
        $this->conversationListService = $this->conversationListService ?? app(ChatConversationListService::class);
    }

    /**
     * Display the Project Group Chats interface.
     * Enforces that only active project members can view chats.
     * No direct messages exist.
     */
    public function index(Request $request, ?int $projectId = null): Response|JsonResponse
    {
        $user = $request->user();
        if ($user) {
            Cache::put("user_online_{$user->id}", true, now()->addMinutes(2));
        }

        // Lazy-loaded sidebar data closure (cached in TabCache::MESSAGES to avoid per-visit N+1)
        $sidebarData = null;
        $getSidebarData = function () use (&$sidebarData, $user) {
            if ($sidebarData !== null) {
                return $sidebarData;
            }

            $sidebarData = \App\Services\Cache\TabCache::rememberUser(
                \App\Services\Cache\TabCache::MESSAGES,
                $user->id,
                \App\Services\Cache\TabCache::DEFAULT_TTL_SECONDS,
                function () use ($user) {
                    // 1. Fetch active projects where user is explicitly authorized for the Event Leadership Chat
                    $projects = Project::query()
                        ->whereNull('deleted_at')
                        ->where(function ($q) use ($user) {
                            $q->where('created_by', $user->id)
                                ->orWhereHas('roleAssignments', fn ($rq) => $rq->where('user_id', $user->id))
                                ->orWhereHas('coChairDesignations', fn ($cq) => $cq->where('user_id', $user->id)->whereNull('committee_id'));
                        })
                        ->with([
                            'chat.latestMessage.sender:id,name,email',
                            'chat.latestMessage.task',
                            'roleAssignments.user:id,name,email',
                            'coChairDesignations:id,project_id,user_id,committee_id',
                            'creator:id,name,email',
                        ])
                        ->get()
                        ->filter(fn (Project $p) => $this->authService->canAccessEventChat($user, $p))
                        ->values();

                    // Ensure each eligible project has a group chat (idempotent)
                    $chatIds = collect();
                    foreach ($projects as $project) {
                        $chat = $project->chat;
                        if (! $chat) {
                            $chat = Chat::create([
                                'project_id' => $project->id,
                                'archived_at' => $project->status === Project::STATUS_ARCHIVED ? now() : null,
                            ]);

                            $chat->messages()->create([
                                'sender_id' => null,
                                'type' => Message::TYPE_SYSTEM,
                                'body' => 'Group chat created. Everyone in this event can message here.',
                            ]);

                            $chat->load('latestMessage');
                            $project->setRelation('chat', $chat);
                        }
                        $chatIds->push($chat->id);
                    }

                    // Batch preferences and unread counts in 2 queries instead of 3*N queries
                    $prefsByChatId = $chatIds->isNotEmpty()
                        ? ChatUserPreference::where('user_id', $user->id)
                            ->whereIn('chat_id', $chatIds)
                            ->get()
                            ->keyBy('chat_id')
                        : collect();

                    $unreadCountsByChatId = $chatIds->isNotEmpty()
                        ? DB::table('messages as m')
                            ->leftJoin('chat_read_states as crs', function ($join) use ($user) {
                                $join->on('crs.chat_id', '=', 'm.chat_id')
                                    ->where('crs.user_id', '=', $user->id);
                            })
                            ->whereIn('m.chat_id', $chatIds)
                            ->where(function ($mq) use ($user) {
                                $mq->where('m.sender_id', '!=', $user->id)
                                    ->orWhereNull('m.sender_id');
                            })
                            ->whereNull('m.deleted_at')
                            ->where(function ($q) {
                                $q->where(function ($inner) {
                                    $inner->whereNotNull('crs.last_read_message_id')
                                        ->whereColumn('m.id', '>', 'crs.last_read_message_id');
                                })
                                ->orWhere(function ($inner) {
                                    $inner->whereNull('crs.last_read_message_id')
                                        ->whereNotNull('crs.read_at')
                                        ->whereColumn('m.created_at', '>', 'crs.read_at');
                                })
                                ->orWhereNull('crs.chat_id')
                                ->orWhere(function ($inner) {
                                    $inner->whereNull('crs.last_read_message_id')
                                        ->whereNull('crs.read_at');
                                });
                            })
                            ->selectRaw('m.chat_id, COUNT(*) as unread_count')
                            ->groupBy('m.chat_id')
                            ->pluck('unread_count', 'm.chat_id')
                        : collect();

                    // 2. Map items cleanly in memory
                    $chatItems = $projects->map(function (Project $project) use ($user, $prefsByChatId, $unreadCountsByChatId) {
                        $chat = $project->chat;
                        $pref = $prefsByChatId->get($chat->id);
                        $unreadCount = (int) ($unreadCountsByChatId->get($chat->id) ?? 0);

                        $isPinned = (bool) ($pref?->is_pinned ?? false);
                        $isMuted = (bool) ($pref?->is_muted ?? false);

                        // Active members count
                        $memberCount = $project->roleAssignments->pluck('user_id')
                            ->concat($project->coChairDesignations->whereNull('committee_id')->pluck('user_id'))
                            ->push($project->created_by)
                            ->unique()
                            ->count();

                        // Format preview text
                        $latestMsg = $chat->latestMessage;
                        $preview = 'No messages yet';
                        $previewTime = null;

                        if ($latestMsg) {
                            $isDeleted = $latestMsg->trashed();
                            $previewTime = $latestMsg->created_at->toISOString();

                            if ($isDeleted) {
                                $preview = 'This message was deleted';
                            } elseif ($latestMsg->type === Message::TYPE_SYSTEM || ! $latestMsg->sender_id) {
                                $body = $latestMsg->body;
                                if (str_starts_with($body, 'Project chat created')) {
                                    $body = 'Group chat created. Everyone in this event can message here.';
                                }
                                $preview = $body;
                            } elseif ($latestMsg->type === Message::TYPE_TASK || $latestMsg->task_id) {
                                $taskTitle = $latestMsg->task?->title ?? 'New Task';
                                $senderName = (int) $latestMsg->sender_id === (int) $user->id ? 'You' : ($latestMsg->sender?->name ?? 'Teammate');
                                $preview = "{$senderName} assigned task: {$taskTitle}";
                            } elseif ($latestMsg->attachment_name) {
                                $senderName = (int) $latestMsg->sender_id === (int) $user->id ? 'You' : ($latestMsg->sender?->name ?? 'Teammate');
                                $preview = "{$senderName} shared a file: {$latestMsg->attachment_name}";
                            } else {
                                $senderName = (int) $latestMsg->sender_id === (int) $user->id ? 'You' : ($latestMsg->sender?->name ?? 'Teammate');
                                $preview = "{$senderName}: {$latestMsg->body}";
                            }
                        }

                        $isArchived = $project->status === Project::STATUS_ARCHIVED || $chat->archived_at !== null;

                        return [
                            'id' => $chat->id,
                            'chat_id' => $chat->id,
                            'conversation_id' => $chat->id,
                            'project_id' => $project->id,
                            'title' => $project->title,
                            'name' => $project->title,
                            'type' => 'project',
                            'is_archived' => $isArchived,
                            'is_pinned' => $isPinned,
                            'is_muted' => $isMuted,
                            'member_count' => $memberCount,
                            'unread_count' => max(0, $unreadCount),
                            'preview' => $preview,
                            'preview_time' => $previewTime,
                            'updated_at' => $latestMsg?->created_at?->toISOString() ?? $project->updated_at->toISOString(),
                        ];
                    });

                    // Split into active and archived chats
                    $activeChats = $chatItems->filter(fn ($c) => ! $c['is_archived'])
                        ->sort(function ($a, $b) {
                            if ($a['is_pinned'] !== $b['is_pinned']) {
                                return $b['is_pinned'] ? 1 : -1;
                            }

                            return strcmp($b['updated_at'], $a['updated_at']);
                        })
                        ->values();

                    $archivedChats = $chatItems->filter(fn ($c) => $c['is_archived'])
                        ->sortByDesc('updated_at')
                        ->values();

                    $totalUnreadMessages = $chatItems->sum('unread_count');

                    return [
                        'activeChats' => $activeChats,
                        'archivedChats' => $archivedChats,
                        'totalUnreadCount' => $totalUnreadMessages,
                    ];
                },
                'legacy_sidebar'
            );

            return $sidebarData;
        };

        // 3. Determine Selected / Active Chat and User Projects
        $userProjects = Project::query()
            ->whereNull('deleted_at')
            ->where(function ($q) use ($user) {
                $q->where('created_by', $user->id)
                    ->orWhereHas('roleAssignments', fn ($rq) => $rq->where('user_id', $user->id))
                    ->orWhereHas('coChairDesignations', fn ($cq) => $cq->where('user_id', $user->id));
            })
            ->with([
                'committees:id,project_id,name',
                'chats:id,project_id,committee_id,type',
                'roleAssignments.user:id,name,email',
                'coChairDesignations:id,project_id,committee_id,user_id',
                'creator:id,name,email',
            ])
            ->orderByDesc('updated_at')
            ->get();

        // Provision missing event/committee chats only when not already present
        $provisionedAny = false;
        foreach ($userProjects as $proj) {
            $hasEventChat = $proj->chats->contains('type', Chat::TYPE_EVENT);
            if (! $hasEventChat) {
                $this->provisioningService->getOrCreateEventChat($proj);
                $provisionedAny = true;
            }
            $existingCommitteeIds = $proj->chats
                ->where('type', Chat::TYPE_COMMITTEE)
                ->pluck('committee_id')
                ->all();
            foreach ($proj->committees as $committee) {
                if (! in_array($committee->id, $existingCommitteeIds, true)) {
                    $this->provisioningService->getOrCreateCommitteeChat($proj, $committee);
                    $provisionedAny = true;
                }
            }
        }
        if ($provisionedAny) {
            ChatConversationListService::forgetForUser($user->id);
        }

        // Reuse cached conversation list across all user projects before selecting default chat
        $allEventConversationsData = $this->conversationListService->getCachedAllEventConversationsPayload($user, $userProjects);

        $explicitConversationParam = $request->query('conversation');
        $targetProjectParam = $projectId ?? $request->query('project');
        $selectedChat = null;

        if ($explicitConversationParam) {
            $candidateChat = Chat::query()
                ->where('id', $explicitConversationParam)
                ->with(['project.creator', 'project.roleAssignments.user', 'project.coChairDesignations', 'committee', 'directUser1', 'directUser2'])
                ->first();

            if (! $candidateChat || ! $this->authService->canAccessChat($user, $candidateChat)) {
                abort(404, "This chat isn't available. You may have been removed from the project.");
            }

            $selectedChat = $candidateChat;
        } elseif ($targetProjectParam) {
            $candidateChat = Chat::query()
                ->where('project_id', $targetProjectParam)
                ->where('type', Chat::TYPE_EVENT)
                ->with(['project.creator', 'project.roleAssignments.user', 'project.coChairDesignations', 'committee', 'directUser1', 'directUser2'])
                ->first();

            if (! $candidateChat) {
                $candidateChat = Chat::query()
                    ->where('id', $targetProjectParam)
                    ->with(['project.creator', 'project.roleAssignments.user', 'project.coChairDesignations', 'committee', 'directUser1', 'directUser2'])
                    ->first();
            }

            if (! $candidateChat || ! $this->authService->canAccessChat($user, $candidateChat)) {
                abort(404, "This chat isn't available. You may have been removed from the project.");
            }

            $selectedChat = $candidateChat;
        } else {
            // Find the first accessible chat ID directly from the cached conversation list (0 extra queries)
            $firstAccessibleChatId = null;
            foreach ($allEventConversationsData as $entry) {
                $convs = $entry['conversations'] ?? [];
                $eventChat = $convs['event_chat'] ?? null;
                if (! empty($eventChat['id'])) {
                    $firstAccessibleChatId = $eventChat['id'];
                    break;
                }
                $committeeChats = $convs['committee_chats'] ?? [];
                $firstComm = is_iterable($committeeChats) ? collect($committeeChats)->first() : null;
                if (! empty($firstComm['id'])) {
                    $firstAccessibleChatId = $firstComm['id'];
                    break;
                }
                $directChats = $convs['direct_chats'] ?? [];
                $firstDirect = is_iterable($directChats) ? collect($directChats)->first() : null;
                if (! empty($firstDirect['id'])) {
                    $firstAccessibleChatId = $firstDirect['id'];
                    break;
                }
            }

            if ($firstAccessibleChatId) {
                $selectedChat = Chat::with(['project.creator', 'project.roleAssignments.user', 'project.coChairDesignations', 'committee', 'directUser1', 'directUser2'])
                    ->find($firstAccessibleChatId);
            }
        }

        // 4. Load Active Chat Messages, Receipts, and Details
        $messages = [];
        $activeChatData = null;

        if ($selectedChat) {
            $project = $selectedChat->project;

            // Access check: Active members only
            if (!$selectedChat->hasActiveMember($user->id)) {
                abort(403, "This chat isn't available. You may have been removed from the project.");
            }

            // Message query: New members see full history per Requirement 1.3
            $messagesQuery = $selectedChat->messages()
                ->withTrashed()
                ->with(['sender:id,name,email', 'task.assignees:id,name', 'task.assignee:id,name', 'task.activity'])
                ->orderBy('created_at', 'asc');

            if (!Chat::NEW_MEMBERS_SEE_HISTORY) {
                $assignment = $project->roleAssignments()->where('user_id', $user->id)->first();
                if ($assignment) {
                    $messagesQuery->where('created_at', '>=', $assignment->created_at);
                }
            }

            $messages = $messagesQuery->get()->map(function (Message $m) use ($user, $project) {
                $isDeleted = $m->trashed();
                $taskData = null;

                if (!$isDeleted && $m->task) {
                    $t = $m->task;
                    if ($t->activity && (int) $t->activity->project_id === (int) $project->id) {
                        $t->activity->setRelation('project', $project);
                    }
                    if (\Illuminate\Support\Facades\Gate::forUser($user)->allows('view', $t)) {
                        $assignees = $t->assignees->isNotEmpty()
                            ? $t->assignees->map(fn($u) => ['id' => $u->id, 'name' => $u->name])->values()
                            : ($t->assignee ? [['id' => $t->assignee->id, 'name' => $t->assignee->name]] : []);

                        $taskData = [
                            'id' => $t->id,
                            'title' => $t->title,
                            'description' => $t->description,
                            'status' => $t->status,
                            'priority' => $t->priority ?? 'Medium',
                            'due_date' => $t->due_date ? Carbon::parse($t->due_date)->format('M d, Y') : null,
                            'assignees' => $assignees,
                            'action_url' => $t->activity ? route('projects.committees.activities.show', [
                                'project' => $t->activity->project_id,
                                'committee' => $t->activity->committee_id,
                                'activity' => $t->activity->id,
                            ]) : null,
                        ];
                    } else {
                        $taskData = [
                            'is_unavailable' => true,
                        ];
                    }
                } elseif ($m->task_id && !$m->task) {
                    $taskData = [
                        'is_unavailable' => true,
                    ];
                }

                return [
                    'id' => $m->id,
                    'chat_id' => $m->chat_id,
                    'conversation_id' => $m->chat_id,
                    'sender_id' => $m->sender_id,
                    'type' => $m->type ?? ($m->sender_id === null ? 'system' : 'text'),
                    'body' => $isDeleted ? '' : ($m->body ?? ''),
                    'is_deleted' => $isDeleted,
                    'task_id' => $isDeleted ? null : $m->task_id,
                    'task' => $isDeleted ? null : $taskData,
                    'attachment_path' => $isDeleted ? null : $m->attachment_path,
                    'attachment_name' => $isDeleted ? null : $m->attachment_name,
                    'attachment_type' => $isDeleted ? null : $m->attachment_type,
                    'attachment_size' => $isDeleted ? null : $m->attachment_size,
                    'created_at' => $m->created_at->toISOString(),
                    'sender' => $m->sender ? [
                        'id' => $m->sender->id,
                        'name' => $m->sender->name,
                        'email' => $m->sender->email,
                        'avatar_url' => $m->sender->avatar_url,
                    ] : null,
                ];
            });

            // Active Members with roles and read receipts
            $allActiveMembers = $selectedChat->getActiveMembers();
            $readStates = ChatReadState::where('chat_id', $selectedChat->id)->get()->keyBy('user_id');

            // Load relations to compute accurate Chapter 1 roles
            $project->loadMissing([
                'committees',
                'coChairDesignations.committee',
                'roleAssignments.committee',
            ]);

            $participants = $allActiveMembers->map(function (User $u) use ($project, $readStates, $user) {
                $isOverallChair = (int) $project->created_by === (int) $u->id
                    || $project->roleAssignments->contains(fn($a) => (int) $a->user_id === (int) $u->id && $a->isLeader());

                $eventCoChair = $project->coChairDesignations->first(
                    fn($d) => (int) $d->user_id === (int) $u->id && $d->committee_id === null
                );

                $committeeCoChair = $project->coChairDesignations->first(
                    fn($d) => (int) $d->user_id === (int) $u->id && $d->committee_id !== null
                );

                $staffAssignment = $project->roleAssignments->first(
                    fn($a) => (int) $a->user_id === (int) $u->id && $a->isStaff()
                );

                $memberAssignment = $project->roleAssignments->first(
                    fn($a) => (int) $a->user_id === (int) $u->id && $a->isMember()
                );

                if ($isOverallChair) {
                    $role = 'Chairperson';
                    $roleLabel = 'Chairperson';
                    $roleType = 'overall_chair';
                    $committeeName = null;
                } elseif ($eventCoChair) {
                    $role = 'Co-Chair';
                    $roleLabel = 'Co-Chair';
                    $roleType = 'event_co_chair';
                    $committeeName = null;
                } elseif ($committeeCoChair) {
                    $commName = $committeeCoChair->committee?->name;
                    $role = $commName ? "Committee Co-Chair · {$commName}" : 'Committee Co-Chair';
                    $roleLabel = 'Committee Co-Chair';
                    $roleType = 'committee_co_chair';
                    $committeeName = $commName;
                } elseif ($staffAssignment) {
                    $commName = $staffAssignment->committee?->name;
                    $role = $commName ? "Committee Chair · {$commName}" : 'Committee Chair';
                    $roleLabel = 'Committee Chair';
                    $roleType = 'chairperson';
                    $committeeName = $commName;
                } elseif ($memberAssignment) {
                    $commName = $memberAssignment->committee?->name;
                    $role = $commName ? "Member · {$commName}" : 'Member';
                    $roleLabel = 'Member';
                    $roleType = 'member';
                    $committeeName = $commName;
                } else {
                    $role = 'Member';
                    $roleLabel = 'Member';
                    $roleType = 'member';
                    $committeeName = null;
                }

                $userReadState = $readStates->get($u->id);

                return [
                    'id' => $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'avatar_url' => $u->avatar_url,
                    'role' => $role,
                    'role_label' => $roleLabel,
                    'role_type' => $roleType,
                    'committee_name' => $committeeName,
                    'is_online' => (int) $u->id === (int) $user->id || Cache::has("user_online_{$u->id}"),
                    'last_read_message_id' => $userReadState?->last_read_message_id,
                    'last_read_at' => $userReadState?->read_at?->toISOString(),
                ];
            })->values();

            // Shared files from non-deleted messages
            $sharedFiles = $selectedChat->messages()
                ->whereNotNull('attachment_name')
                ->latest()
                ->take(8)
                ->get(['id', 'attachment_name', 'attachment_path', 'attachment_type', 'attachment_size', 'created_at'])
                ->map(fn($m) => [
                    'id' => $m->id,
                    'name' => $m->attachment_name,
                    'type' => $m->attachment_type,
                    'size' => $m->attachment_size,
                    'download_url' => route('chat.attachments.download', $m->id),
                    'created_at' => $m->created_at->toISOString(),
                ]);

            // Pinned tasks strictly scoped to active chat committee & viewer permissions
            $pinnedTasks = Task::query()
                ->whereHas('activity', function ($q) use ($project, $selectedChat) {
                    $q->where('project_id', $project->id);
                    if ($selectedChat->type === Chat::TYPE_COMMITTEE && $selectedChat->committee_id) {
                        $q->where('committee_id', $selectedChat->committee_id);
                    }
                })
                ->with(['assignee:id,name', 'activity.committee.roleAssignments', 'activity.committee.coChairDesignations'])
                ->latest()
                ->take(15)
                ->get()
                ->each(function (Task $t) use ($project) {
                    if ($t->activity) {
                        $t->activity->setRelation('project', $project);
                        if ($t->activity->committee) {
                            $t->activity->committee->setRelation('project', $project);
                        }
                    }
                })
                ->filter(fn (Task $t) => \Illuminate\Support\Facades\Gate::forUser($user)->allows('view', $t))
                ->take(5)
                ->map(fn($t) => [
                    'id' => (string) $t->id,
                    'title' => $t->title,
                    'status' => $t->status,
                    'priority' => $t->priority ?? 'Medium',
                    'due_date_formatted' => $t->due_date ? $t->due_date->format('M d') : 'No date',
                    'assignee_name' => $t->assignee?->name ?? 'Unassigned',
                    'action_url' => $t->activity ? route('projects.committees.activities.show', [
                        'project' => $t->activity->project_id,
                        'committee' => $t->activity->committee_id,
                        'activity' => $t->activity->id,
                    ]) : null,
                ]);

            // Project progress
            $prog = $this->progressService->calculateProjectProgress($project);
            $projectInfo = [
                'id' => (string) $project->id,
                'title' => $project->title,
                'progress' => $prog['progress'] ?? 0,
                'total_tasks' => $prog['total_tasks'] ?? 0,
                'completed_tasks' => $prog['completed_tasks'] ?? 0,
            ];

            $pref = ChatUserPreference::where('chat_id', $selectedChat->id)->where('user_id', $user->id)->first();
            $defaultTitle = match ($selectedChat->type) {
                Chat::TYPE_EVENT => "{$project->title} — Event Leadership",
                Chat::TYPE_COMMITTEE => $selectedChat->committee?->name ?? 'Committee',
                Chat::TYPE_DIRECT => $selectedChat->getOtherDirectUser($user->id)?->name ?? 'Direct Message',
                default => $project->title,
            };
            $chatTitle = $selectedChat->name ?: $defaultTitle;

            $activeChatData = [
                'id' => $selectedChat->id,
                'chat_id' => $selectedChat->id,
                'conversation_id' => $selectedChat->id,
                'project_id' => $project->id,
                'committee_id' => $selectedChat->committee_id,
                'title' => $chatTitle,
                'name' => $chatTitle,
                'custom_name' => $selectedChat->name,
                'avatar_url' => $selectedChat->avatar_url,
                'type' => $selectedChat->type ?? Chat::TYPE_EVENT,
                'is_archived' => $selectedChat->isArchived(),
                'is_pinned' => $pref?->is_pinned ?? false,
                'is_muted' => $pref?->is_muted ?? false,
                'is_leader' => $selectedChat->isLeader($user->id),
                'can_create_task' => $this->canCreateTaskInChat($user, $selectedChat),
                'project' => $projectInfo,
                'participants' => $participants,
                'shared_files' => $sharedFiles,
                'pinned_tasks' => $pinnedTasks,
            ];
        }

        // Current event members for @mentions and task assignment (with roles)
        $projectMembers = $participants ?? [];

        $activeProject = $selectedChat?->project ?? $userProjects->first();
        $currentProjectData = $activeProject ? [
            'id' => $activeProject->id,
            'title' => $activeProject->title,
        ] : null;
        $userProjectsData = $userProjects->map(fn (Project $p) => [
            'id' => $p->id,
            'title' => $p->title,
        ])->values();
        $eventConversationsData = $activeProject
            ? ($allEventConversationsData->firstWhere('project.id', $activeProject->id)['conversations']
                ?? $this->conversationListService->buildEventConversationsPayload($user, $activeProject))
            : null;

        if ($request->wantsJson() && !$request->header('X-Inertia')) {
            if ($request->boolean('slim')) {
                return response()->json([
                    'active_chat' => $activeChatData,
                    'messages' => $messages,
                    'project_members' => $projectMembers,
                    'auth_user_id' => $user->id,
                ]);
            }

            $sidebar = $getSidebarData();
            return response()->json([
                'chats' => $sidebar['activeChats'],
                'archived_chats' => $sidebar['archivedChats'],
                'active_chat' => $activeChatData,
                'messages' => $messages,
                'project_members' => $projectMembers,
                'auth_user_id' => $user->id,
                'total_unread_count' => $sidebar['totalUnreadCount'],
                'current_project' => $currentProjectData,
                'user_projects' => $userProjectsData,
                'event_conversations' => $eventConversationsData,
                'all_event_conversations' => $allEventConversationsData,
            ]);
        }

        return Inertia::render('Chat/Index', [
            'chats' => fn() => $getSidebarData()['activeChats'],
            'archivedChats' => fn() => $getSidebarData()['archivedChats'],
            'conversations' => fn() => $getSidebarData()['activeChats'], // backward-compat prop alias
            'activeChat' => $activeChatData,
            'activeConversation' => $activeChatData, // backward-compat prop alias
            'messages' => $messages,
            'projectMembers' => $projectMembers,
            'authUserId' => $user->id,
            'totalUnreadCount' => fn() => $getSidebarData()['totalUnreadCount'],
            'currentProject' => $currentProjectData,
            'userProjects' => $userProjectsData,
            'eventConversations' => $eventConversationsData,
            'allEventConversations' => $allEventConversationsData,
        ]);
    }

    /**
     * Determine whether the user can create tasks from messages in this chat.
     * Strictly scoped to the owning Committee Chair inside a committee conversation.
     */
    protected function canCreateTaskInChat(User $user, Chat $chat): bool
    {
        $taskAuth = app(\App\Services\Authorization\AuthorizationService::class);
        if ($taskAuth->isAdmin($user) || $chat->type !== Chat::TYPE_COMMITTEE) {
            return false;
        }

        $committee = $chat->relationLoaded('committee') ? $chat->committee : $chat->committee()->first();
        if (! $committee) {
            return false;
        }

        return $taskAuth->isStaffInCommittee($user, $committee);
    }

    /**
     * Resolves a Chat instance from either a Chat model, a chat ID, or a project ID.
     */
    protected function resolveChat($chat): Chat
    {
        if ($chat instanceof Chat) {
            return $chat;
        }

        $resolved = Chat::where('id', $chat)->first()
            ?: Chat::where('project_id', $chat)->first();

        if (!$resolved) {
            $project = Project::find($chat);
            if ($project) {
                $resolved = Chat::firstOrCreate([
                    'project_id' => $project->id,
                ], [
                    'archived_at' => $project->status === Project::STATUS_ARCHIVED ? now() : null,
                ]);
            }
        }

        if (!$resolved) {
            abort(404, 'Chat not found.');
        }

        return $resolved;
    }

    /**
     * Send a message in the project group chat.
     */
    public function store(Request $request, $chat)
    {
        $user = $request->user();
        if ($user) {
            Cache::put("user_online_{$user->id}", true, now()->addMinutes(2));
        }
        $chat = $this->resolveChat($chat);

        // 1. Enforce active project membership
        if (!$chat->hasActiveMember($user->id)) {
            abort(403, 'You are not a member of this project.');
        }

        // 2. Enforce archived read-only check
        if ($chat->isArchived()) {
            abort(403, 'This project is archived. Messages are read-only.');
        }

        // 3. Validate input
        $validated = $request->validate([
            'body' => ['nullable', 'string', 'max:5000'],
            'file' => [
                'nullable',
                'file',
                'max:10240', // 10MB limit
                'mimes:jpg,jpeg,png,gif,webp,pdf,doc,docx,xls,xlsx,ppt,pptx,txt,zip,csv',
            ],
        ]);

        $body = isset($validated['body']) ? trim($validated['body']) : '';
        $hasFile = $request->hasFile('file') && $request->file('file') !== null;

        if ($body === '' && !$hasFile) {
            if ($request->wantsJson() || $request->expectsJson() || $request->ajax() || $request->header('X-Requested-With') === 'XMLHttpRequest') {
                return response()->json(['message' => 'Message or attachment is required.'], 422);
            }
            return back()->withErrors(['body' => 'Message or attachment is required.']);
        }

        $attachmentPath = null;
        $attachmentName = null;
        $attachmentType = null;
        $attachmentSize = null;

        if ($hasFile) {
            $file = $request->file('file');
            if (!$file->isValid()) {
                return response()->json(['message' => 'The uploaded file is invalid or exceeded upload limits.'], 422);
            }
            $attachmentPath = Storage::disk('local')->putFile('chat_attachments', $file);
            $attachmentName = $file->getClientOriginalName();
            $attachmentType = $file->getClientMimeType() ?: 'application/octet-stream';
            $attachmentSize = $file->getSize();
        }

        // 4. Create message & update sender read receipt in transaction
        $message = DB::transaction(function () use ($chat, $user, $body, $attachmentPath, $attachmentName, $attachmentType, $attachmentSize) {
            $msgType = $attachmentPath ? Message::TYPE_FILE : Message::TYPE_TEXT;

            $msg = $chat->messages()->create([
                'sender_id' => $user->id,
                'type' => $msgType,
                'body' => $body,
                'attachment_path' => $attachmentPath,
                'attachment_name' => $attachmentName,
                'attachment_type' => $attachmentType,
                'attachment_size' => $attachmentSize,
            ]);

            // Advance sender's read marker
            ChatReadState::updateOrCreate(
                ['chat_id' => $chat->id, 'user_id' => $user->id],
                ['last_read_message_id' => $msg->id, 'read_at' => now()]
            );

            $chat->touch();

            return $msg;
        });

        // 5. Broadcast in real time
        try {
            broadcast(new MessageSent($message))->toOthers();
        } catch (\Throwable $e) {
            report($e);
        }

        // 6. Dispatch notifications & invalidate sidebar/unread caches for eligible participants
        try {
            ChatConversationListService::forgetForUser($user->id);
            $participants = $this->authService->getEligibleParticipants($chat);
            foreach ($participants as $participant) {
                if ((int) $participant->id === (int) $user->id) {
                    continue;
                }
                SharedPropsService::forgetMessageCountCache($participant->id);
                ChatConversationListService::forgetForUser($participant->id);
                if ($this->shouldNotifyParticipant($chat, $message, $participant)) {
                    $participant->notify(new NewChatMessageNotification($message, $chat));
                    NotificationService::forgetForUser($participant->id);
                }
            }
        } catch (\Throwable $e) {
            report($e);
        }

        $responseData = [
            'id' => $message->id,
            'chat_id' => $message->chat_id,
            'conversation_id' => $message->chat_id,
            'sender_id' => $message->sender_id,
            'type' => $message->type,
            'body' => $message->body,
            'attachment_path' => $message->attachment_path,
            'attachment_name' => $message->attachment_name,
            'attachment_type' => $message->attachment_type,
            'attachment_size' => $message->attachment_size,
            'is_deleted' => false,
            'created_at' => $message->created_at->toISOString(),
            'sender' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
        ];

        if ($request->wantsJson() || $request->expectsJson() || $request->ajax() || $request->header('X-Requested-With') === 'XMLHttpRequest') {
            return response()->json($responseData);
        }

        return redirect()->route('messages.index', ['projectId' => $chat->project_id]);
    }

    /**
     * Mark messages in a chat as read.
     * Enforces server time and strictly advances forward (never moves backward).
     */
    public function markAsRead(Request $request, $chat): JsonResponse
    {
        $user = $request->user();
        if ($user) {
            Cache::put("user_online_{$user->id}", true, now()->addMinutes(2));
        }
        $chat = $this->resolveChat($chat);

        if (!$chat->hasActiveMember($user->id)) {
            abort(403, 'You are not a member of this project.');
        }

        $validated = $request->validate([
            'last_read_message_id' => ['nullable', 'integer'],
        ]);

        $readState = ChatReadState::firstOrCreate(
            ['chat_id' => $chat->id, 'user_id' => $user->id]
        );

        $newMsgId = $validated['last_read_message_id'] ?? null;
        $currentMsgId = $readState->last_read_message_id;

        // Never move receipt backward
        $shouldUpdateMsgId = $newMsgId && (!$currentMsgId || $newMsgId > $currentMsgId);
        $readAt = now();

        $updateData = ['read_at' => $readAt];
        if ($shouldUpdateMsgId) {
            $updateData['last_read_message_id'] = $newMsgId;
        }

        $readState->update($updateData);

        // Broadcast to other participants
        try {
            broadcast(new MessagesRead(
                chatId: $chat->id,
                userId: $user->id,
                lastReadMessageId: $shouldUpdateMsgId ? $newMsgId : $currentMsgId,
                readAt: $readAt->toISOString(),
                userName: $user->name
            ))->toOthers();
        } catch (\Throwable $e) {
            report($e);
        }

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'last_read_message_id' => $readState->fresh()->last_read_message_id,
            'read_at' => $readState->fresh()->read_at?->toISOString(),
        ]);
    }

    /**
     * Soft delete a message.
     * Enforces server-side permissions: Sender, Event Chairperson (in Event Chat), or Committee Chair (in Committee Chat).
     */
    public function destroyMessage(Request $request, $chat, Message $message): JsonResponse
    {
        $user = $request->user();
        $chat = $this->resolveChat($chat);

        if (!$chat->hasActiveMember($user->id)) {
            abort(403, 'You are not a member of this project.');
        }

        if ((int) $message->chat_id !== (int) $chat->id) {
            abort(404, 'Message does not belong to this chat.');
        }

        // Conversation-specific moderation: Sender, or Event Overall Chair, or Committee Chairperson
        if (!$this->authService->canDeleteMessage($user, $message, $chat)) {
            abort(403, 'You do not have permission to delete this message.');
        }

        // Soft delete message (task stays intact if message contained task card)
        $message->delete();

        // Broadcast MessageDeleted
        try {
            broadcast(new MessageDeleted($chat->id, $message->id))->toOthers();
        } catch (\Throwable $e) {
            report($e);
        }

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'message_id' => $message->id,
        ]);
    }

    /**
     * Restore a soft-deleted message within the 5-second Undo flow.
     */
    public function restoreMessage(Request $request, $chat, int $messageId): JsonResponse
    {
        $user = $request->user();
        $chat = $this->resolveChat($chat);

        if (!$chat->hasActiveMember($user->id)) {
            abort(403, 'You are not a member of this project.');
        }

        $message = $chat->messages()->withTrashed()->findOrFail($messageId);

        if (!$this->authService->canRestoreMessage($user, $message, $chat)) {
            abort(403, 'You do not have permission to restore this message.');
        }

        $message->restore();

        try {
            broadcast(new MessageRestored($message))->toOthers();
        } catch (\Throwable $e) {
            report($e);
        }

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'message_id' => $message->id,
        ]);
    }

    /**
     * Create a task from message popup within an atomic database transaction.
     * Modal opens first -> fills fields -> "Create task and send" -> atomic commit.
     */
    public function createTask(Request $request, $chat): JsonResponse
    {
        $user = $request->user();
        $chat = $this->resolveChat($chat);

        // 1. Authorize member & chairperson/co-chair permission
        if (!$chat->hasActiveMember($user->id)) {
            abort(403, 'You are not a member of this project.');
        }

        if (!$this->canCreateTaskInChat($user, $chat)) {
            abort(403, 'Only the Committee Chair may create tasks inside their committee chat.');
        }

        if ($chat->isArchived()) {
            abort(403, 'This project is archived. Cannot create tasks.');
        }

        $committee = $chat->committee;
        if (! $committee) {
            return response()->json(['message' => 'Task creation is only supported inside a committee workspace chat.'], 422);
        }

        // 2. Validate input
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:5000'],
            'assignee_ids' => ['required', 'array', 'min:1'],
            'assignee_ids.*' => ['integer', 'exists:users,id'],
            'due_date' => ['required', 'date'],
            'priority' => ['required', 'string', 'in:Low,Medium,High'],
            'requires_review' => ['nullable', 'boolean'],
            'idempotency_key' => ['nullable', 'string', 'max:64'],
        ]);

        // 3. Idempotency check
        $idempotencyKey = $validated['idempotency_key'] ?? null;
        if ($idempotencyKey) {
            $cacheKey = "task_create_idem_{$idempotencyKey}_{$user->id}";
            if (Cache::has($cacheKey)) {
                return response()->json(['message' => 'This task was already submitted.'], 409);
            }
        }

        $project = $chat->project;
        if (!$project) {
            return response()->json(['message' => 'Project not found.'], 404);
        }

        // 4. Timezone-aware date validation: no past dates
        $dueDate = Carbon::parse($validated['due_date']);
        if ($dueDate->endOfDay()->isPast()) {
            return response()->json(['message' => 'Choose a date that is today or later.'], 422);
        }

        // 5. Validate all assignees belong to this committee (and are not System Admins)
        $assigneeIds = array_values(array_unique($validated['assignee_ids']));
        $committeeMemberIds = $committee->roleAssignments()->pluck('user_id')
            ->merge($committee->coChairDesignations()->pluck('user_id'))
            ->unique();

        foreach ($assigneeIds as $assigneeId) {
            if (!$committeeMemberIds->contains($assigneeId)) {
                return response()->json(['message' => 'All assignees must belong to this committee.'], 422);
            }
        }

        try {
            app(\App\Services\DuplicateGuardService::class)->assertUniqueTaskInCommittee($committee, $validated['title']);
        } catch (\App\Exceptions\DuplicateEntityException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['title' => [$e->getMessage()]],
                'existing_task' => $e->conflict,
            ], 422);
        }

        // 6. Atomic DB Transaction: Task -> Assignments -> Chat Message -> Notifications
        try {
            $result = DB::transaction(function () use ($chat, $project, $committee, $user, $validated, $assigneeIds, $dueDate) {
                $activity = $committee->activities()->first();
                if (!$activity) {
                    $activity = $committee->activities()->create([
                        'project_id' => $project->id,
                        'created_by' => $user->id,
                        'title' => 'General Committee Tasks',
                        'status' => 'To Do',
                        'due_date' => $dueDate->toDateString(),
                    ]);
                }

                // 6a. Create Task
                $task = Task::create([
                    'activity_id' => $activity->id,
                    'assigned_to' => $assigneeIds[0],
                    'title' => $validated['title'],
                    'description' => $validated['description'] ?? null,
                    'due_date' => $dueDate->toDateString(),
                    'priority' => $validated['priority'],
                    'status' => Task::STATUS_TO_DO,
                    'requires_review' => (bool) ($validated['requires_review'] ?? false),
                ]);

                $activity->reopenToInProgressIfIncomplete();

                // 6b. Create task_assignees records for all assignees
                foreach ($assigneeIds as $uid) {
                    DB::table('task_assignees')->updateOrInsert(
                        ['task_id' => $task->id, 'user_id' => $uid],
                        ['created_at' => now(), 'updated_at' => now()]
                    );
                }

                $assignees = User::whereIn('id', $assigneeIds)->get(['id', 'name', 'email']);

                // 6c. Create Chat Message containing task payload
                $taskPayload = [
                    'id' => $task->id,
                    'title' => $task->title,
                    'description' => $task->description,
                    'due_date' => $dueDate->format('M d, Y'),
                    'priority' => $task->priority,
                    'status' => $task->status,
                    'assignees' => $assignees->map(fn($u) => ['id' => $u->id, 'name' => $u->name])->toArray(),
                    'project_name' => $project->title,
                    'action_url' => route('projects.committees.activities.show', [
                        'project' => $activity->project_id,
                        'committee' => $activity->committee_id,
                        'activity' => $activity->id,
                    ]),
                ];

                $message = $chat->messages()->create([
                    'sender_id' => $user->id,
                    'type' => Message::TYPE_TASK,
                    'task_id' => $task->id,
                    'body' => '[task:' . json_encode($taskPayload) . ']',
                ]);

                // Advance sender's read marker
                ChatReadState::updateOrCreate(
                    ['chat_id' => $chat->id, 'user_id' => $user->id],
                    ['last_read_message_id' => $message->id, 'read_at' => now()]
                );

                $chat->touch();

                // 6d. Notifications for assignees (exclude self)
                foreach ($assignees as $assigneeUser) {
                    if ((int) $assigneeUser->id !== (int) $user->id) {
                        try {
                            $assigneeUser->notify(new TaskAssignedNotification($task, $activity, $committee, $project));
                        } catch (\Throwable $ne) {
                            report($ne);
                        }
                    }
                }

                return [
                    'task' => $task,
                    'message' => $message,
                    'taskPayload' => $taskPayload,
                ];
            });

            if ($idempotencyKey) {
                Cache::put("task_create_idem_{$idempotencyKey}_{$user->id}", true, now()->addHour());
            }

            try {
                broadcast(new MessageSent($result['message']))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }

            return response()->json([
                'success' => true,
                'task' => $result['taskPayload'],
                'message' => [
                    'id' => $result['message']->id,
                    'chat_id' => $result['message']->chat_id,
                    'conversation_id' => $result['message']->chat_id,
                    'sender_id' => $result['message']->sender_id,
                    'type' => $result['message']->type,
                    'body' => $result['message']->body,
                    'task_id' => $result['task']->id,
                    'created_at' => $result['message']->created_at->toISOString(),
                ],
            ]);
        } catch (\Throwable $e) {
            report($e);
            return response()->json([
                'message' => "Couldn't create the task. Nothing was sent. Try again.",
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Toggle pin status for the chat for current user.
     */
    public function togglePin(Request $request, $chat): JsonResponse
    {
        $user = $request->user();
        $chat = $this->resolveChat($chat);

        if (!$chat->hasActiveMember($user->id)) {
            abort(403, 'You are not a member of this project.');
        }

        $pref = ChatUserPreference::firstOrCreate(
            ['chat_id' => $chat->id, 'user_id' => $user->id]
        );

        $newPinned = !$pref->is_pinned;
        $pref->update(['is_pinned' => $newPinned]);

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'is_pinned' => $newPinned,
        ]);
    }

    /**
     * Toggle mute status for the chat for current user.
     */
    public function toggleMute(Request $request, $chat): JsonResponse
    {
        $user = $request->user();
        $chat = $this->resolveChat($chat);

        if (!$chat->hasActiveMember($user->id)) {
            abort(403, 'You are not a member of this project.');
        }

        $pref = ChatUserPreference::firstOrCreate(
            ['chat_id' => $chat->id, 'user_id' => $user->id]
        );

        $newMuted = !$pref->is_muted;
        $pref->update(['is_muted' => $newMuted]);

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'is_muted' => $newMuted,
        ]);
    }

    /**
     * Securely download a chat attachment.
     * Prevents downloading deleted message attachments or cross-project leaks.
     */
    public function downloadAttachment(Request $request, Message $message): StreamedResponse
    {
        $user = $request->user();

        if ($message->trashed()) {
            abort(404, 'Attachment is no longer accessible because the message was deleted.');
        }

        if (!$message->chat || !$message->chat->hasActiveMember($user->id)) {
            abort(403, 'Unauthorized access to chat attachment.');
        }

        if (!$message->attachment_path || !Storage::disk('local')->exists($message->attachment_path)) {
            abort(404, 'Attachment file not found.');
        }

        return Storage::disk('local')->download($message->attachment_path, $message->attachment_name ?? 'attachment');
    }

    /**
     * Broadcast user typing status in real time.
     */
    public function typing(Request $request, $chat): JsonResponse
    {
        $user = $request->user();
        if ($user) {
            Cache::put("user_online_{$user->id}", true, now()->addMinutes(2));
        }
        $chat = $this->resolveChat($chat);

        if (!$chat->hasActiveMember($user->id)) {
            abort(403, 'You are not a member of this project.');
        }

        $isTyping = $request->boolean('is_typing', true);

        try {
            broadcast(new \App\Events\UserTyping(
                chatId: $chat->id,
                userId: $user->id,
                userName: $user->name,
                isTyping: $isTyping
            ))->toOthers();
        } catch (\Throwable $e) {
            report($e);
        }

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'is_typing' => $isTyping,
        ]);
    }

    /**
     * List all conversations within an event accessible to the authenticated user.
     * Groups them into: event_chat, committee_chats, and direct_chats.
     */
    public function conversations(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();
        if (!$this->authService->belongsToEvent($user, $project)) {
            abort(403, 'You do not hold an active designation in this event.');
        }

        return response()->json($this->buildEventConversationsPayload($user, $project));
    }

    /**
     * Build the grouped event/committee/direct conversations payload for a user in a project.
     */
    protected function buildEventConversationsPayload(User $user, Project $project): array
    {
        return $this->conversationListService->buildEventConversationsPayload($user, $project);
    }

    /**
     * Provision or retrieve the unique active Event Group Chat.
     */
    public function provisionEvent(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();
        if (!$this->authService->canAccessEventChat($user, $project)) {
            abort(403, 'You are not authorized to access the Event Group Chat.');
        }

        $chat = $this->provisioningService->getOrCreateEventChat($project);

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'chat' => $chat->load(['project', 'latestMessage.sender']),
        ]);
    }

    /**
     * Provision or retrieve the unique active Committee Group Chat.
     */
    public function provisionCommittee(Request $request, Project $project, Committee $committee): JsonResponse
    {
        $user = $request->user();

        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee does not belong to the specified event.');
        }

        if (!$this->authService->canAccessCommitteeChat($user, $committee)) {
            abort(403, 'You are not authorized to access this Committee Group Chat.');
        }

        $chat = $this->provisioningService->getOrCreateCommitteeChat($project, $committee);

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'chat' => $chat->load(['project', 'committee', 'latestMessage.sender']),
        ]);
    }

    /**
     * List eligible personnel for private messaging within an event.
     */
    public function eligibleDirectUsers(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();
        if (!$this->authService->belongsToEvent($user, $project)) {
            abort(403, 'You do not hold an active designation in this event.');
        }

        $users = $this->authService->getEligibleDirectUsers($user, $project);

        return response()->json([
            'users' => $users,
        ]);
    }

    /**
     * Provision or retrieve a unique private conversation between the user and a target personnel.
     */
    public function provisionDirect(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'target_user_id' => ['required', 'integer', 'exists:users,id'],
        ]);

        $targetUser = User::findOrFail($validated['target_user_id']);

        if (!$this->authService->canInitiateDirectChat($user, $targetUser, $project)) {
            abort(403, 'Users are not eligible for private messaging within this event.');
        }

        $chat = $this->provisioningService->getOrCreateDirectChat($project, $user, $targetUser);

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'chat' => $chat->load(['project', 'directUser1', 'directUser2', 'latestMessage.sender']),
        ]);
    }

    /**
     * Retrieve paginated messages for a conversation.
     */
    public function messages(Request $request, $chat): JsonResponse
    {
        $user = $request->user();
        $chat = $this->resolveChat($chat);

        if (!$this->authService->canAccessChat($user, $chat)) {
            abort(403, 'You are not authorized to view this conversation.');
        }

        $perPage = min(100, max(1, $request->integer('per_page', 50)));

        $messages = $chat->messages()
            ->with(['sender:id,name,email', 'task.assignees:id,name', 'task.assignee:id,name'])
            ->orderBy('id', 'desc')
            ->paginate($perPage);

        $messages->getCollection()->transform(function ($message) use ($user) {
            if ($message->task_id && $message->task) {
                if (!Gate::forUser($user)->allows('view', $message->task)) {
                    $message->setRelation('task', null);
                }
            }
            return $message;
        });

        return response()->json($messages);
    }

    /**
     * Update a group chat's custom display name.
     */
    public function updateSettings(Request $request, Chat $chat): JsonResponse
    {
        $user = $request->user();
        if ($chat->isDirect()) {
            abort(422, 'Direct conversations cannot be renamed.');
        }
        $canManageSettings = $this->authService->canAccessChat($user, $chat)
            && ($chat->isEvent()
                ? $this->authService->isEffectiveOverallChair($user, $chat->project)
                : ($chat->committee && $this->authService->isCommitteeChairperson($user, $chat->committee)));
        if (!$canManageSettings) {
            abort(403, 'Only the Committee Chair or Event Chairperson may edit group chat settings.');
        }

        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:120'],
        ]);

        $trimmed = isset($validated['name']) ? trim($validated['name']) : '';
        $chat->update(['name' => $trimmed !== '' ? $trimmed : null]);

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'name' => $chat->name,
        ]);
    }

    /**
     * Upload or replace a group chat's photo.
     */
    public function updateAvatar(Request $request, Chat $chat): JsonResponse
    {
        $user = $request->user();
        if ($chat->isDirect()) {
            abort(422, 'Direct conversations cannot have a group photo.');
        }
        if (!$this->authService->canAccessChat($user, $chat)) {
            abort(403, 'You do not have permission to update this group chat photo.');
        }

        $request->validate([
            'avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        $oldPath = $chat->avatar_path;
        $path = $request->file('avatar')->store("chat-avatars/{$chat->id}", 'local');
        $chat->update(['avatar_path' => $path]);

        if ($oldPath && $oldPath !== $path && Storage::disk('local')->exists($oldPath)) {
            Storage::disk('local')->delete($oldPath);
        }

        SharedPropsService::forgetMessageCountCache($user->id);
        ChatConversationListService::forgetForUser($user->id);

        return response()->json([
            'success' => true,
            'avatar_url' => $chat->fresh()->avatar_url,
        ]);
    }

    /**
     * Remove a group chat's photo.
     */
    public function destroyAvatar(Request $request, Chat $chat): JsonResponse
    {
        $user = $request->user();
        if ($chat->isDirect()) {
            abort(422, 'Direct conversations do not have a group photo.');
        }
        if (!$this->authService->canAccessChat($user, $chat)) {
            abort(403, 'You do not have permission to remove this group chat photo.');
        }

        $oldPath = $chat->avatar_path;
        $chat->update(['avatar_path' => null]);

        if ($oldPath && Storage::disk('local')->exists($oldPath)) {
            Storage::disk('local')->delete($oldPath);
        }

        return response()->json(['success' => true]);
    }

    /**
     * Stream a group chat's photo.
     */
    public function showAvatar(Request $request, Chat $chat): StreamedResponse
    {
        if (!$this->authService->canAccessChat($request->user(), $chat)) {
            abort(403);
        }
        if (!$chat->avatar_path || !Storage::disk('local')->exists($chat->avatar_path)) {
            abort(404);
        }

        return Storage::disk('local')->response($chat->avatar_path);
    }

    /**
     * Determine whether a participant should receive a chat notification for this message.
     * Direct messages always notify the recipient; group chats notify only when @mentioned.
     */
    private function shouldNotifyParticipant(Chat $chat, Message $message, User $participant): bool
    {
        if ($chat->type === Chat::TYPE_DIRECT) {
            return true;
        }

        $body = (string) ($message->body ?? '');
        if ($body === '' || ! str_contains($body, '@')) {
            return false;
        }

        if (preg_match('/(?:^|\s)@(?:everyone|all)\b/i', $body)) {
            return true;
        }

        $name = trim((string) $participant->name);
        if ($name === '') {
            return false;
        }

        $pattern = '/(?:^|\s)@' . preg_quote($name, '/') . '(?=$|[\s.,!?;:\)])/i';
        return (bool) preg_match($pattern, $body);
    }
}
