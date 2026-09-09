# Ticket Assignment Entry Modes Implementation Plan

> Execute inline in this session. The execution sub-skills are not installed; use the existing local tools and targeted tests. Do not commit or push without a new explicit request.

**Goal:** Implement all three approved changes: Domain selection, optional capability filtering for OutOfScope tickets, and employee-first assignment on the same screen.

**Architecture:** ADM projects active team members and their effective specialization IDs from the existing capability snapshot. The runtime gateway maps those IDs to TKT-owned DTOs. A selection ViewModel owns form state, candidate filtering and stale-response handling; React renders its contract. Command eligibility rechecks the same candidate contract, independently of routing ranking.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Jest.

**Spec:** User-approved design in this conversation, including “làm hết nhé”.

## Constraints

- Preserve all existing import/sidebar/config changes. No src/core, schema, dependencies, deployment, Git mutations or live data writes.
- Keep Vietnamese labels, existing shared fields/buttons, loading/error/retry/empty states and mobile <=768, tablet 769–1024, desktop >=1025 checkpoints.
- Domain is optional and inferred on direct specialization selection. Changing Domain clears an incompatible specialization; changing eligibility criteria revalidates assignment with visible feedback.
- OutOfScope retains its scope/SLA and permits manual assignment without Domain/Specialization. Optional filters do not convert scope. In-scope still requires valid Region + Specialization.
- Employee-first searches active support-group members, not arbitrary HRM users. A multi-team employee requires an explicit team choice. Specialization choices reflect that employee's own effective capabilities in the actual ticket region/project.
- No team-region gate, no cross-person/cross-capability combination. Collaborators remain active group members, not necessarily specialists.

## Task 1 — Candidate read boundary and authoritative validation

Files: `supportOrganization/domain/policies/TeamMemberRoutingPolicy.ts`, `services/RoutingService.ts`, `services/TeamRoutingCapabilityGateway.ts`, `supportRuntime/modules/AdmTicketRoutingGateway.ts`, TKT dependency contracts/adapter, and both assignment eligibility gateways.

- [x] Red test: `expect(TeamMemberRoutingPolicy.listAssignmentCandidates(team, members, employees, snapshot, {region: 'Miền Nam'})[0].specializationIds).toEqual([11])`; verify inactive/expired/wrong-project records and cross-region legacy teams.
- [x] Project each active membership as `{teamId, employeeId, employeeName, email, specializationIds}`; reuse the same capability validity predicate as routing. Refresh the capability snapshot for candidate reads.
- [x] Map through `getAssignmentCandidates(context): Promise<readonly ITicketAssignmentCandidate[]>`, containing TKT specialization options. A shared TKT policy filters exact specialization/domain pairs.
- [x] When capability criteria are supplied, command validation uses this boundary and rejects no match/error. Manual assignment with no capability criteria retains membership validation. Preserve legacy adapters' full-context fallback.
- [x] Run routing-policy, adapter and command-eligibility suites.

## Task 2 — Selection ViewModels and both input orders

Files: `tickets/viewmodels/useTicketAssignmentSelectionVM.ts`, `useTicketAssignmentCandidatesVM.ts`, `useTicketAssignmentVM.ts`, `services/policies/TicketAssignmentCandidatePolicy.ts`, existing assignment component.

- [x] Extract existing orchestration out of `TicketAssignmentStep` into a ViewModel, preserving the component props.
- [x] Candidate hook keys responses by ticket/region/project, ignores disposed requests and provides retry; no fetch per search keystroke.
- [x] Add Domain dropdown with empty “Tất cả lĩnh vực”, cascade specialization options, infer Domain on direct specialization selection. OutOfScope keeps optional inputs visible.
- [x] Add employee-first mode on the same form. Search deduplicated employee options, intersect teams with memberships, preserve the employee across team choice, and restrict specializations without choosing one arbitrarily.
- [x] Revalidate selected values when criteria change; block stale/loading candidate submissions and show a reason. Keep command validation authoritative and confirm before assignment.
- [x] Test both input orders, multiple groups/skills, reset, stale async responses, optional filters and manual fallback.

## Task 3 — Verification and handoff

