# Technical Team Scope Implementation Plan

> **For agentic workers:** Execute this approved plan inline through the user-requested Claude Code CLI. Codex owns verification and checkboxes. No onward delegation, sub-agents or Git mutations.

**Goal:** Save group routing rules with required Domain and optional Specialization/Technology without activating legacy Domain profiles.

**Architecture:** Keep one most-specific rule in existing columns; use DomainRouting to distinguish intentional new rules. A pure taxonomy policy validates/hydrates selection; the existing reference hook owns async reads, the existing form renders state, and RoutingService ranks eligible teams. A repository Choice guard and additive migration make rollout recoverable.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Node 18.17.1, existing Jest/webpack.

**Spec:** docs/superpowers/specs/2026-09-07-team-scope-technical-granularity-design.md

## Global Constraints

- src/core/** read-only; no dependency/toolchain/config/environment/packaging changes.
- Preserve the dirty worktree; no Git mutations, external writes or additional agents.
- Codex runs shell/tests/browser. Claude uses Read,Glob,Grep,Edit,Write only.
- Existing Domain remains legacy/inactive for routing. New DomainRouting is an intentional rule.
- No change to employee capability eligibility or TKT form/assignment rules.
- Form checks at 375px, 900px, 1440px with real production components.

## Task 1: Technical selection and ranking contract

Modify:
- src/features/supportOrganization/domain/models/TeamScope.ts
- src/features/supportOrganization/domain/models/TeamScopeReference.ts
- src/features/supportOrganization/constants/index.ts
- src/features/supportOrganization/services/TeamScopeReferenceService.ts
- src/features/supportOrganization/services/RoutingService.ts
- src/features/supportOrganization/domain/policies/TeamScopeMatcher.ts
- src/features/supportRuntime/modules/AdmTicketRoutingGateway.ts
- src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel.ts
- src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx

The two simulator files only receive the DomainRouting entries required by their
exhaustive maps (domainKey and the existing Domain placeholder). The new scope
must still create a valid simulation context; keep the current manual options.
Codex checked their upstream impact and retained both files before this expansion.

Create:
- src/features/supportOrganization/domain/policies/TeamScopeTaxonomyPolicy.ts
- test/features/supportOrganization/domain/routing/TeamScopeTaxonomyPolicy.test.ts

Tests:
- test/features/supportOrganization/domain/routing/TeamScopePrecedencePolicy.test.ts
- test/features/supportOrganization/domain/routing/TeamScopeMatcher.test.ts
- test/features/supportOrganization/services/RoutingService.test.ts
- test/features/supportOrganization/services/TeamScopeReferenceService.test.ts
- test/features/tickets/adapters/AdmTicketRoutingGateway.test.ts

Interfaces for the new pure policy (exported):
```ts
export interface ITeamScopeTaxonomySelection {
  domainKey: string;
  specializationKey: string;
  technologyKey: string;
}
// Class static methods; throw user-readable validation errors on invalid active lineage.
TeamScopeTaxonomyPolicy.isTechnical(scopeType: ScopeType): boolean;
TeamScopeTaxonomyPolicy.resolveSelection(
  selection: ITeamScopeTaxonomySelection, taxonomy: ITeamScopeTaxonomySnapshot
): { scopeType: ScopeType; scopeValueKey: string };
TeamScopeTaxonomyPolicy.hydrateSelection(
  scope: Pick<ITeamScope, 'scopeType' | 'scopeValueKey'>,
  taxonomy: ITeamScopeTaxonomySnapshot
): ITeamScopeTaxonomySelection;
```

- [x] Add pure-policy cases with a two-domain taxonomy, including keys whose casing differs. Core assertions:
```ts
expect(TeamScopeTaxonomyPolicy.resolveSelection(
  { domainKey: 'infra', specializationKey: '', technologyKey: '' }, taxonomy
)).toEqual({ scopeType: 'DomainRouting', scopeValueKey: 'INFRA' });
expect(() => TeamScopeTaxonomyPolicy.resolveSelection(
  { domainKey: 'INFRA', specializationKey: 'SEC', technologyKey: '' }, taxonomy
)).toThrow();
expect(TeamScopeTaxonomyPolicy.hydrateSelection(
  { scopeType: 'Technology', scopeValueKey: 'CISCO' }, taxonomy
)).toEqual({ domainKey: 'INFRA', specializationKey: 'NET', technologyKey: 'CISCO' });
```
- [x] Implement the policy and add DomainRouting to exhaustive maps. Keep taxonomy repository type Domain; map DomainRouting to Domain in the reference service.
```ts
const taxonomyType = scopeType === 'DomainRouting' ? 'Domain' : scopeType;
// Priority: Project10 Customer20 Technology30 Specialization40 DomainRouting45 Region50 SLA60 Severity60 Default999.
// Precedence: Project0 Customer1 Technology2 Specialization3 DomainRouting4 Region5 SLA6 Severity6 Default7.
// Retain a Domain map entry for legacy model compatibility; it cannot match/rank.
```
- [x] Canonicalize active lineage in service, permit new DomainRouting, keep rejecting legacy Domain writes. Pass normalized priority into update conflict validation.
- [x] Allow cross-team technical duplicates only when their priorities differ; retain same-team duplicate protection. Keep nontechnical conflict rules.
- [x] Match new DomainRouting case-insensitively to context.domainKey; ignore old Domain in ranking. Keep capability filter before ranking, and exclude both Domain types from gateway legacy options.
- [x] Codex runs targeted policy/service/adapter tests. Existing baseline discrepancies in tests are recorded separately; only update expectations for established behavior when necessary, never alter unrelated source to satisfy stale tests.

## Task 2: Cascading form with safe asynchronous state

Modify:
- src/features/supportOrganization/ui/components/TeamScopeFormDialog.tsx
- src/features/supportOrganization/ui/hooks/useTeamScopeReferenceData.ts
- test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts

Optional focused new render component (only if needed to keep form readable):
- src/features/supportOrganization/ui/components/TeamScopeTaxonomyFields.tsx

Reference hook interface extends its existing result with:
```ts
taxonomy?: ITeamScopeTaxonomySnapshot;
```
For a technical selection load taxonomy once instead of fetching three independent sets.
Do not return stale options/taxonomy as ready for a new scope/service/reload request.
Use an effect generation/cancellation guard; loading/error disables dependent controls and save.

- [x] Replace the two technical type options with one labeled "Theo Lĩnh vực / Chuyên môn / Công nghệ", key DomainRouting. Existing Technology/Specialization edit entries map to this form mode.
- [x] Render Domain required, Specialization optional and Technology optional using existing Fluent controls. Optional empty choice text is "Không giới hạn".
- [x] Hydrate edit state only for the current record after taxonomy becomes ready. Reject stale/unresolvable entries visibly rather than producing a broad rule.
- [x] Derive saved scope through the pure policy and one onSave call:
```ts
const resolved = TeamScopeTaxonomyPolicy.resolveSelection(selection, taxonomy);
await onSave({ id: initialScope?.id, teamId, teamCode, ...resolved,
  priority: parsedPriority, isActive });
```
- [x] Clear child values on parent changes and update suggested priority for untouched NEW forms only:
```ts
// Domain change -> { domainKey: selected, specializationKey: '', technologyKey: '' }
// Specialization change -> preserve domain, set specializationKey, technologyKey: ''
// Suggest 30 if technology, 40 if specialization, otherwise 45; preserve edited priority.
```
- [x] Prevent stale fetch/save completions affecting a different/reopened record. Disable edits/dismiss/submit while saving using supported existing modal props; inline save error retains inputs. Show loading/error retry/empty and local+summary validation.
- [x] Extend meaningful form tests for create/edit/clearing/priorities/loading/error/retry/stale requests, failure retention and duplicate pending submit.
- [x] Codex verifies the production form in a local fixture at 375, 900, 1440px with screenshots, no overflow, keyboard selection, pending/error and save payloads. Include mobile landscape and reduced motion.

## Task 3: SharePoint rollout without item migration

Modify:
- src/features/supportOrganization/repositories/SharePointTeamScopeRepository.ts

Create:
- test/features/supportOrganization/repositories/TeamScopeSchemaCompatibility.test.ts
- .docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-team-scope-domain-routing-choice.js
- .docs/knowledge/sharepoint/ADM/taxonomy/team-scope-technical-granularity-rollout.md
- test/docs/sharepoint/adm/AdmTeamScopeDomainRoutingChoiceMigration.test.ts

Interfaces:
```js
await migrateAdmTeamScopeTechnicalBothSites({ apply: false, download: true });
await migrateAdmTeamScopeTechnicalBothSites({
  apply: true,
  confirm: 'APPLY_20260907_ADM_TEAM_SCOPE_TECHNICAL_BOTH_SITES',
  download: true
});
downloadAdmTeamScopeTechnicalReport();
```

- [x] Add targeted repository tests for missing/non-Choice metadata, no item writes, metadata changed then save retry, and correct DomainRouting/Specialization payload.
- [x] Before writing either new technical Choice value, read verified ScopeType metadata using getItemsByUrl, child/expand lookup rules only where relevant, small top and pagination. Missing/unavailable metadata produces an actionable Vietnamese error. Successful reads are not cached forever; no poison cache on error.
- [x] Implement browser JS with both fixed site URLs, dry-run default, preflight both sites, append missing Choices only, exact confirm, then reread verification and JSON download. Preserve all other metadata and every item. Expose testable exports alongside browser functions.
- [x] Test dry-run no writes, conflict prevents all writes, apply only missing values, preserves legacy choices/items, second run no-op, failed verification not complete, downloadable result.
- [x] Document deployment order: review dry-run; user applies Choice migration; refresh app and create/edit three levels; old Domain records untouched. Clearly state script was not applied by Codex.

## Final verification and handoff

- [x] Compare every changed path/content against the saved baseline; no out-of-scope changes.
- [x] Run the scoped Jest suites, including member-routing/ViewModel/list integration regressions.
- [x] Run `node node_modules/typescript/bin/tsc --noEmit --pretty false` with verified Node18.
- [x] Finish real browser checkpoints after tests/typecheck; report mocked SharePoint boundaries.
- [x] Codex marks only verified tasks complete and hands off changed files, script location, test result and deployment prerequisite. Leave worktree for user review; no commit.

## Verification checkpoint — 2026-09-07

The user changed Claude Code to Sonnet **low**. The same session
`8dd991ee-9a5e-465e-9489-3d753105b193` resumed with `--model sonnet --effort low`
(observed model `claude-sonnet-5`). It stopped at 01:07 because the five-hour
allowance reached 100%; reset is 05:20 Asia/Saigon on 07 September. No further
Claude call, account switch, overage, migration apply, or Git mutation was made.
Count the focused form corrections in that continuation as correction round 1.

Codex verified source typecheck and 231 scoped/regression cases. The initial run
had one test-fixture failure because the global Jest document stub was present
in a non-browser download test. Codex corrected that fixture locally and reran
the migration suite: 14/14 pass. No production behavior was changed by Codex.

Actual production form checks at 375, 900, 1440px and 667x375 landscape confirmed
Domain-only/Spec/Tech create and edit payloads, child clearing, custom priority,
save error retention, pending lock, retry, keyboard selection, and horizontal
layout. External taxonomy and save boundaries were mocked. Acceptance remains
incomplete because these concrete findings remain:

1. `TeamScopeTaxonomyFields.tsx`: the custom Domain label drops Fluent's generated
   label id. The required input has `aria-labelledby` pointing to a missing node
   and has no accessible name. Restore the actual label association.
2. `TeamScopeFormDialog.tsx`: after an empty taxonomy request finishes, Save remains
   enabled until the first submit. The handler blocks the write, but the button
   must reflect the empty state immediately. Keep field-local validation visible.
3. `migrate-adm-team-scope-domain-routing-choice.js`: after site A updates and site B
   fails, the run throws before replacing `lastReport`; downloading returns the
   preceding dry-run report with `applied:false`. Preserve a per-run report with
   partial progress, errors, completion/verification state, and allow downloading
   that report after any failure. A conflict dry-run must also remain reviewable.

Evidence and original baseline are retained under
`C:/Users/ASUS/AppData/Local/Temp/ctin-team-scope-technical-20260907-001534/`:
`verify/browser-report.json`, screenshots, `migration-failure-check.json`,
`post-low-jest.log`, `execution.json`, `recovery/baseline`, and `final-audit/`.
All 25 implementation paths were within the expanded scope; unrelated changes
from other tasks were preserved. The user has been asked whether Codex may finish
these corrections directly or must keep Claude Sonnet low and pause. No answer
has been received at this checkpoint; do not infer authorization from elapsed time.

## Completion after user-authorized Codex correction

The user explicitly approved direct Codex completion. Correction round 2 fixed
all three recorded findings in the existing scope: default Fluent label
association and field error, immediately disabled empty-taxonomy submit, and a
current-run migration report retained across preflight/write/verification errors.
The script also verifies preservation of pre-existing Choices, reports uncertain
write outcomes, and keeps download errors separate from migration errors.

Final verification by Codex:
- 15 Jest suites, **237 tests passed** (`final-jest.log`).
- Source `tsc --noEmit --pretty false` passed on project Node 18.17.1.
- Actual production form at 375, 900, 1440px and 667x375 landscape: no browser
  errors or outstanding findings; keyboard selection, optional hierarchy, edit,
  retry, pending/error states and empty submit confirmed (`verify/browser-report.json`).
- An actual browser downloaded the current partial-failure JSON, with mocked
  SharePoint clients (`verify/download-report-check.json`). No live requests were
  made to SharePoint by these checks.
- A regression confirms that even a DomainRouting rule at Priority 1 cannot
  qualify a member who lacks the ticket's Specialization.
- All 25 implementation paths were checked against retained baselines. Other
  tasks' work was preserved. The task-owned fixture server was stopped.

The rollout guide now documents report states and partial failures. Implementation
and local verification are complete; live Choice migration remains an explicit
deployment prerequisite for the user. No migration apply, commit or deployment
was performed.

