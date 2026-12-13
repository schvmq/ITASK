# ITASK Panel Revisions & Consolidated Brief Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver every requested code, RBAC, duplicate-guardrail, ClickUp 3-tier UI simplification, Committee Chair status-filter, multi-format S.O. validation, and CarSU faculty skill-seeding update cleanly before **Sunday, December 6, 2026 at 3:00 PM (Hard Code Freeze)**.

**Architecture:** Enforce Section 4 RBAC and cross-committee boundaries server-side first (canonical role strings + DB migration + `AuthorizationService` + Policies + Form Requests + Inertia/API payload filtering + PostgreSQL partial unique indexes), then align React/Inertia views to a ClickUp-style 3-tier header and single-row tab workspace (`Projects/Show` and `Committees/Show`) while removing duplicate buttons and unauthorized controls, and finish with labeled S.O. multi-format benchmarks (`pdf`, `docx`, `png`, `txt`), 18-skill scoring integration, and seeded CarSU faculty accounts for Monday's 5-faculty pilot.

**Tech Stack:** Laravel 12 (PHP 8.2+), PostgreSQL 17 (`127.0.0.1:5433` test DB / local runtime), React 19, TypeScript, Tailwind CSS v4, Radix UI / shadcn/ui, Inertia.js v2, Vite 7, PHPUnit 11, Poppler + Windows WinRT OCR, optional Ollama (`llama3.2` / `llama3.2-vision`).

## Global Constraints
- **Shell rule:** Execute Windows commands through `cmd /c "..."`.
- **Canonical Roles:** Display and enforce `Chairperson` (event level), `Committee Chair` (committee level), `Co-Chair` (event or committee scope), `Member` (committee task execution), `System Administrator` (`is_admin = true`, platform-only).
- **Project-First Framing:** Direct event creation/management is primary; Smart S.O. Import is an optional setup aid accessed cleanly from secondary creation/overflow options.
- **Pilot Boundary:** No full student/graduate/organization modules built this weekend (faculty/committee workflow pilot only; broader multi-group rollout belongs in Ch. 5).
- **Exclusive Review Authority:** Only the assigned `Committee Chair` of that committee approves/returns task and deliverable submissions; `Chairperson`, Event/Committee `Co-Chair`, `Member`, other `Committee Chair`, and `System Administrator` receive HTTP `403`.
- **Cross-Committee Restriction:** Non-assigned committees expose only committee name, overall progress, and general status (`To Do`/`In Progress`/`Completed`); internal deliverables, tasks, assignments, submissions, feedback, private docs, and internal chats are restricted and stripped from payloads (only Event `Chairperson` and Event `Co-Chair` have event-wide committee visibility).
- **Event-Wide Individual File Sharing:** Committee `TaskEvidence` files are private by default; only the owning `Committee Chair` can toggle `is_shared_event_wide` per file; shared files are read-only for same-event participants, revocable anytime, and never grant parent item access or change approval status.
- **Duplicate & Concurrent Guardrails:** Active/non-archived events enforce DB-backed uniqueness on normalized title and normalized `so_number` returning a link to the existing event on conflict; tasks enforce committee/deliverable-scoped duplicate normalized-title warnings without blocking identical names across different committees.
- **Confirmed Policy Choices:**
  1. Committee member roster add/remove (`CommitteePolicy::manageMembers`) stays exclusive to Event `Chairperson`; `Committee Chair` assigns/reassigns tasks among committee `Member`s.
  2. `Send Reminders` is restricted to owning `Committee Chair` and owning `Committee Co-Chair`.
  3. Event-wide sharing applies to individual `TaskEvidence` files.
  4. Event tabs = `Overview | Committees | Gantt | Calendar | Files | Chat`; Committee tabs = `Tasks | Deliverables | Gantt | Calendar | Files | Chat | Members` (Event `Chairperson` & `Co-Chair` inspect committee details through the committee workspace / overview).
- **TDD & Restraint Rule:** Write failing test checks before production edits; zero cosmetic/animation/gradient tweaks; preserve pre-existing `$safeBroadcast` edits in `Committee.php` and `ChatAuthorizationService.php`.

---

## File Structure Map

### Backend Modifications & Additions
- **Migrations:**
  - Create `ITASK/backend/database/migrations/2026_12_05_000001_standardize_roles_event_wide_sharing_and_duplicate_guards.php` — backfills `project_role_assignments.role` (`Project Leader` -> `Chairperson`, `Project Committee`/`Project Staff` -> `Committee Chair`, `Committee Staff`/`Project Member` -> `Member`); adds `is_shared_event_wide`, `shared_by`, `shared_at` on `task_evidences`; adds `normalized_title`, `so_number`, `normalized_so_number` on `projects` with PostgreSQL partial unique indexes (`WHERE deleted_at IS NULL AND status != 'Archived'`); adds `normalized_title` on `tasks`.
- **Models & Normalization Helpers:**
  - Modify `ITASK/backend/app/Services/Authorization/RoleRegistry.php`
  - Modify `ITASK/backend/app/Models/ProjectRoleAssignment.php`
  - Modify `ITASK/backend/app/Models/Project.php` (normalize `title` + `so_number` helpers, fillable fields)
  - Modify `ITASK/backend/app/Models/Task.php` (normalize `title` helper, fillable/casts)
  - Modify `ITASK/backend/app/Models/TaskEvidence.php` (fillable/casts + `sharedBy()` relation)
- **Authorization & Policies:**
  - Modify `ITASK/backend/app/Services/Authorization/AuthorizationService.php`
  - Modify `ITASK/backend/app/Policies/CommitteePolicy.php`
  - Modify `ITASK/backend/app/Policies/ActivityPolicy.php`
  - Modify `ITASK/backend/app/Policies/TaskPolicy.php`
  - Modify `ITASK/backend/app/Services/Chat/ChatAuthorizationService.php` (preserve `$safeBroadcast`; update role queries cleanly)