- [x] Run local Jest with `--runTestsByPath --runInBand`, including domain, adapters, VM, component and command regression suites (actual final command used explicit paths with --runInBand --silent --forceExit).
- [x] Verify UI checkpoints at 375/900/1440 and shared form grid behavior. Do not claim live SharePoint browser verification unless actually performed.
- [x] Run `.\node_modules\.bin\tsc --noEmit --pretty false` and `git diff --check`.
- [x] Report exact tests/files/remaining limitations; keep changes uncommitted.

## Completion — 2026-09-05

- All three approved changes are implemented. No changes to SharePoint columns, scope/SLA, dependencies, src/core or environment configuration.
- Final regression run: **11 suites, 168 tests passed**. Includes routing policy/service, candidate gateway, runtime mapping, both eligibility adapters, command service, both assignment ViewModels, assignment step and action panel.
- TypeScript: `node node_modules/typescript/bin/tsc --noEmit` passed. `git diff --check` passed (existing LF/CRLF conversion warnings only).
- Responsive checks cover 375, 768, 900, 1024 and 1440px using component structure and existing CSS rules. These are not browser-rendered layout measurements; live SharePoint validation remains to be done.
- Jest used `--forceExit` for the existing React/Jest open-handle behavior; no runner configuration was changed.
- No separate bundle build was run because the user's existing `gulp serve --env staging` process was active. It was not stopped or modified.
- GitNexus was refreshed once and used for query/context/upstream impact checks. No commit, push, deployment or live data writes.
- Existing unrelated import/sidebar/config changes remain untouched.
- Existing `useTicketAssignmentVM.ts` and assignment SCSS were reused without source edits. Selection orchestration is now in `useTicketAssignmentSelectionVM.ts`; candidate I/O and the pure matching policy are separated.

## Task 4 — Region and selection consistency (approved 2026-09-06)

The user approved the follow-up design and requested Antigravity implementation. Codex owns verification and these progress checkboxes. This extends the existing assignment flow; it does not authorize schema changes or legacy capability migration.

**Accepted behavior:** Keep `Khu vực Ticket` left of `Người phối hợp` on the same row at tablet/desktop, stacked on mobile. Region is read-only and derives from Project Region, falling back to Customer Region. Retain `Theo chuyên môn`, `Nhóm phụ trách`, and `Nhân viên phụ trách`. Nationwide capability covers a specific region; a nationwide ticket requires nationwide capability. A legacy stored `All` means nationwide in the routing contract; a search wildcard remains distinct and must not change list-filter behavior globally. Revalidate selections after criteria changes, preserving valid team/assignee/collaborators and preventing submission until current data is ready.

**Write scope:** `TeamMemberRoutingPolicy.ts`, `RoutingService.ts`, assignment Selection/Candidates/base ViewModels, `TicketAssignmentStep.tsx`, `TicketRoutingContextPolicy.ts` only if needed, and their existing focused tests. The existing `TicketActionPanel.module.scss` mobile grid rule also receives a one-line correction for overflow reproduced during browser verification. No edits to `src/core`, global region-filter semantics, SharePoint schemas or data, capabilities management/migration, dependencies, generated configuration, packaging, unrelated source, or unrelated documents.

- [x] Add regression coverage using an active North-only employee and nationwide employee: candidate specialization IDs and recommendation eligibility agree for `All` and `Toàn quốc`; North accepts both; South excludes North-only. Preserve optional no-criteria OutOfScope assignment.
- [x] Normalize routing regions at the existing ADM policy boundary using the existing canonical helper, without redefining the general-purpose list wildcard.
- [x] Render the existing region value through a labeled read-only shared field in its current grid cell. Remove the user-editable region path. Show missing/loading source context honestly; do not default an unknown region to North or Nationwide. Candidate/recommendation/submission must use the current source region, including immediately after a prop change.
- [x] Replace unconditional resets on domain/specialization changes with revalidation. Preserve valid selections and manual overrides while asynchronous results refresh. Invalid selections require correction with visible feedback and cannot be submitted; collaborators need active membership, not the assignee's specialization.
- [x] Run relevant policy, service, gateway, Selection/base ViewModel, containing component and panel tests without `--forceExit`, skipped assertions, or unstable async mocks. Include source-region changes, loading/error/retry/no-match, ticket changes, explicit multi-team employee choice, and valid/invalid selection retention in both modes.
- [x] Codex runs TypeScript with `--noEmit`, inspects the task diff against the preserved pre-run contents, and measures actual production-component layout at 375, 900 and 1440px. Record mocked external boundaries and any unverified live integration.

