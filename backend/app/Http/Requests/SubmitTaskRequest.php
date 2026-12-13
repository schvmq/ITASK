<?php

namespace App\Http\Requests;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\Task;
use Illuminate\Foundation\Http\FormRequest;

class SubmitTaskRequest extends FormRequest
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

        // Strict hierarchy checks
        if (! $project || ! $committee || ! $activity || ! $task ||
            (int) $task->activity_id !== (int) $activity->id ||
            (int) $activity->committee_id !== (int) $committee->id ||
            (int) $committee->project_id !== (int) $project->id) {
            abort(404);
        }

        return $this->user()?->can('submitReview', $task) ?? false;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'submission_notes' => ['nullable', 'string', 'max:2000'],
        ];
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

            if (! $task->requires_review) {
                $validator->errors()->add('requires_review', 'This task does not require review.');
                return;
            }

            if ($task->status === Task::STATUS_COMPLETED) {
                $validator->errors()->add('status', 'Completed tasks cannot be submitted for review.');
                return;
            }

            if ($task->status === Task::STATUS_UNDER_REVIEW) {
                $validator->errors()->add('status', 'This task is already under review.');
                return;
            }

            if (! in_array($task->status, [Task::STATUS_IN_PROGRESS, Task::STATUS_TO_DO], true)) {
                $validator->errors()->add('status', 'Task must be in progress to be submitted for review.');
                return;
            }

            if ($task->hasIncompleteChecklistItems()) {
                $validator->errors()->add('checklist', 'Complete all checklist items before submitting this task for review.');
            }

            if ($task->requires_review && $task->evidences()->doesntExist()) {
                $validator->errors()->add('evidence', 'Please attach at least one Evidence / MOV file before submitting this task for review.');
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
            'submission_notes.max' => 'Submission notes cannot exceed 2000 characters.',
        ];
    }
}