- **Core Services:**
  - Modify `ITASK/backend/app/Services/SharedPropsService.php`
  - Modify `ITASK/backend/app/Services/Dashboard/DashboardService.php`
  - Modify `ITASK/backend/app/Services/Tasks/MyTasksService.php`
  - Modify `ITASK/backend/app/Services/Calendar/CalendarEventService.php`
  - Modify `ITASK/backend/app/Services/Projects/ProjectListingService.php`
  - Modify `ITASK/backend/app/Services/ProjectTimelineService.php`
  - Modify `ITASK/backend/app/Services/AI/OllamaResumeScreeningService.php` (connect 18-skill `UserSkillRating` + `DeliverableSkillRequirement` + `TaskSkillRequirement`)
- **Requests, Notifications & Controllers (Web + API):**
  - Modify `ITASK/backend/app/Http/Requests/StoreProjectRequest.php`, `StoreCommitteeRequest.php`, `UpdateCommitteeRequest.php`, `AssignCommitteeMemberRequest.php`, `StoreProjectPersonnelRequest.php`, `StoreTaskRequest.php`, `StoreProjectTaskRequest.php`, `UpdateTaskRequest.php`
  - Modify `ITASK/backend/app/Notifications/OverallChairTransferInitiatedNotification.php`, `OverallChairTransferRespondedNotification.php`
  - Modify `ITASK/backend/app/Http/Controllers/ProjectController.php`
  - Modify `ITASK/backend/app/Http/Controllers/CommitteeController.php` (pass scoped tasks, timeline, calendar, committee files, and chat props for Committee 3-tier tabs)
  - Modify `ITASK/backend/app/Http/Controllers/ActivityController.php`
  - Modify `ITASK/backend/app/Http/Controllers/TaskController.php` (fix `storeProjectTask` `$project`/`$committee` closure capture + gate check + scoped duplicate check + `recommendAssignees`)
  - Modify `ITASK/backend/app/Http/Controllers/TaskEvidenceController.php` (add `toggleEventWideShare` & `downloadShared`)
  - Modify `ITASK/backend/app/Http/Controllers/MemberProfileController.php`, `MemberResumeController.php`, `ChatController.php`, `SpecialOrderImportController.php`, `CoChairDesignationController.php`, `ProjectPersonnelController.php`, `ProjectLeaderTransferController.php`, `Admin/AdminDashboardController.php`
  - Modify `ITASK/backend/app/Http/Controllers/Api/ApiProjectController.php`, `ApiCommitteeController.php`, `ApiTaskWorkflowController.php`, `ApiWorkspaceController.php`, `ApiAdminController.php`
  - Modify `ITASK/backend/routes/web.php`, `ITASK/backend/routes/api.php`
- **Seeders & S.O. Benchmark Fixtures:**
  - Modify `ITASK/backend/database/seeders/DatabaseSeeder.php`, `DevTestDataSeeder.php`
  - Create `ITASK/backend/tests/Fixtures/so/` (`sample_so_755.docx`, `sample_so_755.png`, `sample_so_755_digital.pdf`, `sample_so_755_scanned.pdf`, `sample_so_755.txt`)
- **Tests:**
  - Update existing role/permission tests (`RoleNavigationAndChecklistAuthorizationTest`, `ActivitySubmissionReviewTest`, `TaskAndChecklistBackendTest`, `TaskOwnershipAndIntegrityTest`, `TaskReviewWorkflowTest`, `ActivityBackendFoundationTest`, `ProjectTaskCreationWithChecklistAndDeliverablesTest`, `CoChairDesignationTest`, `CommitteeAuthorizationTest`, `CommitteeMemberAssignmentTest`, `CommitteeManagementTest`, `CommitteeStaffAssignmentTest`, `ProjectAuthorizationTest`, `ProjectInformationDisplayTest`, `ProjectTimelineAndProgressTest`, `DashboardAndNotificationUITest`, `SmartSpecialOrderImportTest`, `EligibilityQuestionnaireTest`, `ChatDynamicMembershipAndAuthorizationTest`, `AdminManagementTest`, `PhaseBMiddlewarePerformanceTest`, `PhaseCEventNavigationBenchmarkTest`, `Api/*`)
  - Create `ITASK/backend/tests/Feature/RevisedRoleAndCrossCommitteeSecurityTest.php`
  - Create `ITASK/backend/tests/Feature/DuplicateEventAndTaskGuardrailTest.php`
  - Create `ITASK/backend/tests/Feature/EventWideFileSharingTest.php`
  - Create `ITASK/backend/tests/Feature/SkillIntegratedRecommendationTest.php`

### Frontend Modifications & Additions
- **Shared Config / Helpers / Types:**
  - Modify `ITASK/frontend/resources/js/Config/navigation.ts`, `lib/permissions.ts`, `types/index.ts`, `Components/ProjectRoleBadge.tsx`, `Components/NotificationDropdown.tsx`, `Components/CommandPalette.tsx`, `Layouts/AppLayout.tsx`
- **Reusable Workspace Panels & Modals:**
  - Create `ITASK/frontend/resources/js/Components/WorkspaceCalendarPanel.tsx` (reusable inline Calendar panel shared by `/calendar`, `Projects/Show`, and `Committees/Show`)
  - Create `ITASK/frontend/resources/js/Components/WorkspaceChatPanel.tsx` (reusable inline/embedded project or committee chat link/summary panel without full-page iframe hacks)
  - Modify `ITASK/frontend/resources/js/Components/CreateProjectModal.tsx` (handle 422 duplicate conflict + existing event link)
  - Modify `ITASK/frontend/resources/js/Components/TaskAssigneeDeliberationPanel.tsx` (render 18-skill match score + domain breakdown clearly inside modal)
  - Modify `ITASK/frontend/resources/js/Components/GanttTimeline.tsx` (remove trailing `<ExternalLink>` icon, prune empty filtered groups, respect `can.view`)
- **Pages:**
  - Modify `ITASK/frontend/resources/js/Pages/Projects/Index.tsx`, `Pages/Projects/Show.tsx`, `Pages/Projects/SmartSOImport.tsx`
  - Modify `ITASK/frontend/resources/js/Pages/Committees/Show.tsx`
  - Modify `ITASK/frontend/resources/js/Pages/Activities/Show.tsx`
  - Modify `ITASK/frontend/resources/js/Pages/Welcome.tsx`, `Pages/MyTasks/Index.tsx`, `Pages/Calendar/Index.tsx`, `Pages/Chat/Index.tsx`, `Components/Chat/ChatDetailsPanel.tsx`, `Components/Chat/CreateTaskModal.tsx`, `Pages/Admin/Dashboard.tsx`, `Pages/Timeline/Index.tsx`