Execution: Antigravity `gemini-3.1-pro-high`, one coherent implementation task; Codex reviews and runs terminal/browser verification. No Git mutations, deployment, live data writes, or new model/account fallback are authorized.

### Task 4 completion — 2026-09-06

- Antigravity implemented the behavior using `gemini-3.1-pro-high` in `accept-edits` mode. Codex reviewed the diff, repaired local test/type issues, and corrected the mobile grid after reproducing horizontal overflow. Antigravity terminal attempts were denied; all reported verification was run separately by Codex.
- Focused regression verification: **10 suites, 133 tests passed**, without `--forceExit`. Suites cover member routing policy, MDM region behavior, routing service, capability gateway, runtime routing adapter, command capability validation, both assignment ViewModels, assignment component and action panel. TypeScript `--noEmit --pretty false` passed using the project's Node 18 runtime.
- An isolated fixture compiled the actual assignment component, hooks, shared controls and SCSS. Browser measurements passed for both selection modes at **375, 900 and 1440px**: mobile stacks the fields with no horizontal overflow; tablet/desktop place Region left and Collaborators right on the same row. The mobile rule uses `minmax(0, 1fr)` to prevent a long employee option from expanding the grid.
- Browser interaction checks preserved team, employee, specialization and collaborator after criteria/source-region changes, required an explicit team choice in employee mode, displayed legacy `All` as `Toàn quốc`, blocked confirmation while the source context was pending, submitted the current source region, displayed it after reopening, and blocked an unknown region. No browser errors were recorded.
- External ADM taxonomy/candidate/recommendation reads, ticket member reads and assignment submission were mocked in this browser fixture. Live SharePoint integration and a full SPFx production package build were not performed. The user's running development server was preserved. Legacy capability migration remains outside this task.
- Task 4 changes five source files: `TeamMemberRoutingPolicy.ts`, `useTicketAssignmentSelectionVM.ts`, `useTicketAssignmentVM.ts`, `TicketAssignmentStep.tsx`, and `TicketActionPanel.module.scss`; four matching policy/ViewModel/component test files; and this plan. The active build also regenerated CSS class hashes in `TicketActionPanel.module.scss.ts`. Pre-run file hashes and scoped diffs were checked; scoped whitespace checks passed. Final inspection found concurrent edits to `SupportTeamViewModel.ts` and its test after Antigravity had exited; these were left untouched and are not part of this task's implementation or verification. No Git changes were staged or committed.

## Task 5 — Domain required and optional specialization/technology (approved 2026-09-06)

The user approved the UI proposal and explicitly requested Antigravity execution. This supersedes Task 4's entry-mode label and optional Domain form exception; completed Task 4 evidence remains historical.

**Design:** At assignment confirmation, Domain is required in both input modes, including OutOfScope. Specialization and Technology are optional. Domain-only matches any one active specialization within that domain, with the same region/project/time/member checks. A selected specialization narrows eligibility. Technology belongs to that specialization, contributes only to existing team-scope recommendation ranking, and does not prove employee technology expertise. No capability/schema migration.

**UI:** Two visible, keyboard-accessible choices “Theo lĩnh vực” / “Theo nhân viên”; reuse Fluent UI v8 or an existing shared control, never edit core. For domain mode: full-width “Lĩnh vực *”; next row “Chuyên môn (tùy chọn)” / “Công nghệ (tùy chọn)”; next “Nhóm phụ trách *” / “Nhân viên phụ trách *”; last read-only Region / Collaborators. Technology is disabled until a specialization is selected with a visible reason. Mobile stacks <=768px; tablet 769–1024 and desktop >=1025 retain two columns. Employee mode searches a person first and requires explicit team selection for multiple memberships, then requires a compatible Domain before submit. Preserve valid selections during refresh; changing a parent clears incompatible children only.

