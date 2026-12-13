<?php

namespace App\Http\Requests;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateTaskRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        $project = $this->route('project');
        if (! $project instanceof Project) {
            $project = Project::find($project);
        }

        $committee = $this->route('committee');
        if (! $committee instanceof Committee) {
            $committee = Committee::find($committee);
        }

        $activity = $this->route('activity');
        if (! $activity instanceof Activity) {
            $activity = Activity::find($activity);
        }

        $task = $this->route('task');
        if (! $task instanceof Task) {
            $task = Task::find($task);
        }

        if (! $project || ! $committee || ! $activity || ! $task ||
            (int) $task->activity_id !== (int) $activity->id ||
            (int) $activity->committee_id !== (int) $committee->id ||
            (int) $committee->project_id !== (int) $project->id) {
            abort(404);
        }

        $user = $this->user();
        if (! $user || ! $user->can('update', $task)) {
            return false;
        }

        $authService = app(\App\Services\Authorization\AuthorizationService::class);

        // 1. Task Status Modification: ONLY assigned task personnel can change execution status!
        if ($this->has('status')) {
            if (! $authService->canUpdateTaskStatus($user, $task)) {
                return false;
            }
        }

        // 2. Task Requirements / Schedule Modification: ONLY the owning Committee Chair!
        if ($this->hasAny(['title', 'description', 'due_date', 'priority', 'requires_review'])) {
            if (! $authService->canManageTaskConfiguration($user, $task)) {
                return false;
            }
        }

        // 3. Task Assignment / Reassignment: Owning Committee Chair OR Committee Co-Chair!
        if ($this->hasAny(['assigned_to', 'assignee_ids'])) {
            if (! $authService->canAssistTaskAssignment($user, $task)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $task = $this->route('task');
        if (! $task instanceof Task) {
            $task = Task::find($task);
        }

        $user = $this->user();
        $authService = app(\App\Services\Authorization\AuthorizationService::class);
        $canManageConfig = $task && $user && $authService->canManageTaskConfiguration($user, $task);
        $canAssistAssign = $task && $user && $authService->canAssistTaskAssignment($user, $task);
        $canUpdateStatus = $task && $user && $authService->canUpdateTaskStatus($user, $task);

        $rules = [];

        if ($canUpdateStatus) {
            $rules['status'] = ['sometimes', 'required', 'string', Rule::in(Task::STATUSES)];
        }

        if ($canManageConfig) {
            $rules['title'] = ['sometimes', 'required', 'string', 'max:255'];
            $rules['description'] = ['nullable', 'string'];
            $rules['due_date'] = ['nullable', 'date'];
            $rules['priority'] = ['nullable', 'string', 'max:50'];
            $rules['requires_review'] = ['sometimes', 'boolean'];
            $rules['required_skill_ids'] = ['nullable', 'array'];
            $rules['required_skill_ids.*'] = ['integer', 'exists:skills,id'];
        }

        $committee = $this->route('committee');
        if (! $committee instanceof Committee) {
            $committee = Committee::find($committee);
        }

        if ($canAssistAssign) {
            $rules['assigned_to'] = [
                'sometimes',
                'nullable',
                'integer',
                'exists:users,id',
                function ($attribute, $value, $fail) use ($committee, $authService) {
                    if (! $value) {
                        return;
                    }

                    $assigned = User::find($value);
                    if (! $assigned || ! $assigned->hasVerifiedEmail()) {
                        $fail('The assigned user must have a verified institutional email address.');
                        return;
                    }

                    if ($assigned->isAdmin()) {
                        $fail('System Administrators cannot be assigned to committee tasks.');
                        return;
                    }

                    if ($committee && ! $authService->isCommitteeMemberAssignable((int) $value, $committee)) {
                        $fail('The assigned user must already be enrolled as a Member of this committee.');
                    }
                },
            ];
            $rules['assignee_ids'] = ['sometimes', 'array'];
            $rules['assignee_ids.*'] = [
                'integer',
                'exists:users,id',
                function ($attribute, $value, $fail) use ($committee, $authService) {
                    if ($committee && ! $authService->isCommitteeMemberAssignable((int) $value, $committee)) {
                        $fail('Every assigned user must already be enrolled as a Member of this committee.');
                    }
                },
            ];
        }

        return $rules;
    }

    /**
     * Configure the validator instance.
     */
    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $task = $this->route('task');
            if (! $task instanceof Task) {
                $task = Task::find($task);
            }

            if (! $task) {
                return;
            }

            $newStatus = $this->input('status');

            // Status transition rules for assigned personnel
            if ($newStatus) {
                // 1. Cannot set status to Returned directly (only reviewers can return via /return)
                if ($newStatus === Task::STATUS_RETURNED) {
                    $validator->errors()->add('status', 'Tasks cannot be set to Returned directly.');

                    return;
                }

                // 2. Review-required Completed tasks are locked; standard Completed tasks may reopen to In Progress
                if ($task->status === Task::STATUS_COMPLETED && $newStatus !== Task::STATUS_COMPLETED) {
                    if ($task->requires_review) {
                        $validator->errors()->add('status', 'Approved review-required tasks cannot be reopened or changed.');

                        return;
                    }

                    if ($newStatus !== Task::STATUS_IN_PROGRESS) {
                        $validator->errors()->add('status', 'Completed tasks can only be reopened to In Progress.');

                        return;
                    }
                }

                // 3. Tasks under review cannot change status directly via PATCH
                if ($task->status === Task::STATUS_UNDER_REVIEW && $newStatus !== Task::STATUS_UNDER_REVIEW) {
                    $validator->errors()->add('status', 'Tasks under review cannot change status directly.');

                    return;
                }

                // 4. For review-required tasks:
                if ($task->requires_review) {
                    // Cannot be marked Completed directly (must be approved via /approve)
                    if ($newStatus === Task::STATUS_COMPLETED) {
                        $validator->errors()->add('status', 'This task requires review and cannot be marked completed directly.');

                        return;
                    }

                    // Cannot be set to Under Review directly via PATCH (must use /submit endpoint)
                    if ($newStatus === Task::STATUS_UNDER_REVIEW) {
                        $validator->errors()->add('status', 'Tasks requiring review must be submitted via the submit endpoint.');

                        return;
                    }
                }

                // 5. Tasks with incomplete checklist items cannot be marked Completed
                if ($newStatus === Task::STATUS_COMPLETED && $task->hasIncompleteChecklistItems()) {
                    $validator->errors()->add('checklist', 'Complete all checklist items before marking this task Completed.');

                    return;
                }
            }
        });
    }

    /**
     * Get custom messages for validator errors.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'title.required' => 'The task title is required.',
            'title.max' => 'The task title cannot exceed 255 characters.',
            'due_date.date' => 'The due date must be a valid date.',
            'status.in' => 'The selected task status is invalid.',
            'assigned_to.exists' => 'The selected user was not found.',
            'requires_review.boolean' => 'The requires review field must be true or false.',
        ];
    }
}
