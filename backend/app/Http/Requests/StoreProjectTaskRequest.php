<?php

namespace App\Http\Requests;

use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

class StoreProjectTaskRequest extends FormRequest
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

        if (! $project) {
            return false;
        }

        return $this->user()?->can('createForProject', [Task::class, $project]) ?? false;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $project = $this->route('project');
        $projectModel = $project instanceof Project ? $project : ($project ? Project::find($project) : null);
        $targetCommittee = null;

        if ($this->filled('activity_id')) {
            $activity = \App\Models\Activity::find($this->input('activity_id'));
            if ($activity && (! $projectModel || (int) $activity->project_id === (int) $projectModel->id)) {
                $targetCommittee = $activity->committee;
            }
        } elseif ($this->filled('committee_id')) {
            $comm = \App\Models\Committee::find($this->input('committee_id'));
            if ($comm && (! $projectModel || (int) $comm->project_id === (int) $projectModel->id)) {
                $targetCommittee = $comm;
            }
        } elseif ($projectModel && $this->user()) {
            $authService = app(\App\Services\Authorization\AuthorizationService::class);
            $targetCommittee = $projectModel->committees->first(fn ($c) => $authService->isStaffInCommittee($this->user(), $c));
        }

        return [
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'due_date' => ['nullable', 'date'],
            'requires_review' => ['nullable', 'boolean'],
            'priority' => ['nullable', 'string', 'in:Low,Medium,High'],
            'committee_id' => ['nullable', 'integer', 'exists:committees,id'],
            'activity_id' => ['nullable', 'integer', 'exists:activities,id'],
            'checklist' => ['nullable', 'array'],
            'checklist.*' => ['required', 'string', 'max:500'],
            'deliverable_guidelines' => ['nullable', 'string', 'max:2000'],
            'required_skill_ids' => ['nullable', 'array'],
            'required_skill_ids.*' => ['integer', 'exists:skills,id'],
            'assigned_to' => [
                'nullable',
                'integer',
                'exists:users,id',
                function ($attribute, $value, $fail) use ($targetCommittee, $projectModel) {
                    if (! $value) {
                        return;
                    }

                    $user = User::find($value);
                    if (! $user || ! $user->hasVerifiedEmail()) {
                        $fail('The assigned user must have a verified institutional email address.');
                        return;
                    }

                    if ($user->isAdmin()) {
                        $fail('System Administrators cannot be assigned to committee tasks.');
                        return;
                    }

                    if ($targetCommittee) {
                        if (! app(\App\Services\Authorization\AuthorizationService::class)->isEligibleCommitteeTaskAssignee($user, $targetCommittee)) {
                            $fail('The assigned user must be an existing member of this committee.');
                        }
                    } elseif ($projectModel) {
                        $isProjectMember = ProjectRoleAssignment::where('project_id', $projectModel->id)
                            ->where('user_id', $value)
                            ->exists();
                        if (! $isProjectMember) {
                            $fail('The assigned user must belong to this project.');
                        }
                    }
                },
            ],
        ];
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
            'assigned_to.exists' => 'The selected user was not found.',
            'requires_review.boolean' => 'The requires review field must be true or false.',
        ];
    }
}