---

### Task 1: Schema Migration for Roles, Event-Wide File Sharing, and Duplicate Guards

**Files:**
- Create: `ITASK/backend/database/migrations/2026_12_05_000001_standardize_roles_event_wide_sharing_and_duplicate_guards.php`
- Modify: `ITASK/backend/app/Services/Authorization/RoleRegistry.php:5-30`
- Modify: `ITASK/backend/app/Models/ProjectRoleAssignment.php:13-105`
- Modify: `ITASK/backend/app/Models/Project.php:29-74`
- Modify: `ITASK/backend/app/Models/Task.php:29-46`
- Modify: `ITASK/backend/app/Models/TaskEvidence.php:15-41`

- [ ] **Step 1: Write failing unit/feature test asserting canonical role constants and schema columns exist**

Create `ITASK/backend/tests/Feature/RevisedRoleAndCrossCommitteeSecurityTest.php`:
```php
<?php

namespace Tests\Feature;

use App\Services\Authorization\RoleRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class RevisedRoleAndCrossCommitteeSecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_canonical_roles_and_security_schema_columns_exist(): void
    {
        $this->assertSame('Chairperson', RoleRegistry::ROLE_CHAIRPERSON);
        $this->assertSame('Committee Chair', RoleRegistry::ROLE_COMMITTEE_CHAIR);
        $this->assertSame('Co-Chair', RoleRegistry::ROLE_CO_CHAIR);
        $this->assertSame('Member', RoleRegistry::ROLE_MEMBER);
        $this->assertSame('System Administrator', RoleRegistry::ROLE_SYSTEM_ADMIN);

        $this->assertTrue(Schema::hasColumns('projects', ['normalized_title', 'so_number', 'normalized_so_number']));
        $this->assertTrue(Schema::hasColumn('tasks', 'normalized_title'));
        $this->assertTrue(Schema::hasColumns('task_evidences', ['is_shared_event_wide', 'shared_by', 'shared_at']));
    }
}
```

- [ ] **Step 2: Run test to verify failure**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test tests/Feature/RevisedRoleAndCrossCommitteeSecurityTest.php"`
Expected: FAIL with undefined constant `RoleRegistry::ROLE_CHAIRPERSON` and false schema assertions.

- [ ] **Step 3: Create migration with role backfill, `task_evidences` sharing columns, and partial unique indexes**

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private function normalizeValue(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $collapsed = preg_replace('/\s+/u', ' ', trim($value));
        $normalized = mb_strtolower($collapsed ?? '');
        return $normalized === '' ? null : $normalized;
    }

    public function up(): void
    {
        // 1. Projects normalization & S.O. number columns
        Schema::table('projects', function (Blueprint $table) {
            if (! Schema::hasColumn('projects', 'normalized_title')) {
                $table->string('normalized_title', 255)->nullable()->after('title');
            }
            if (! Schema::hasColumn('projects', 'so_number')) {
                $table->string('so_number', 120)->nullable()->after('normalized_title');
            }
            if (! Schema::hasColumn('projects', 'normalized_so_number')) {
                $table->string('normalized_so_number', 120)->nullable()->after('so_number');
            }
        });

        // Backfill normalized_title safely (suffixing any pre-existing legacy collisions so unique index succeeds)
        $seenTitles = [];
        DB::table('projects')->orderBy('id')->get(['id', 'title', 'status', 'deleted_at', 'so_number'])->each(function ($row) use (&$seenTitles) {
            $norm = $this->normalizeValue($row->title) ?? ('event-' . $row->id);
            $isActive = $row->deleted_at === null && $row->status !== 'Archived';
            if ($isActive) {
                $key = $norm;
                if (isset($seenTitles[$key])) {
                    $norm = $norm . ' #' . $row->id;
                }
                $seenTitles[$norm] = true;
            }
            DB::table('projects')->where('id', $row->id)->update([
                'normalized_title' => $norm,
                'normalized_so_number' => $this->normalizeValue($row->so_number),
            ]);
        });

        if (Schema::getConnection()->getDriverName() === 'pgsql') {
            DB::statement("CREATE UNIQUE INDEX IF NOT EXISTS projects_active_normalized_title_unique ON projects (normalized_title) WHERE deleted_at IS NULL AND status <> 'Archived'");
            DB::statement("CREATE UNIQUE INDEX IF NOT EXISTS projects_active_normalized_so_unique ON projects (normalized_so_number) WHERE normalized_so_number IS NOT NULL AND deleted_at IS NULL AND status <> 'Archived'");
        }

        // 2. Tasks normalized_title column
        Schema::table('tasks', function (Blueprint $table) {
            if (! Schema::hasColumn('tasks', 'normalized_title')) {
                $table->string('normalized_title', 255)->nullable()->after('title');
            }
            $table->index(['activity_id', 'normalized_title'], 'tasks_activity_normalized_title_idx');
        });

        DB::table('tasks')->orderBy('id')->get(['id', 'title'])->each(function ($row) {
            DB::table('tasks')->where('id', $row->id)->update([
                'normalized_title' => $this->normalizeValue($row->title),
            ]);
        });

        // 3. Task evidences event-wide sharing columns
        Schema::table('task_evidences', function (Blueprint $table) {
            if (! Schema::hasColumn('task_evidences', 'is_shared_event_wide')) {
                $table->boolean('is_shared_event_wide')->default(false)->after('remarks');
                $table->foreignId('shared_by')->nullable()->after('is_shared_event_wide')->constrained('users')->nullOnDelete();
                $table->timestamp('shared_at')->nullable()->after('shared_by');
                $table->index('is_shared_event_wide', 'task_evidences_shared_idx');
            }
        });

        // 4. Backfill canonical role names on project_role_assignments
        DB::table('project_role_assignments')->where('role', 'Project Leader')->update(['role' => 'Chairperson']);
        DB::table('project_role_assignments')->whereIn('role', ['Project Committee', 'Project Staff'])->update(['role' => 'Committee Chair']);
        DB::table('project_role_assignments')->whereIn('role', ['Committee Staff', 'Project Member'])->update(['role' => 'Member']);
    }

    public function down(): void
    {
        if (Schema::getConnection()->getDriverName() === 'pgsql') {
            DB::statement('DROP INDEX IF EXISTS projects_active_normalized_title_unique');
            DB::statement('DROP INDEX IF EXISTS projects_active_normalized_so_unique');
        }
        Schema::table('projects', function (Blueprint $table) {
            $table->dropColumn(['normalized_title', 'so_number', 'normalized_so_number']);
        });
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex('tasks_activity_normalized_title_idx');
            $table->dropColumn('normalized_title');
        });
        Schema::table('task_evidences', function (Blueprint $table) {
            $table->dropIndex('task_evidences_shared_idx');
            $table->dropForeign(['shared_by']);
            $table->dropColumn(['is_shared_event_wide', 'shared_by', 'shared_at']);
        });
    }
};
```

- [ ] **Step 4: Update `RoleRegistry`, `ProjectRoleAssignment`, `Project`, `Task`, and `TaskEvidence`**

Update `RoleRegistry.php`:
```php
class RoleRegistry
{
    public const ROLE_CHAIRPERSON = 'Chairperson';
    public const ROLE_COMMITTEE_CHAIR = 'Committee Chair';
    public const ROLE_CO_CHAIR = 'Co-Chair';
    public const ROLE_MEMBER = 'Member';
    public const ROLE_SYSTEM_ADMIN = 'System Administrator';