**Feedback:** Rename user-facing ADM recommendation heading to “Gợi ý phân bổ”. Before criteria are supplied, show neutral “Chọn lĩnh vực để tìm nhân sự phù hợp.” Missing optional criteria never causes a warning. Distinguish prerequisites, pending source/taxonomy/candidates, errors with retry, no matches, and completed suggestion. Show one useful submit-blocking explanation and local field validation; keep confirmation and disabled/loading submit. Do not label awaiting selection as no matches or transient pending as manual dispatch.

**Data contract:** Extend existing TKT taxonomy DTO with optional technology options (absent means unavailable for legacy providers); each option has value/label/id and parent specialization/domain keys. Thread optional technologyKey/routingTechnologyKey through routing context, form values, composition, command and eligibility. Reject unknown/incompatible selected technology before recommending or validating assignment. Reuse the existing ADM taxonomy and Technology scope ranking. Assignment criteria remain transient, matching the existing routingDomainKey/routingSpecializationKey contract; do not write unprovisioned TechnologyKey or new Ticket fields. Existing assignment activity may record criteria in its current next-state JSON without changing recovery keys. Explicit empty optional selection must not revive a stored specialization via truthy fallback. Legacy command callers that omit all routing criteria remain supported; supplied criteria are checked authoritatively at command time. Region source, RBAC, version checks, participant reconciliation and SLA remain intact.

**Implementation scope:** Exact existing files are recorded in the task's temporary scope.json. Production scope is ADM TeamRoutingProfilePolicy/TeamMemberRoutingPolicy/RoutingService; runtime AdmTicketRoutingGateway; TKT contracts, Selection/base VM, TicketRoutingContextPolicy/TicketAssignmentCandidatePolicy, AssignmentCoordinator, both eligibility adapters and their shared validator, assignment component/SCSS; tktModule command mapping. Focused existing tests may be updated for these flows. No unrelated source, dependencies, generated configuration, schema, live writes, Git mutations or core changes. Existing SCSS mapping may regenerate via the active build; it is not a manual-edit target.

- [x] Implement and test domain-only eligibility and optional technology parent validation through ADM recommendation and TKT command boundaries.
- [x] Implement and test both form modes, cascade/reset behavior, valid-selection retention, required Domain and truthful asynchronous feedback.
- [x] Apply the approved layout, visible mode selector, labels and confirmation summary.
- [x] Codex reviews the scoped diff, runs focused Jest and TypeScript, then exercises actual production UI at 375/900/1440, including domain-only submit, optional-filter clearing, technology selection, pending/error/no-match and employee-first.
- [x] Record verified results, generated outputs and remaining integration limits here; leave changes in the worktree.

Execution: one coherent Antigravity task, initially claude-opus-4-6-thinking, accept-edits; Codex owns terminal verification and checklist completion. At most two substantive correction rounds. Opus stopped at 15:29 on 2026-09-06 with an explicit individual quota error after four scoped source edits. The refreshed Claude/GPT 5-hour bucket was exhausted (reset 20:17 Asia/Saigon). Partial TypeScript and 25 existing policy tests passed, but Task 5 remained incomplete. The user explicitly selected continuation with Antigravity gemini-3.1-pro-high; the same conversation/baseline are retained. The continuation carries correction round 1 for the missing-specialization technology-validation finding, alongside the unfinished implementation.

Recovery note: Gemini's first continuation duplicated a contract block; Codex repaired the syntax from the preserved pre-task baseline while retaining the intended DTO additions (13 insertions, no deletions), and TypeScript passed. A permission-only continuation then removed a gateway method block; Codex restored that exact missing baseline block and TypeScript passed again. Both attempted `git checkout` commands were denied and were never executed. Fresh Gemini quota remained available. Correction round 2 now explicitly requires reliable native file edits and completion of the remaining scope; no further correction round is authorized by this workflow. Task 5 checkboxes remain open until implementation and verification finish.

