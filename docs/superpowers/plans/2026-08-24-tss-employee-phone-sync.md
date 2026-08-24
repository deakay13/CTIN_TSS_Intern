# TSS Employee Phone Synchronization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Synchronize the verified HRM employee phone into `TSS_Employees` and make `{{AssigneePhone}}` available in every current email rendering path.

**Architecture:** Keep each existing boundary in place. The ADM synchronization flow maps `LST_Employees.Phone` into the TSS employee model and SharePoint payload. Intake acknowledgement, automatic assignment email, and the FRM ticket preview each read the cached phone from `TSS_Employees` by normalized email; no feature imports another feature's repository.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, SharePoint REST through `ListRepository`, Jest.

**Spec:** User-approved 2026-08-23/24 email template review: `Phone` is the only additional employee column needed by the current 15-variable email template contract.

## Global Constraints

- Create the `Phone` single-line Text field in the live `TSS_Employees` list before a live synchronization; this plan changes application code only.
- Keep the existing `FullName` and `Email` mappings unchanged.
- Prefer `LST_Employees.Title` over `Account.Title` while reading HRM names.
- Do not stage, commit, push, or modify unrelated dirty worktree changes.
- Keep SharePoint reads bounded and use verified internal field names.

---

### Task 1: Carry Phone from HRM into TSS employee synchronization

**Files:**

- Modify: `src/features/supportOrganization/domain/models/HrmEmployee.ts`
- Modify: `src/features/supportOrganization/domain/models/TssEmployee.ts`
- Modify: `src/features/supportOrganization/repositories/SharePointHrmReadRepository.ts`
- Modify: `src/features/supportOrganization/repositories/SharePointTssEmployeeRepository.ts`
- Modify: `src/features/supportOrganization/services/SupportOrganizationService.ts`
- Test: `test/features/supportOrganization/repositories/SharePointHrmReadRepository.test.ts`
- Test: `test/features/supportOrganization/repositories/SharePointTssEmployeeRepository.test.ts`
- Test: `test/features/supportOrganization/services/SupportOrganizationService.test.ts`

- [ ] Add optional `phone` to both HRM snapshot and TSS employee models.
- [ ] Select and map verified HRM `Phone` in every snapshot path.
- [ ] Persist and map `TSS_Employees.Phone` during create/update/read.
- [ ] Treat HRM `Phone` as source-owned only when non-empty, preserving an existing TSS number when HRM is blank.
- [ ] Add regression tests for create/update/mapping and the blank-HRM preservation rule.

### Task 2: Resolve intake acknowledgement contact from TSS_Employees

**Files:**

- Modify: `src/webparts/tss/composition/intake/SharePointIntakeEmailContactResolver.ts`
- Modify: `src/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.ts`
- Test: `test/webparts/tss/composition/intake/SharePointIntakeEmailContactResolver.test.ts`
- Test: `test/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.test.ts`

- [ ] Query `TSS_Employees` on `ENV_TSS_TARGET_SITE_URL` by `Email`, selecting `Title`, `FullName`, and `Phone`.
- [ ] Return `FullName`, falling back to `Title` then the supplied acknowledgement name.
- [ ] Change the JSON diagnosis labels to identify `TSS_Employees` without logging a phone value.
- [ ] Verify the rendered acknowledgement receives the TSS name and phone.

### Task 3: Populate the existing phone variable in all other current email surfaces

**Files:**

- Modify: `src/features/tickets/adapters/sharepointAdapter/SharePointTicketNotificationGateway.ts`
- Modify: `src/features/supportRuntime/modules/SharePointFrmTicketSampleQueryAdapter.ts`
- Test: `test/features/tickets/adapters/SharePointTicketAssignmentIntegrationGateways.test.ts`
- Test: `test/features/supportRuntime/modules/SharePointFrmTicketSampleQueryAdapter.test.ts` (create if absent)

- [ ] Resolve the primary assignee phone from `TSS_Employees` before rendering the `Progress` assignment email; failed/missing lookup leaves the template value empty but does not block notification delivery.
- [ ] Load one bounded `Email`/`Phone` map for FRM ticket samples and assign `assigneePhone` without an N+1 request pattern.
- [ ] Verify `{{AssigneePhone}}` receives a value in both flows.

### Task 4: Verify the full change

- [ ] Run focused Jest suites with the local Jest binary and `--runInBand`.
- [ ] Run `gulp bundle --ship` to type-check the SPFx package.
- [ ] Report the manual SharePoint field prerequisite and the exact verification evidence.
