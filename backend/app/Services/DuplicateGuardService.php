<?php

namespace App\Services;

use App\Exceptions\DuplicateEntityException;
use App\Models\Committee;
use App\Models\Project;
use App\Models\Task;
use Illuminate\Database\QueryException;

class DuplicateGuardService
{
    /**
     * Find an active (non-archived, non-deleted) event with matching normalized title or S.O. number.
     */
    public function findConflictingEvent(?string $title, ?string $soNumber = null, ?int $ignoreProjectId = null): ?array
    {
        $normalizedTitle = Project::normalizeTitle($title);
        $normalizedSo = Project::normalizeSoNumber($soNumber);

        if ($normalizedTitle !== null) {
            $titleMatch = Project::query()
                ->whereNull('deleted_at')
                ->where('status', '!=', Project::STATUS_ARCHIVED)
                ->where('normalized_title', $normalizedTitle)
                ->when($ignoreProjectId !== null, fn ($q) => $q->where('id', '!=', $ignoreProjectId))
                ->first(['id', 'title', 'so_number']);

            if ($titleMatch) {
                return [
                    'type' => 'event',
                    'reason' => 'title',
                    'field' => 'title',
                    'id' => (string) $titleMatch->id,
                    'title' => $titleMatch->title,
                    'so_number' => $titleMatch->so_number,
                    'url' => route('projects.show', $titleMatch->id),
                    'message' => "An active event named \"{$titleMatch->title}\" already exists.",
                ];
            }
        }

        if ($normalizedSo !== null) {
            $soMatch = Project::query()
                ->whereNull('deleted_at')
                ->where('status', '!=', Project::STATUS_ARCHIVED)
                ->where('normalized_so_number', $normalizedSo)
                ->when($ignoreProjectId !== null, fn ($q) => $q->where('id', '!=', $ignoreProjectId))
                ->first(['id', 'title', 'so_number']);

            if ($soMatch) {
                return [
                    'type' => 'event',
                    'reason' => 'so_number',
                    'field' => 'so_number',
                    'id' => (string) $soMatch->id,
                    'title' => $soMatch->title,
                    'so_number' => $soMatch->so_number,
                    'url' => route('projects.show', $soMatch->id),
                    'message' => "An active event ({$soMatch->title}) is already registered under Special Order \"{$soMatch->so_number}\".",
                ];
            }
        }

        return null;
    }

    /**
     * Assert that the event title and optional S.O. number are unique among active events.
     */
    public function assertUniqueEvent(?string $title, ?string $soNumber = null, ?int $ignoreProjectId = null): void
    {
        $conflict = $this->findConflictingEvent($title, $soNumber, $ignoreProjectId);
        if ($conflict !== null) {
            throw new DuplicateEntityException($conflict['message'], $conflict, $conflict['field']);
        }
    }

    /**
     * Convert a PostgreSQL unique constraint failure on projects into a structured DuplicateEntityException.
     */
    public function convertUniqueViolation(QueryException $e, ?string $title, ?string $soNumber = null): ?DuplicateEntityException
    {
        $sqlState = (string) ($e->errorInfo[0] ?? $e->getCode());
        $msg = $e->getMessage();

        if ($sqlState !== '23505' && ! str_contains($msg, 'projects_active_normalized_')) {
            return null;
        }

        $conflict = $this->findConflictingEvent($title, $soNumber) ?? [
            'type' => 'event',
            'reason' => 'concurrent_duplicate',
            'field' => 'title',
            'id' => null,
            'title' => trim((string) $title),
            'so_number' => $soNumber,
            'url' => route('projects.index'),
            'message' => 'An identical active event was just created by another request.',
        ];

        return new DuplicateEntityException($conflict['message'], $conflict, $conflict['field']);
    }

    /**
     * Find a task with the same normalized title inside the same committee/deliverables.
     * Identical task titles across different committees are intentionally allowed.
     */
    public function findConflictingTaskInCommittee(Committee $committee, string $title, ?int $ignoreTaskId = null): ?array
    {
        $normalizedTitle = Task::normalizeTitle($title);
        if ($normalizedTitle === null) {
            return null;
        }

        $match = Task::query()
            ->where('normalized_title', $normalizedTitle)
            ->whereHas('activity', fn ($q) => $q->where('committee_id', $committee->id))
            ->when($ignoreTaskId !== null, fn ($q) => $q->where('id', '!=', $ignoreTaskId))
            ->with('activity:id,title,committee_id,project_id')
            ->first(['id', 'activity_id', 'title']);

        if (! $match) {
            return null;
        }

        $activityTitle = $match->activity?->title ?? 'Deliverable';

        return [
            'type' => 'task',
            'reason' => 'duplicate_task',
            'field' => 'title',
            'id' => (string) $match->id,
            'title' => $match->title,
            'activity_id' => (string) $match->activity_id,
            'activity_title' => $activityTitle,
            'committee_name' => $committee->name,
            'url' => route('projects.committees.activities.show', [
                'project' => $committee->project_id,
                'committee' => $committee->id,
                'activity' => $match->activity_id,
            ]),
            'message' => "A similar task \"{$match->title}\" already exists in {$committee->name} ({$activityTitle}).",
        ];
    }

    /**
     * Assert that no task with the same normalized title exists in the target committee.
     */
    public function assertUniqueTaskInCommittee(Committee $committee, string $title, ?int $ignoreTaskId = null): void
    {
        $conflict = $this->findConflictingTaskInCommittee($committee, $title, $ignoreTaskId);
        if ($conflict !== null) {
            throw new DuplicateEntityException($conflict['message'], $conflict, 'title');
        }
    }
}