    // Backward-compatible constant aliases mapped to canonical role strings
    public const ROLE_PROJECT_LEADER = self::ROLE_CHAIRPERSON;
    public const ROLE_PROJECT_COMMITTEE = self::ROLE_COMMITTEE_CHAIR;
    public const ROLE_PROJECT_STAFF = self::ROLE_COMMITTEE_CHAIR;
    public const ROLE_COMMITTEE_STAFF = self::ROLE_MEMBER;
    public const ROLE_PROJECT_MEMBER = self::ROLE_MEMBER;

    public const PROJECT_ROLES = [
        self::ROLE_CHAIRPERSON,
        self::ROLE_COMMITTEE_CHAIR,
        self::ROLE_MEMBER,
    ];

    public static function normalizeRole(?string $role): ?string
    {
        return match (trim((string) $role)) {
            'Project Leader', 'Overall Chair', 'Chairperson' => self::ROLE_CHAIRPERSON,
            'Project Committee', 'Project Staff', 'Committee Chair', 'Committee Chairperson' => self::ROLE_COMMITTEE_CHAIR,
            'Co-Chair', 'Co-Chairperson', 'Event Co-Chair', 'Committee Co-Chair' => self::ROLE_CO_CHAIR,
            'Committee Staff', 'Project Member', 'Member' => self::ROLE_MEMBER,
            'System Administrator' => self::ROLE_SYSTEM_ADMIN,
            '' => null,
            default => $role,
        };
    }

    public static function isValidProjectRole(?string $role): bool
    {
        return in_array(self::normalizeRole($role), self::PROJECT_ROLES, true);
    }
}
```
Mirror canonical constants + `ROLE_*` aliases in `ProjectRoleAssignment.php` (`isLeader()`, `isStaff()` -> `isCommitteeChair()`, `isMember()`). Add `normalizeTitle(?string)` static helpers & `saving` hooks in `Project.php` and `Task.php` populating `normalized_title` and `normalized_so_number`, and add `is_shared_event_wide`, `shared_by`, `shared_at` casts/fillable + `sharedBy()` to `TaskEvidence.php`.

- [ ] **Step 5: Run test to verify pass**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test tests/Feature/RevisedRoleAndCrossCommitteeSecurityTest.php"`
Expected: PASS.

---

### Task 2: Section 4 `AuthorizationService`, Policies, and Cross-Committee Query Isolation

**Files:**
- Modify: `ITASK/backend/app/Services/Authorization/AuthorizationService.php:15-818`
- Modify: `ITASK/backend/app/Policies/CommitteePolicy.php:1-64`
- Modify: `ITASK/backend/app/Policies/ActivityPolicy.php:1-71`
- Modify: `ITASK/backend/app/Policies/TaskPolicy.php:1-113`
- Modify: `ITASK/backend/app/Http/Requests/UpdateTaskRequest.php:19-225`
- Modify: `ITASK/backend/app/Http/Requests/StoreProjectPersonnelRequest.php`, `StoreCommitteeRequest.php`, `UpdateCommitteeRequest.php`, `AssignCommitteeMemberRequest.php`, `StoreProjectRequest.php`

- [ ] **Step 1: Expand `RevisedRoleAndCrossCommitteeSecurityTest.php` with failing Section 4 RBAC & cross-committee assertions**

Add tests covering:
- `test_event_chairperson_cannot_create_deliverable_or_create_assign_review_tasks` (expects 403)
- `test_event_co_chair_is_read_only_for_deliverables_tasks_docs_and_reviews` (expects 403 on mutations, 200 on viewing)
- `test_committee_chair_exclusively_reviews_own_committee_tasks_and_deliverables` (Committee Co-Chair receives 403 on `/tasks/{task}/approve` and `/return`)
- `test_committee_co_chair_can_assign_tasks_in_own_committee_but_cannot_create_delete_or_edit_requirements` (expects 200 on assignee change, 403 on `tasks.store`, title/deadline edit, checklist create)
- `test_cross_committee_member_or_chair_cannot_view_another_committee_activity_or_create_via_project_tasks_store` (expects 403 on `activities.show` and `projects.tasks.store` targeting Committee B)
- `test_system_admin_is_blocked_from_all_event_committee_so_and_review_operations` (expects 403)

- [ ] **Step 2: Run test to verify failures**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test tests/Feature/RevisedRoleAndCrossCommitteeSecurityTest.php"`
Expected: FAIL (legacy permissions allow Leader/Event Co-Chair/Committee Co-Chair/Admin and cross-committee `canViewActivity`).

- [ ] **Step 3: Refactor `AuthorizationService`, Policies, and Requests to enforce Section 4 verbatim**

