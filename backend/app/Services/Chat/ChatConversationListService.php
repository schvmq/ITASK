<?php

namespace App\Services\Chat;

use App\Models\Chat;
use App\Models\ChatReadState;
use App\Models\ChatUserPreference;
use App\Models\Message;
use App\Models\Project;
use App\Models\User;
use App\Services\Cache\TabCache;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ChatConversationListService
{
    private const CACHE_TTL_SECONDS = TabCache::DEFAULT_TTL_SECONDS;

    public function __construct(
        protected ChatAuthorizationService $authService
    ) {}

    /**
     * Retrieve cached grouped conversations across all user projects for the Messages sidebar.
     *
     * @param  Collection<int, Project>  $userProjects
     * @return Collection<int, array{project: array{id: int, title: string}, conversations: array}>
     */
    public function getCachedAllEventConversationsPayload(User $user, Collection $userProjects): Collection
    {
        return TabCache::rememberUser(
            TabCache::MESSAGES,
            $user->id,
            self::CACHE_TTL_SECONDS,
            fn () => $this->buildAllEventConversationsPayload($user, $userProjects)
        );
    }

    /**
     * Invalidate the cached Messages sidebar conversation list for a specific user.
     */
    public static function forgetForUser(int|string $userId): void
    {
        TabCache::forgetUser(TabCache::MESSAGES, $userId);
        TabCache::forgetUser(TabCache::MESSAGES, $userId, 'legacy_sidebar');
    }

    /**
     * Build grouped conversations for a single project (reuses batch loader).
     */
    public function buildEventConversationsPayload(User $user, Project $project): array
    {
        $all = $this->buildAllEventConversationsPayload($user, collect([$project]));
        return $all->first()['conversations'] ?? [
            'event_chat'      => null,
            'committee_chats' => collect(),
            'direct_chats'    => collect(),
        ];
    }

    /**
     * Build grouped conversations across all user projects using 3 batch queries
     * (read states, user preferences, and aggregated unread counts) instead of 3*N queries.
     *
     * @param  Collection<int, Project>  $userProjects
     * @return Collection<int, array{project: array{id: int, title: string}, conversations: array}>
     */
    public function buildAllEventConversationsPayload(User $user, Collection $userProjects): Collection
    {
        if ($userProjects->isEmpty()) {
            return collect();
        }

        $groupedByProjectId = [];
        $allChatIds = collect();

        foreach ($userProjects as $project) {
            $grouped = $this->authService->getAccessibleConversationsForUser($user, $project);
            $groupedByProjectId[$project->id] = $grouped;

            if ($grouped['event_chat']) {
                $allChatIds->push($grouped['event_chat']->id);
            }
            foreach ($grouped['committee_chats'] as $cc) {
                $allChatIds->push($cc->id);
            }
            foreach ($grouped['direct_chats'] as $dc) {
                $allChatIds->push($dc->id);
            }
        }

        $uniqueChatIds = $allChatIds->unique()->values();

        if ($uniqueChatIds->isEmpty()) {
            return $userProjects->map(fn (Project $p) => [
                'project' => ['id' => $p->id, 'title' => $p->title],
                'conversations' => [
                    'event_chat'      => null,
                    'committee_chats' => collect(),
                    'direct_chats'    => collect(),
                ],
            ])->values();
        }

        // Batch 1: Read states for all chats
        $readStatesByChatId = ChatReadState::query()
            ->where('user_id', $user->id)
            ->whereIn('chat_id', $uniqueChatIds)
            ->get()
            ->keyBy('chat_id');

        // Batch 2: User preferences for all chats
        $prefsByChatId = ChatUserPreference::query()
            ->where('user_id', $user->id)
            ->whereIn('chat_id', $uniqueChatIds)
            ->get()
            ->keyBy('chat_id');

        // Batch 3: Single aggregated SQL query for unread counts across all chats
        $unreadCountsByChatId = DB::table('messages as m')
            ->leftJoin('chat_read_states as crs', function ($join) use ($user) {
                $join->on('crs.chat_id', '=', 'm.chat_id')
                     ->where('crs.user_id', '=', $user->id);
            })
            ->whereIn('m.chat_id', $uniqueChatIds)
            ->where(function ($q) use ($user) {
                $q->where('m.sender_id', '!=', $user->id)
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
            ->pluck('unread_count', 'm.chat_id');

        return $userProjects->map(function (Project $project) use ($user, $groupedByProjectId, $prefsByChatId, $unreadCountsByChatId) {
            $grouped = $groupedByProjectId[$project->id];

            $formatChat = function (?Chat $c) use ($user, $project, $prefsByChatId, $unreadCountsByChatId) {
                if (! $c) {
                    return null;
                }

                $pref = $prefsByChatId->get($c->id);
                $unreadCount = (int) ($unreadCountsByChatId->get($c->id) ?? 0);

                $defaultName = match ($c->type) {
                    Chat::TYPE_EVENT     => "{$project->title} — Event Leadership",
                    Chat::TYPE_COMMITTEE => $c->committee?->name ?? 'Committee',
                    Chat::TYPE_DIRECT    => $c->getOtherDirectUser($user->id)?->name ?? 'Direct Message',
                    default              => 'Chat',
                };
                $sidebarName = $c->name ?: match ($c->type) {
                    Chat::TYPE_EVENT     => 'Event Leadership',
                    Chat::TYPE_COMMITTEE => $c->committee?->name ?? 'Committee',
                    Chat::TYPE_DIRECT    => $c->getOtherDirectUser($user->id)?->name ?? 'Direct Message',
                    default              => 'Chat',
                };
                $name = $c->name ?: $defaultName;

                $latestMsg = $c->latestMessage;
                $preview = 'No messages yet';
                $previewTime = null;
                if ($latestMsg) {
                    $previewTime = $latestMsg->created_at?->toISOString();
                    if ($latestMsg->trashed()) {
                        $preview = 'This message was deleted';
                    } elseif ($latestMsg->type === Message::TYPE_SYSTEM || ! $latestMsg->sender_id) {
                        $preview = $latestMsg->body;
                    } elseif ($latestMsg->type === Message::TYPE_TASK || $latestMsg->task_id) {
                        $senderName = (int) $latestMsg->sender_id === (int) $user->id ? 'You' : ($latestMsg->sender?->name ?? 'Teammate');
                        $preview = "{$senderName} assigned a task";
                    } elseif ($latestMsg->attachment_name) {
                        $senderName = (int) $latestMsg->sender_id === (int) $user->id ? 'You' : ($latestMsg->sender?->name ?? 'Teammate');
                        $preview = "{$senderName} shared a file: {$latestMsg->attachment_name}";
                    } else {
                        $senderName = (int) $latestMsg->sender_id === (int) $user->id ? 'You' : ($latestMsg->sender?->name ?? 'Teammate');
                        $preview = "{$senderName}: {$latestMsg->body}";
                    }
                }

                return [
                    'id'           => $c->id,
                    'project_id'   => $c->project_id,
                    'type'         => $c->type,
                    'committee_id' => $c->committee_id,
                    'name'         => $name,
                    'sidebar_name' => $sidebarName,
                    'avatar_url'   => $c->type === Chat::TYPE_DIRECT
                        ? $c->getOtherDirectUser($user->id)?->avatar_url
                        : $c->avatar_url,
                    'is_pinned'    => (bool) $pref?->is_pinned,
                    'is_muted'     => (bool) $pref?->is_muted,
                    'unread_count' => $unreadCount,
                    'preview'      => $preview,
                    'preview_time' => $previewTime,
                    'latest_message' => $latestMsg ? [
                        'id'              => $latestMsg->id,
                        'body'            => $latestMsg->body,
                        'attachment_name' => $latestMsg->attachment_name,
                        'created_at'      => $previewTime,
                        'sender'          => $latestMsg->sender ? [
                            'id'   => $latestMsg->sender->id,
                            'name' => $latestMsg->sender->name,
                        ] : null,
                    ] : null,
                ];
            };

            return [
                'project' => [
                    'id'    => $project->id,
                    'title' => $project->title,
                ],
                'conversations' => [
                    'event_chat'      => $formatChat($grouped['event_chat']),
                    'committee_chats' => $grouped['committee_chats']->map($formatChat)->filter()->values(),
                    'direct_chats'    => $grouped['direct_chats']->map($formatChat)->filter()->values(),
                ],
            ];
        })->values();
    }
}