Verified handoff (2026-09-06): After the user explicitly requested “bạn tự làm tiếp”, Codex took over implementation directly; no Antigravity writer remained active. The earlier Antigravity correction count remains 2 and its interruption history is retained above. Codex fixed required Domain in both scopes, optional child validation/clearing, explicit empty command propagation, authoritative Technology taxonomy checks, fail-closed legacy recommendation validation, prerequisite/loading/error/no-match feedback, and visible UI guidance. One necessary source file was added to the implementation scope: `src/features/tickets/viewmodels/useTicketScopeRecommendationVM.ts` (Technology in the request identity and clearing stale error on a new request); GitNexus context/upstream impact checked its assignment and triage callers. No Ticket schema or live data changes.

Verification: TypeScript `--noEmit` passed. All 13 focused suites passed (255 tests); final presentation/local-validation edits passed the 3 affected suites again (44 tests). An additional domain-only ADM member eligibility regression passed with its existing policy suite, bringing the unique focused cases to 256. Isolated Webpack compilation of the production component/hooks/shared controls and SCSS passed. Real Chromium checks at 375/900/1440 passed in both modes: no horizontal overflow, full-width Domain, paired optional filters and Region/Collaborators on tablet/desktop, stacked mobile; domain-only confirmation, Technology request/submission, clearing optional criteria, explicit employee/team choice, region-refresh retention, pending confirmation blocking, error/retry, no-match blocking and OutOfScope Domain requirement. Final guidance/local validation and six layout checkpoints were rechecked after UI polish. Screenshots were visually inspected. External ADM reads, team-member reads and submission were mocked in the fixture; no live SharePoint or production write was tested, and no ship package was generated. Existing user dev server was preserved.

Task 5 source changes: ADM `TeamRoutingProfilePolicy`, `TeamMemberRoutingPolicy`, `RoutingService`; runtime `AdmTicketRoutingGateway`; TKT assignment contracts, both eligibility adapters and `validateAssignmentCapability`, `TicketAssignmentCoordinator`, `TicketRoutingContextPolicy`, selection/base/recommendation ViewModels, `TicketAssignmentStep`; both assignment mappings in `tktModule`. Matching policy, gateway, command, component and selection tests were updated. Existing responsive SCSS from Task 4 was reused without a Task 5 style or generated-map change. The ViewModel remains the existing orchestration boundary; a broader split was considered and deferred to avoid an unrelated refactor. Scoped diff/whitespace and baseline preservation checked; changes remain unstaged/uncommitted. Detailed logs and mocked browser evidence are in the task temporary directory `C:/Users/ASUS/AppData/Local/Temp/ctin-tss-domain-assignment-1788682439351`.
### Changed source files

- `src/features/supportOrganization/domain/policies/TeamMemberRoutingPolicy.ts`
- `src/features/supportOrganization/services/RoutingService.ts`
- `src/features/supportOrganization/services/TeamRoutingCapabilityGateway.ts`
- `src/features/supportRuntime/modules/AdmTicketRoutingGateway.ts`
- `src/features/tickets/contracts/ITicketDependencyGateways.ts`
- `src/features/tickets/adapters/TicketRoutingAdapter.ts`
- `src/features/tickets/adapters/TicketAssignmentEligibilityGateway.ts`
- `src/features/tickets/adapters/sharepointAdapter/SharePointTicketAssignmentEligibilityGateway.ts`
- `src/features/tickets/adapters/validateAssignmentCapability.ts` (new)
- `src/features/tickets/services/policies/TicketAssignmentCandidatePolicy.ts` (new)
- `src/features/tickets/viewmodels/useTicketAssignmentCandidatesVM.ts` (new)
- `src/features/tickets/viewmodels/useTicketAssignmentSelectionVM.ts` (new)
- `src/features/tickets/components/TicketActionPanel/TicketAssignmentStep.tsx`

### Added/updated tests

- `test/features/supportOrganization/domain/routing/TeamMemberRoutingPolicy.test.ts`
- `test/features/supportOrganization/services/TeamRoutingCapabilityGateway.test.ts` (new)
- `test/features/tickets/adapters/AdmTicketRoutingGateway.test.ts`
- `test/features/tickets/adapters/validateAssignmentCapability.test.ts` (new)
- `test/features/tickets/viewmodels/useTicketAssignmentSelectionVM.test.tsx` (new)
- `test/features/tickets/components/TicketAssignmentStep.test.tsx`