Key invariants in `AuthorizationService.php`:
1. Every project/committee/activity/task/checklist/evidence/co-chair method starts with `if (! $user || $this->isAdmin($user)) { return false; }`.
2. `isStaffInCommittee` checks canonical `ROLE_COMMITTEE_CHAIR` (`Committee Chair`); `isMemberInCommittee` checks canonical `ROLE_MEMBER` (`Member`).
3. `canViewActivity($user, $activity)`: allow ONLY `isProjectLeader || isEventCoChair || isStaffInCommittee($user, $committee) || isCommitteeCoChair($user, $committee) || isMemberInCommittee($user, $committee)` (remove the `canViewProject` short-circuit at `L329-331`!).
4. `canCreateActivity` & `canManageActivity`: allow ONLY `isStaffInCommittee($user, $committee)`.
5. `canReviewActivity` & `canReviewTask`: allow ONLY `isStaffInCommittee($user, $committee)` (remove `isCommitteeCoChair`!).
6. `canSendActivityReminder`: allow ONLY `isStaffInCommittee($user, $committee) || isCommitteeCoChair($user, $committee)`.
7. `canCreateTask`, `canDeleteTask`, `canCreateProjectTask`: allow ONLY `isStaffInCommittee($user, $committee)`. In `canCreateProjectTask`, check the requested `committee_id` or `activity_id` committee specifically (and deny if no authorized committee belongs to the user).
8. `canUpdateTask`:
   - Full config (`title`, `description`, `due_date`, `priority`, `requires_review`, `assigned_to`/`assignee_ids`): `isStaffInCommittee($user, $committee)`.
   - Split new method `canAssistTaskAssignment($user, $task)`: true for `isStaffInCommittee($user, $committee) || isCommitteeCoChair($user, $committee)`.
   - Task execution status: assigned `Member` / assignee (via `assigned_to` OR `task_assignees` pivot!).
9. `canManageChecklist` & `canToggleChecklistItem`:
   - Create/delete checklist items: `isStaffInCommittee($user, $committee)` only (NOT Leader, Event Co-Chair, Committee Co-Chair, or unassigned Members).
   - Toggle `is_completed`: assignee via `assigned_to` OR `task_assignees`, or `isStaffInCommittee`.
10. `canSubmitActivity` / `canSubmitTaskReview` / `canUploadEvidence` / `canDeleteEvidence`: check both `$task->assigned_to === $user->id` and `task_assignees` pivot.
11. `canToggleEventWideFileSharing($user, $evidence)`: `$user && ! $this->isAdmin($user) && $this->isStaffInCommittee($user, $evidence->task->activity->committee)`.
12. `CommitteePolicy::manageMembers`: fix mismatch (`return $this->authService->canManageCommittee($user, $committee);` matching Event `Chairperson`-only roster rule!).
13. Update `UpdateTaskRequest::authorize` & `rules` to match items 8–9 cleanly (allow `Committee Co-Chair` to patch `assigned_to`/`assignee_ids` only; block Leader/Event Co-Chair; deny setting `status` to `Completed`/`Returned` directly when `requires_review` is true).
14. Reject `is_admin = true` users inside `StoreProjectPersonnelRequest`, `StoreCommitteeRequest`, `UpdateCommitteeRequest`, `AssignCommitteeMemberRequest`, `CoChairDesignationController`, and `SpecialOrderImportController`.

- [ ] **Step 4: Run test to verify Section 4 service/policy rules pass**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test tests/Feature/RevisedRoleAndCrossCommitteeSecurityTest.php"`
Expected: PASS on policy/gate methods (remaining controller payload checks wired in Task 3).

---

### Task 3: Payload Isolation across Controllers/Services + Event-Wide Individual File Sharing + Duplicate Guardrails

**Files:**
- Modify: `ITASK/backend/app/Services/SharedPropsService.php`, `Dashboard/DashboardService.php`, `Tasks/MyTasksService.php`, `Calendar/CalendarEventService.php`, `Projects/ProjectListingService.php`, `ProjectTimelineService.php`
- Modify: `ITASK/backend/app/Http/Controllers/ProjectController.php`, `CommitteeController.php`, `ActivityController.php`, `TaskController.php`, `TaskEvidenceController.php`, `MemberProfileController.php`, `MemberResumeController.php`, `ChatController.php`, `SpecialOrderImportController.php`, `CoChairDesignationController.php`, `ProjectPersonnelController.php`, `Admin/AdminDashboardController.php`
- Modify: `ITASK/backend/app/Http/Controllers/Api/ApiProjectController.php`, `ApiCommitteeController.php`, `ApiTaskWorkflowController.php`, `ApiWorkspaceController.php`, `ApiAdminController.php`
- Modify: `ITASK/backend/routes/web.php`, `ITASK/backend/routes/api.php`
- Create Tests: `ITASK/backend/tests/Feature/DuplicateEventAndTaskGuardrailTest.php`, `ITASK/backend/tests/Feature/EventWideFileSharingTest.php`

- [ ] **Step 1: Write failing feature tests for Duplicate Event/Task Guardrails & Event-Wide File Sharing & Controller Payload Isolation**

In `DuplicateEventAndTaskGuardrailTest.php`:
- Assert normalizing whitespace/case (`"  Annual   IT  Summit  "` vs `"annual it summit"`) blocks duplicate creation in `ProjectController::store`, `ApiProjectController::store`, and `SpecialOrderImportController::confirm` (same active `so_number` or normalized title) and returns 422 JSON/validation payload with `existing_project` (`id`, `title`, `url`); archived/deleted projects do NOT block recreation; PostgreSQL unique index rejects direct concurrent race.
- Assert creating a duplicate normalized-title task within the same committee/deliverable returns validation alert with existing task link, while creating the same task title in a *different* committee succeeds.

In `EventWideFileSharingTest.php`:
- Assert committee evidence is private by default (403 to Member in Committee B).
- Assert ONLY owning `Committee Chair` of Committee A can toggle `is_shared_event_wide` (403 for Chairperson, Co-Chairs, Member, Admin, Chair B).
- Assert Member in Committee B can download/view the shared file read-only while toggle is ON, still gets 403 on parent task/deliverable/other unshared files, cannot change approval status/delete, and immediately gets 403 again once toggled OFF.

