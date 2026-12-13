<?php

namespace App\Http\Requests;

use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

class UpdateCommitteeRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        $committee = $this->route('committee');
        if (! $committee instanceof Committee) {
            $committee = Committee::find($committee);
        }

        return $committee && $this->user()?->can('update', $committee);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $projectId = $this->route('project') instanceof Project
            ? $this->route('project')->id
            : $this->route('project');

        return [
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'user_id' => [
                'nullable',
                'integer',
                'exists:users,id',
                function ($attribute, $value, $fail) use ($projectId) {
                    if (! $value) {
                        return;
                    }

                    $user = User::find($value);
                    if (! $user || ! $user->hasVerifiedEmail()) {
                        $fail('The selected Committee Chair must have a verified institutional email address.');
                        return;
                    }

                    if ($user->isAdmin()) {
                        $fail('System Administrators cannot be assigned as Committee Chair.');
                        return;
                    }

                    $project = $projectId ? Project::find($projectId) : null;
                    if ($project && (int) $value === (int) $project->created_by) {
                        $fail('The Event Chairperson cannot be assigned as a Committee Chair.');
                        return;
                    }

                    if ($projectId) {
                        $isLeader = ProjectRoleAssignment::where('project_id', $projectId)
                            ->where('user_id', $value)
                            ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
                            ->exists();
                        if ($isLeader) {
                            $fail('The Event Chairperson cannot be assigned as a Committee Chair.');
                            return;
                        }

                        $isEligibleChair = ProjectRoleAssignment::where('project_id', $projectId)
                            ->where('user_id', $value)
                            ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR, 'Project Committee', 'Project Staff'])
                            ->exists()
                            || \App\Models\CoChairDesignation::where('project_id', $projectId)
                                ->whereNull('committee_id')
                                ->where('user_id', $value)
                                ->exists();

                        if (! $isEligibleChair) {
                            $fail('The selected user must hold an eligible Committee Chair or Event Co-Chair role in this event.');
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
            'name.required' => 'The committee name is required.',
            'name.max' => 'The committee name cannot exceed 255 characters.',
            'user_id.exists' => 'The selected staff member does not exist.',
        ];
    }
}
