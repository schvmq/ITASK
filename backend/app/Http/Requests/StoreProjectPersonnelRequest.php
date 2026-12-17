<?php

namespace App\Http\Requests;

use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreProjectPersonnelRequest extends FormRequest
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

        return $project && $this->user()?->can('update', $project);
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

        $validateCandidate = function ($attribute, $value, $fail) use ($projectId) {
            $user = User::find($value);
            if (! $user || ! $user->hasVerifiedEmail()) {
                $fail('The user must have a verified institutional email address.');
                return;
            }

            if ($user->isAdmin()) {
                $fail('System Administrators cannot hold event or committee roles.');
                return;
            }

            $project = Project::find($projectId);
            if ($project && (int) $project->created_by === (int) $value) {
                $fail('The Event Chairperson assignment cannot be changed.');
                return;
            }

            $isLeader = ProjectRoleAssignment::where('project_id', $projectId)
                ->where('user_id', $value)
                ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
                ->exists();

            if ($isLeader) {
                $fail('The Event Chairperson assignment cannot be changed.');
            }
        };

        $allowedRoles = [
            \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR,
            \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR,
            \App\Services\Authorization\RoleRegistry::ROLE_MEMBER,
            'Co-Chair',
            'Project Committee',
            'Committee Staff',
            'Project Staff',
            'Project Member',
        ];

        return [
            'user_id' => [
                'required_without_all:user_ids,entries',
                'nullable',
                'integer',
                'exists:users,id',
                $validateCandidate,
            ],
            'user_ids' => [
                'required_without_all:user_id,entries',
                'nullable',
                'array',
                'min:1',
            ],
            'user_ids.*' => [
                'required',
                'integer',
                'distinct',
                'exists:users,id',
                $validateCandidate,
            ],
            'role' => [
                'required_with:user_id,user_ids',
                'nullable',
                'string',
                Rule::in($allowedRoles),
            ],
            'entries' => [
                'required_without_all:user_id,user_ids',
                'nullable',
                'array',
                'min:1',
            ],
            'entries.*.user_id' => [
                'required',
                'integer',
                'distinct',
                'exists:users,id',
                $validateCandidate,
            ],
            'entries.*.role' => [
                'required',
                'string',
                Rule::in($allowedRoles),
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
            'user_id.required_without_all' => 'At least one personnel member must be selected.',
            'user_id.exists' => 'The selected user was not found.',
            'user_ids.required_without_all' => 'At least one personnel member must be selected.',
            'user_ids.min' => 'Select at least one personnel member to add.',
            'user_ids.*.exists' => 'One or more selected users were not found.',
            'entries.required_without_all' => 'At least one personnel member must be selected.',
            'entries.min' => 'Select at least one personnel member to add.',
            'entries.*.user_id.exists' => 'One or more selected users were not found.',
            'entries.*.role.in' => 'Each role must be Event Co-Chair, Committee Chair, or Member.',
            'role.required_with' => 'A project role must be selected.',
            'role.in' => 'The role must be Event Co-Chair, Committee Chair, or Member.',
        ];
    }
}