- [ ] **Step 2: Run new tests to verify failure**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test tests/Feature/DuplicateEventAndTaskGuardrailTest.php tests/Feature/EventWideFileSharingTest.php"`
Expected: FAIL.

- [ ] **Step 3: Implement payload stripping, file sharing endpoints, duplicate guardrails & API bugfixes**

1. **`SharedPropsService`, `DashboardService`, `ApiWorkspaceController`:** Query canonical `ROLE_COMMITTEE_CHAIR`, exclude `leaderProjectIds` from `pendingReviewsCount`/`pendingReviews`, include `CoChairDesignation` in project queries, and update `MyTasksService` to map `ROLE_COMMITTEE_CHAIR => 'staff'`.
2. **`ProjectController::show` & `ApiProjectController::show`:**
   - Remove `isEventCoChair` from `can.uploadDocument` (`L358`) and fix `can.createActivity` (`false` for `isProjectLeader`).
   - Non-assigned committees emit **summary only**: `{ id, name, progress, status, can: { view, ... } }` (omit `description`, `membersCount` details if private or keep count? Keep ONLY committee name, overall progress, general status — `activities => []`, `members => []`, `head => null`, `leadName => null` when `!$canView`).
   - Filter `activities` strictly via `$authService->canViewActivity` and `tasks` strictly via `$authService->canViewTask` (`ProjectController::show:458-530` currently leaks ALL project tasks and evidences!).
   - Strip `projectStaff`/`projectMembers` for non-chairs or scope rosters to viewable committees; expose `sharedCommitteeFiles` (same-event `TaskEvidence` where `is_shared_event_wide = true`, safe filename + committee name + uploader + read-only download route ONLY, zero parent task link unless viewer can view that task!).
   - Fix `ProjectTimelineService` totals to aggregate only viewable committees for committee-scoped users.
3. **`CommitteeController::show`:** Enforce strict committee scope; pass `tasks` (all tasks across committee deliverables with status/priority/assignee/evidence summary for the new **`Tasks`** tab!), `timelineData` (committee-scoped `GanttTimeline` payload), `calendarEvents` (committee-scoped calendar items), `committeeFiles` (`TaskEvidence` items with `can_toggle_share`, `is_shared_event_wide`, read-only metadata), `chat` summary (`id` + unread count for `Chat` tab), and explicit contextual `committeeRole` (`Chairperson` / `Co-Chair` / `Committee Chair` / `Member`). Restrict `otherCommittees` / cross-committee candidate CVs from non-Chairperson views.
4. **`MemberProfileController::show` & `MemberResumeController::show`:** Gate shared-task visibility by common committee membership (or Event Chair/Event Co-Chair); block Admin CV bypass (`403`); scope committee chair CV inspection strictly to members/candidates within authorized scope.
5. **`ChatController`:** Restrict `$pinnedTasks` (`L471-490`) to active committee (when `TYPE_COMMITTEE`); verify `canAccessEventChat` inside sidebar list (`L65-214`); gate embedded task cards via `Gate::allows('view', $m->task)` in `index()`; restrict `updateSettings`/`updateAvatar`/`destroyAvatar` (`L1396-1477`) strictly to owning `Committee Chair` or Event `Chairperson`; remove `first()` fallback in `createTask` and enforce `Committee Chair` task creation auth (`Committee Co-Chair` / `Chairperson` / `Event Co-Chair` blocked).
6. **`TaskController::storeProjectTask` & `recommendAssignees`:** Fix missing `$project`/`$committee` in closure `use (...)` at `L97`; strictly require `Committee Chair` ownership on resolved `$committee` via `Gate::authorize('create', [Task::class, $activity])`; remove Leader/Event Co-Chair from `recommendAssignees` (keep owning `Committee Chair` & scoped `Committee Co-Chair` for own `committee_id` only).
7. **`ApiTaskWorkflowController`:** Pass `$request->user()` (User object) instead of `'approved'` in `approveTask` (`L174`), enforce evidence requirement in `submitTask`, apply `ReviewTaskRequest` validation cleanly, and fix submit notifications (`ROLE_COMMITTEE_CHAIR`).
8. **`TaskEvidenceController` + `routes/web.php` / `routes/api.php`:** Add `PATCH .../evidence/{evidence}/share` (`toggleShare`) and `GET /projects/{project}/shared-files/{evidence}/download` (`downloadShared` verifying same-event participant + `is_shared_event_wide === true`).
9. **Duplicate Guardrails & Error Sanitation:**
   - Extract shared helper `DuplicateGuardService` (checks normalized title & `so_number` inside `DB::transaction` on non-archived/non-deleted projects + catches PostgreSQL `23505` unique violation -> returns `existing_project: { id, title, url }`; checks committee/deliverable-scoped task normalized title -> returns `existing_task: { id, title, activity_id, url }`). Wire into `ProjectController::store`, `ApiProjectController::store`, `SpecialOrderImportController::confirm` (storing `so_number`), `TaskController::store`, `TaskController::storeProjectTask`, `ChatController::createTask`, `ApiTaskWorkflowController::storeTask`.
   - Fix `SpecialOrderImportController::parse` (`L88-95`) to log raw `$e` server-side and return sanitized human-readable messages to clients; block `is_admin` on `create/parse/confirm`; fix hardcoded `mime_type` at `L215` to detect real MIME from file/extension (`docx`, `png`, `jpg`, `txt`, `pdf`).

- [ ] **Step 4: Run security, sharing, and duplicate guardrail tests**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test tests/Feature/RevisedRoleAndCrossCommitteeSecurityTest.php tests/Feature/DuplicateEventAndTaskGuardrailTest.php tests/Feature/EventWideFileSharingTest.php"`
Expected: PASS.

---

### Task 4: Reconcile Existing Test Suite & Verify Full Backend Green

**Files:**
- Modify impacted Feature tests (`RoleNavigationAndChecklistAuthorizationTest`, `ActivitySubmissionReviewTest`, `TaskAndChecklistBackendTest`, `TaskOwnershipAndIntegrityTest`, `TaskReviewWorkflowTest`, `ActivityBackendFoundationTest`, `ProjectTaskCreationWithChecklistAndDeliverablesTest`, `CoChairDesignationTest`, `CommitteeAuthorizationTest`, `CommitteeMemberAssignmentTest`, `CommitteeManagementTest`, `CommitteeStaffAssignmentTest`, `ProjectAuthorizationTest`, `ProjectInformationDisplayTest`, `ProjectTimelineAndProgressTest`, `DashboardAndNotificationUITest`, `SmartSpecialOrderImportTest`, `EligibilityQuestionnaireTest`, `ChatDynamicMembershipAndAuthorizationTest`, `AdminManagementTest`, `PhaseBMiddlewarePerformanceTest`, `PhaseCEventNavigationBenchmarkTest`, `Api/*`)

- [ ] **Step 1: Update role string assertions and invert old Leader/Co-Chair/Cross-Committee assertions to Section 4 `403` expectations**
- [ ] **Step 2: Run full PHPUnit test suite and confirm 0 failures**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test"`
Expected: All unit & feature tests PASS with 0 failures and 0 skipped tests.

---

### Task 5: ClickUp 3-Tier Workspace Shells (`Projects/Show` & `Committees/Show`) + Committee Chair Task-Status Filtering

**Files:**
- Create: `ITASK/frontend/resources/js/Components/WorkspaceCalendarPanel.tsx`
- Modify: `ITASK/frontend/resources/js/Pages/Calendar/Index.tsx` (reuse `WorkspaceCalendarPanel`)
- Modify: `ITASK/frontend/resources/js/Pages/Projects/Show.tsx`
- Modify: `ITASK/frontend/resources/js/Pages/Committees/Show.tsx`
- Modify: `ITASK/frontend/resources/js/Components/GanttTimeline.tsx` (prune empty filtered groups, remove `<ExternalLink>` clutter, respect `can.view`)

- [ ] **Step 1: Extract reusable `WorkspaceCalendarPanel.tsx` & wire inline `Calendar` tabs**
  - Month/list deadline grid supporting event-wide or single-committee scoped `CalendarEvent[]` props, empty-state handling, and keyboard navigation (`WCAG 2.2`).
- [ ] **Step 2: Upgrade `Projects/Show.tsx` to ClickUp 3-Tier Header & 6 Event Tabs**
  - **Tier 1:** Breadcrumb `Events › {Event}` + Role Badge + **max 1 role-permitted Primary CTA** (`+ Add Committee` for `Chairperson`) + **1 `•••` menu** (`Transfer Leadership`, `Event Co-Chairs`, `Edit Event`, `Archive`, `Delete` for `Chairperson`; hide unauthorized `•••` completely). Remove pulsing `Send Reminders` and dead `CreateProjectTaskModal`/`ProjectTaskDetailsModal`/`editingCommittee`.
  - **Tier 2 (Single Row Tabs):** `Overview | Committees | Gantt | Calendar | Files | Chat` (remove unrestricted cross-committee flat `Deliverables` tab; keep `Committees` tab showing summary progress for non-assigned committees and `Open` link only where `committee.can.view` is true).
  - **`Files` tab:** Add uploader attribution + separate **"Shared Committee Files (Read-Only)"** section showing event-wide shared `TaskEvidence` files.
- [ ] **Step 3: Upgrade `Committees/Show.tsx` to ClickUp 3-Tier Header & Committee Tabs + Comment 2 Task-Status Filters**
  - **Tier 1:** Breadcrumb `Events › {Event} › {Committee}` + explicit Role Badge (`Committee Chair` / `Co-Chair` / `Member` / `Chairperson`) + **max 1 Primary CTA** (`+ Add Task` on `Tasks` tab or `+ Add Deliverable` on `Deliverables` tab for `Committee Chair`) + **1 `•••` menu** (`Designate Co-Chair`, `Edit Committee`, `Assign Committee Chair`, `Remove Committee` — remove duplicate `head` `<select>` inside Edit modal).
  - **Tier 2 (Single Row Tabs):** `Tasks | Deliverables | Gantt | Calendar | Files | Chat | Members` (`Members` shown to `Committee Chair`, `Co-Chair`, `Chairperson`).
  - **Tier 3 Compact Filter & Action Bar:** On `Tasks` tab, render status pills (`All`, `To Do`, `In Progress`, `Under Review`, `Returned`, `Completed`) + Search + Assignee filter + `+ Add Task` (`Committee Chair` only); show clean Review CTA (`Approve` / `Return`) exclusively for owning `Committee Chair`; use accessible `•••` row menu for `Members` cards instead of hover-only `opacity-0`; inside `Files` tab, render owning `Committee Chair` `"Share Event-Wide"` switch per `TaskEvidence` row.
- [ ] **Step 4: Build & type-check**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\frontend && npx tsc --noEmit && npm run build"`

---

### Task 6: UI Decluttering, Role Label Cleanup & Global Duplicate Guardrail Modals

**Files:**
- Modify: `ITASK/frontend/resources/js/Config/navigation.ts`, `lib/permissions.ts`, `types/index.ts`, `Components/ProjectRoleBadge.tsx`
- Modify: `ITASK/frontend/resources/js/Layouts/AppLayout.tsx`, `Components/CommandPalette.tsx`, `Components/CreateProjectModal.tsx`, `Components/NotificationDropdown.tsx`
- Modify: `ITASK/frontend/resources/js/Pages/Projects/Index.tsx`, `Pages/Welcome.tsx`, `Pages/Activities/Show.tsx`, `Pages/MyTasks/Index.tsx`, `Pages/Chat/Index.tsx`, `Components/Chat/ChatDetailsPanel.tsx`, `Components/Chat/CreateTaskModal.tsx`, `Pages/Admin/Dashboard.tsx`, `Pages/Timeline/Index.tsx`, `Pages/Projects/SmartSOImport.tsx`

- [ ] **Step 1: Synchronize central role config, permissions matrix & fix 3 pre-existing TypeScript errors**
  - Update `navigation.ts`, `ProjectRoleBadge.tsx`, `types/index.ts`, `permissions.ts` to canonical roles (`Chairperson`, `Committee Chair`, `Co-Chair`, `Member`, `System Administrator`), remove dead `drag_gantt`, block `is_admin` across all project/task permissions, and remove raw `'Project Staff'` / `'Overall Chair'` / `'Co-Chairperson'` strings everywhere.
  - Fix the 3 baseline `tsc` errors in `NotificationDropdown.tsx`, `Chat/Index.tsx`, and `MyTasks/Index.tsx`.
- [ ] **Step 2: Apply Project-First framing & remove excess buttons / duplicate controls**
  - `AppLayout.tsx` & `CommandPalette.tsx`: Remove `Smart S.O. Import` & duplicate sidebar links from User Profile dropdown; restrict `CommandPalette` links/quick actions by user role and `is_admin`.
  - `Projects/Index.tsx` & `Welcome.tsx`: Keep Manual **`+ New Event`** primary (`Smart S.O. Import` placed inside a clean `+ New Event` choice or secondary action for eligible users only); hide unauthorized buttons rather than showing disabled buttons; remove duplicate Dashboard `Search...` button and Timeline shortcut; unify Table & Grid `•••` menus.
  - `CreateProjectModal.tsx` & `SmartSOImport.tsx`: Show inline alert banner with direct clickable link to the existing event on duplicate 422 response; demote sample shortcut cleanly when real file formats are tested.
  - `Activities/Show.tsx`: Keep **1 Header Primary CTA** + header `•••` (`Edit`, `Delete`, `Send Reminders`, `View in Timeline`); strip duplicate Ready callout Submit button; add missing `To Do` status filter pill; reduce task rows to **row click (title) + 1 Primary workflow/review CTA + row `•••` (`Edit`, `Delete`)**; restrict status `<select>` to execution states when `requires_review = true`; show duplicate-task inline alert (`View Existing Task` / `Cancel`) when backend returns 422 duplicate.
  - `Chat/Index.tsx` & `ChatDetailsPanel.tsx`: Deduplicate `Mute`, `Open event`, group edits (Chair-only), `Create task from message` (message `⋮` only), and composer upload button.
  - `MyTasks/Index.tsx`, `Admin/Dashboard.tsx`, `Timeline/Index.tsx`: Simplify double toolbars/KPI redundancies and fix `roleContext` / `Committee Chair` label consistency.
- [ ] **Step 3: Verify TypeScript & Vite production build cleanly**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\frontend && npx tsc --noEmit && npm run build"`
Expected: `exit 0` with zero TS errors.

---

### Task 7: Multi-Format S.O. Ground-Truth Benchmark, 18-Skill Matching Integration & CarSU Faculty Seeding

**Files:**
- Modify: `ITASK/backend/app/Services/SpecialOrder/SpecialOrderParserService.php` (remove/bypass hardcoded S.O. 755 shortcut during `parseFile` verification so real parsing executes cleanly across formats)
- Modify: `ITASK/backend/app/Services/AI/OllamaResumeScreeningService.php` (ingest `UserSkillRating`, `DeliverableSkillRequirement`, `TaskSkillRequirement` alongside competency domains & optional Ollama refinement + offline explanation)
- Modify: `ITASK/backend/app/Http/Controllers/CommitteeController.php` & `TaskController.php` (eager-load `skillRatings.skill` and pass skill requirements into `screeningService`)
- Modify: `ITASK/frontend/resources/js/Components/TaskAssigneeDeliberationPanel.tsx` (render matched 18-skill badges + score breakdown cleanly inside modal)
- Create Fixtures: `ITASK/backend/tests/Fixtures/so/` (`docx`, `png`, digital `pdf`, scanned image-only `pdf`, `txt` generated deterministically via PHP `ZipArchive` / GD or fixture generator script, paired with expected ground truth)
- Modify: `ITASK/backend/tests/Feature/TechnicalTestingAndBenchmarkTest.php`
- Create Test: `ITASK/backend/tests/Feature/SkillIntegratedRecommendationTest.php`
- Modify: `ITASK/backend/database/seeders/DatabaseSeeder.php`, `DevTestDataSeeder.php`

- [ ] **Step 1: Write failing tests for real `parseFile()` multi-format accuracy & 18-skill recommendation scoring**
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement multi-format S.O. fixtures (`docx`, `png`, digital `pdf`, scanned `pdf`, `txt`), ground-truth diff metrics (`Correct`, `Incorrect`, `Missed`, `Extra`), 18-skill recommendation integration, and rich CarSU faculty seeding**
  - Seed 5+ realistic faculty accounts (`position_title`, `department`, verified emails, complete 18-skill `UserSkillRating` profiles across all 4 categories, populated `MemberResume` CVs on local storage + questionnaires, multi-committee active event with `Chairperson`, Event `Co-Chair`, `Committee Chair`, `Committee Co-Chair`, `Member`s, task/deliverable skill requirements, and 1 shared + 1 private `TaskEvidence`).
- [ ] **Step 4: Run benchmark & skill tests + fresh DB seed**

Run: `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test tests/Feature/TechnicalTestingAndBenchmarkTest.php tests/Feature/SmartSpecialOrderImportTest.php tests/Feature/SkillIntegratedRecommendationTest.php && php artisan migrate:fresh --seed"`

---

### Task 8: Hard Code Freeze Verification & Browser Bug Bash (Before Sun 3:00 PM)

- [ ] **Step 1: Run complete backend & frontend verification gates**
  - `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\backend && php artisan test"`
  - `cmd /c "cd /d c:\Users\USER\Desktop\iTasks\ITASK\frontend && npx tsc --noEmit && npm run build"`
- [ ] **Step 2: Live browser verification across all 5 roles & screenshot capture**
  - Verify `Chairperson`, `Event Co-Chair`, `Committee Chair`, `Committee Co-Chair`, `Member`, and `System Administrator` in live app + capture clean screenshots of ClickUp 3-tier workspaces, Committee Chair status filter, File Sharing toggle/read-only view, Duplicate Event/Task alerts, Smart S.O. import, and Skill Deliberation modal for Partner manuscript handoff before **Sunday 3:00 PM**.
- [ ] **Step 3: Execute `genos-shutdown` (`genOS/brain/20_PROGRESS.yaml` update)**
