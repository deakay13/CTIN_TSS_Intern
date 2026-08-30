# INT Email Intake & Classification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng ingest/classification/review an toàn cho email tại `flow.erp@ctin.vn`, phân biệt new case với reliable Ticket reply, carry-forward CC và chống thất lạc bằng reconciliation.

**Architecture:** Power Automate solution-aware flows xử lý background mailbox và sở hữu classification child flow; SharePoint là durable ledger/queue; SPFx cung cấp review UI, CC-aware reply và gọi integration qua OAuth/protected boundary. INT chỉ giao tiếp TKT bằng neutral port và không sửa Ticket/RMA/SLA trực tiếp.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST, Jest 29, Power Automate, Office 365 Outlook connector, optional Microsoft Graph v1.0.

**Spec:** `docs/superpowers/specs/2026-08-30-int-email-intake-classification-design.md`

## Global Constraints

- SRS remains authoritative; TO-BE field/Choice/policy needs approved change control before official acceptance.
- `src/core` is read-only. Do not modify `PowerAutomateEmailService` or shared UI.
- Do not store a signed/SAS Flow URL, token or client secret in `.env`, `.env.staging`, generated `EnvConfig.ts` or browser logs.
- Do not edit `src/config/EnvConfig.ts`; update both env files and regenerate through the existing Gulp pipeline.
- Main and reconciliation flows use the same unique `IntakeIdempotencyKey` and ingest child flow.
- Persist Intake before mailbox move; create failure leaves email in Inbox.
- Do not auto-create Ticket, auto-delete email or auto-mutate Ticket/RMA/SLA.
- Do not use subject/ConversationId alone to link a Ticket.
- SharePoint lookup/person reads use child `$select` and `$expand`; Person writes use `ensureUser(email)` then `FieldNameId`.
- No OData `ne`, no `$top >= 5000`; use indexed filters and `nextLink` paging.
- UI must have loading/error+retry/empty states, visible labels, validation summary, disabled/loading submit and mobile/tablet/desktop checkpoints.

---

## File Map

### Contracts and policies

- Create `src/features/intakeRequest/email/contracts/IntakeEmailContracts.ts` — envelope, classification, review, recipient and result types.
- Create `src/features/intakeRequest/email/contracts/IntakeEmailPorts.ts` — query/command, classification gateway, Ticket-thread port, attachment and transport interfaces.
- Create `src/features/intakeRequest/email/policies/IntakeEmailRecipientPolicy.ts` — address normalize/dedupe/CC carry-forward.
- Create `src/features/intakeRequest/email/policies/IntakeEmailReviewPolicy.ts` — disposition validation without I/O.
- Modify `src/features/intakeRequest/models/IIntakeRequest.ts` — add `NeedsReview`/`Routed` status and optional email projection.
- Modify `src/features/intakeRequest/contracts/IIntakeEmailReply.ts` — stable operation key, To/CC/sender payload.

### SharePoint and integration adapters

- Create `src/features/intakeRequest/email/repositories/IntakeEmailQueryBuilder.ts`.
- Create `src/features/intakeRequest/email/repositories/IntakeEmailMapper.ts`.
- Create `src/features/intakeRequest/email/repositories/SharePointIntakeEmailRepository.ts`.
- Create `src/features/intakeRequest/email/repositories/SharePointIntakeEmailAttachmentRepository.ts`.
- Create `src/webparts/tss/composition/intake/PowerAutomateIntakeClassificationGateway.ts`.
- Create `src/webparts/tss/composition/intake/AuthenticatedIntakeEmailTransport.ts`.
- Create `src/webparts/tss/composition/intake/UnavailableIntakeThreadResolver.ts`.
- Modify `src/webparts/tss/composition/intake/createIntakeEmailReplyRuntime.ts`.
- Create `src/webparts/tss/composition/intake/createIntakeEmailReviewRuntime.ts`.

### Services, ViewModels and UI

- Create `src/features/intakeRequest/email/services/IntakeEmailReviewService.ts`.
- Modify `src/features/intakeRequest/services/IntakeEmailReplyService.ts`.
- Create `src/features/intakeRequest/email/viewmodels/useIntakeEmailReviewVM.ts`.
- Create `src/features/intakeRequest/email/components/IntakeEmailReviewPanel.tsx` plus SCSS/generated TS.
- Modify `src/features/intakeRequest/components/IntakeFilter/IntakeFilter.tsx`.
- Modify `src/features/intakeRequest/components/IntakeList/IntakeTable.tsx`.
- Modify `src/features/intakeRequest/components/IntakeEmailReplyModal/IntakeEmailReplyModal.tsx` plus styles.
- Modify `src/features/intakeRequest/pages/intakePage/IntakePage.tsx`.
- Modify `src/features/intakeRequest/index.ts`.

### Configuration, migration and operations

- Modify `.env` and `.env.staging` with matching non-secret keys.
- Create `.docs/knowledge/sharepoint/INT/email/migrate-int-email-intake-classification.js`.
- Create `.docs/knowledge/sharepoint/INT/email/audit-int-email-intake-classification.js`.
- Create `.docs/knowledge/sharepoint/INT/email/README.md`.
- Create `docs/integrations/int-email-envelope.schema.json`.
- Create `docs/integrations/int-email-classification-result.schema.json`.
- Create `docs/runbooks/int-email-intake-operations.md`.
- Create `.docs/knowledge/sharepoint/INT/email/int-email-main-flow.md`.
- Create `.docs/knowledge/sharepoint/INT/email/int-email-reconciliation-flow.md`.

### Tests

- Create `test/features/intakeRequest/email/IntakeEmailContracts.test.ts`.
- Create `test/features/intakeRequest/email/IntakeEmailRecipientPolicy.test.ts`.
- Create `test/features/intakeRequest/email/IntakeEmailReviewPolicy.test.ts`.
- Create `test/features/intakeRequest/email/IntakeEmailReviewService.test.ts`.
- Create `test/features/intakeRequest/email/SharePointIntakeEmailRepository.test.ts`.
- Create `test/features/intakeRequest/email/useIntakeEmailReviewVM.test.tsx`.
- Create `test/features/intakeRequest/email/IntakeEmailReviewPanel.test.tsx`.
- Create `test/webparts/tss/composition/intake/IntakeEmailGateways.test.ts`.
- Create `test/docs/sharepoint/int/IntEmailIntakeSchemaMigration.test.ts`.
- Modify existing Intake reply/list/component regression tests.

---

### Task 0: Capture baseline and deployment gates

**Files:**

- Read: `.docs/documents/tss-srs-v2-ai-context.md`
- Read: `.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json`
- Read: `.docs/knowledge/sharepoint/ADM/permission/tss-permission-audit-20260827170627Z.json`
- Read: `docs/superpowers/specs/2026-08-30-int-email-intake-classification-design.md`
- Create: `.docs/knowledge/sharepoint/INT/email/README.md`

**Interfaces:** Produces an evidence record for later migration/UAT; makes no tenant or source mutation.

- [ ] **Step 1: Record exact baseline**

Write checked date, site URL, list IDs, current fields/Choices/indexes for `TSS_IntakeRequests`, `TSS_IntegrationLogs`, `TSS_NotificationLogs`, current `INT_PROCESSOR` assignment warning, and current mailbox/Flow ownership as `Not verified` only where the supplied audit cannot prove it.

- [ ] **Step 2: Record hard gates**

The README must state:

```text
Gate A: BA/Owner approves TO-BE SRS fields and statuses.
Gate B: Exchange Admin confirms flow.erp@ctin.vn Full Access and move permission for connection owner.
Gate C: Exchange Admin confirms Send As/Send on Behalf for outbound identity.
Gate D: Security approves OAuth HTTP trigger or protected API proxy; browser SAS URL is prohibited.
Gate E: INT_PROCESSOR has active UAT assignments.
Gate F: UAT message fixtures contain no production-sensitive customer data.
```

- [ ] **Step 3: Run pre-change focused baseline**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest test/webparts/tss/composition/intake test/features/tickets/pages/TicketIntakePage.test.ts test/features/tickets/pages/TicketIntakeRoutePage.test.ts --runInBand
```

Expected: PASS or every pre-existing failure is captured with exact test/error before feature work.

- [ ] **Step 4: Prepare a review boundary**

Suggested commit message only: `docs(int): capture email intake baseline and gates`.

---

### Task 1: Define versioned envelope, classification and port contracts

**Files:**

- Create: `src/features/intakeRequest/email/contracts/IntakeEmailContracts.ts`
- Create: `src/features/intakeRequest/email/contracts/IntakeEmailPorts.ts`
- Create: `docs/integrations/int-email-envelope.schema.json`
- Create: `docs/integrations/int-email-classification-result.schema.json`
- Test: `test/features/intakeRequest/email/IntakeEmailContracts.test.ts`

**Interfaces:** Produces the exact contract used by SPFx, Power Automate fixtures and future TKT resolver.

- [ ] **Step 1: Write failing contract tests**

Test lowercase/trim identity, five classification values, four review dispositions, stable idempotency key and rejection of a `ExistingTicketReply` result without `ticketId/threadKey`.

```ts
expect(createIntakeEmailIdempotencyKey(" FLOW.ERP@CTIN.VN ", " <ABC@EXAMPLE.COM> "))
  .toBe("email:flow.erp@ctin.vn:<abc@example.com>");
expect(() => assertClassificationResult({
  classification: "ExistingTicketReply",
  status: "Processed",
  reasonCode: "HeaderMatch",
})).toThrow("INT_EMAIL_THREAD_MATCH_REQUIRED");
```

- [ ] **Step 2: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest/email/IntakeEmailContracts.test.ts --runInBand
```

- [ ] **Step 3: Implement exact contracts**

```ts
export interface IIntakeEmailClassificationResult {
  readonly classification: IntakeEmailClassification;
  readonly status: IntakeEmailClassificationStatus;
  readonly reasonCode: string;
  readonly safeReason?: string;
  readonly ticketId?: number;
  readonly threadKey?: string;
}

export interface IIntakeEmailClassificationGateway {
  classify(input: {
    readonly envelope: IIntakeEmailEnvelope;
    readonly operationKey: string;
  }): Promise<IIntakeEmailClassificationResult>;
}

export interface IIntakeExistingThreadResolver {
  resolve(envelope: IIntakeEmailEnvelope): Promise<IExistingTicketReplyMatch | undefined>;
}
```

Generate JSON Schema draft 2020-12 with `additionalProperties: false`, required identity/address/time/correlation fields and conditional requirement for Ticket/thread on `ExistingTicketReply`.

- [ ] **Step 4: Run contract tests**

Expected: PASS.

- [ ] **Step 5: Export public types**

Export only stable domain/ports from `src/features/intakeRequest/index.ts`; do not export raw SharePoint rows.

- [ ] **Step 6: Prepare a review boundary**

Suggested commit message only: `feat(int): define email intake contracts`.

---

### Task 2: Build additive SharePoint schema migration and audit

**Files:**

- Create: `.docs/knowledge/sharepoint/INT/email/migrate-int-email-intake-classification.js`
- Create: `.docs/knowledge/sharepoint/INT/email/audit-int-email-intake-classification.js`
- Create: `test/docs/sharepoint/int/IntEmailIntakeSchemaMigration.test.ts`
- Modify: `.env`
- Modify: `.env.staging`

**Interfaces:** Produces dry-run/apply migration, deterministic manifest and post-apply audit. Tenant apply remains a separately authorized operation.

- [ ] **Step 1: Write migration manifest tests**

Assert exact fields/Choices/indexes from Spec section 13, including:

```ts
expect(field("IntakeIdempotencyKey")).toMatchObject({ type: "Text", required: true, unique: true, indexed: true });
expect(choice("Status")).toEqual(expect.arrayContaining(["New", "NeedsReview", "InReview", "Routed", "Confirmed", "Rejected", "Duplicate", "Archived"]));
expect(field("ReviewedBy")).toMatchObject({ type: "User", required: false, indexed: true });
expect(integrationField("TicketId").required).toBe(false);
expect(integrationField("IntakeId").required).toBe(false);
expect(integrationField("SourceMessageId")).toMatchObject({ type: "Text", indexed: true });
```

Also assert metadata list `TSS_IntakeAttachments`, library `TSS_IntakeFiles`, unique attachment `IdempotencyKey`, and no destructive field/list deletion.

- [ ] **Step 2: Run test and verify red**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/int/IntEmailIntakeSchemaMigration.test.ts --runInBand
```

- [ ] **Step 3: Implement migration modes**

Support `--dry-run`, `--apply`, `--verify`. Apply order:

1. Add optional fields/Choices/indexes.
2. Create attachment metadata list/library if absent.
3. Backfill `IntakeIdempotencyKey`: email source key, then `legacy:<ID>`.
4. Audit duplicates and empty keys.
5. Enable required/unique only after audit is clean.
6. Relax Integration Log lookups and add `SourceMessageId`.

Use ETag-safe updates and bounded paging. Do not edit the full-schema snapshot.

- [ ] **Step 4: Add env keys symmetrically**

```dotenv
TSS_INTAKE_ATTACHMENTS_LIST_TITLE=TSS_IntakeAttachments
TSS_INTAKE_FILES_LIBRARY_TITLE=TSS_IntakeFiles
TSS_EMAIL_COMMAND_URL=
TSS_EMAIL_COMMAND_RESOURCE=https://service.flow.microsoft.com/
```

`TSS_EMAIL_COMMAND_URL` is a non-secret OAuth endpoint. Never place a URL containing `sig=` or SAS query in either env file.

- [ ] **Step 5: Run tests and local dry-run**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/int/IntEmailIntakeSchemaMigration.test.ts --runInBand
node .docs/knowledge/sharepoint/INT/email/migrate-int-email-intake-classification.js --dry-run
```

Expected: PASS; dry-run lists additive actions only.

- [ ] **Step 6: Prepare a review boundary**

Suggested commit message only: `feat(int): prepare email intake schema migration`.

---

### Task 3: Implement email projection mapper and focused repositories

**Files:**

- Create: `src/features/intakeRequest/email/repositories/IntakeEmailQueryBuilder.ts`
- Create: `src/features/intakeRequest/email/repositories/IntakeEmailMapper.ts`
- Create: `src/features/intakeRequest/email/repositories/SharePointIntakeEmailRepository.ts`
- Create: `src/features/intakeRequest/email/repositories/SharePointIntakeEmailAttachmentRepository.ts`
- Modify: `src/features/intakeRequest/models/IIntakeRequest.ts`
- Test: `test/features/intakeRequest/email/SharePointIntakeEmailRepository.test.ts`

**Interfaces:** Implements query/command/attachment ports without expanding the existing high-blast-radius `IntakeRequestRepository`.

- [ ] **Step 1: Write failing mapper/query tests**

Cover valid JSON, malformed recipient JSON finding, lookup/person expand, `NeedsReview` indexed filter, cursor paging, ETag 412 and unique conflict reconciliation.

```ts
expect(buildNeedsReviewQuery(50)).toMatchObject({
  filter: "Status eq 'NeedsReview'",
  top: 50,
  expand: expect.arrayContaining(["MatchedTicketId", "ReviewedBy"]),
});
expect(mapEmailRow({ Id: 7, CcRecipientsJson: "{" }).findings)
  .toContain("INT_EMAIL_CC_JSON_INVALID");
```

- [ ] **Step 2: Run test and verify red**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest/email/SharePointIntakeEmailRepository.test.ts --runInBand
```

- [ ] **Step 3: Implement repository interface**

```ts
export interface IIntakeEmailRepository {
  listNeedsReview(input: { pageSize: number; nextLink?: string }): Promise<IIntakeEmailPage>;
  getById(id: number): Promise<IIntakeEmailRecord | undefined>;
  findByIdempotencyKey(key: string): Promise<IIntakeEmailRecord | undefined>;
  updateReview(input: IIntakeEmailReviewWrite): Promise<IIntakeEmailRecord>;
  updateMove(input: IIntakeEmailMoveWrite): Promise<IIntakeEmailRecord>;
}
```

Use exact internal names and `ReviewedBy/Id`, `ReviewedBy/Title`, `ReviewedBy/EMail` with `$expand=ReviewedBy`; write `ReviewedById` only after `ensureUser` in adapter/service boundary.

- [ ] **Step 4: Implement attachment repository**

Use idempotency key `<IntakeId>:<SourceAttachmentId>`, sanitized file name, library path from Spec and metadata row reconciliation after uncertain create. Return URL/metadata only.

- [ ] **Step 5: Run focused tests**

Expected: PASS.

- [ ] **Step 6: Run existing Intake repository regressions**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest/repositories test/features/intakeRequest/helpers/IntakeODataMapper.test.ts --runInBand
```

- [ ] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(int): add email intake repositories`.

---

### Task 4: Implement review policy and idempotent decision service

**Files:**

- Create: `src/features/intakeRequest/email/policies/IntakeEmailReviewPolicy.ts`
- Create: `src/features/intakeRequest/email/services/IntakeEmailReviewService.ts`
- Create: `test/features/intakeRequest/email/IntakeEmailReviewPolicy.test.ts`
- Create: `test/features/intakeRequest/email/IntakeEmailReviewService.test.ts`

**Interfaces:** Consumes email repository, access port, Ticket creation/link port, classification gateway and employee resolver; produces manual decisions and move retry.

- [ ] **Step 1: Write policy tests**

Test:

- CreateNewTicket only from NeedsReview/InReview and does not call Ticket create automatically; it returns a prefilled create route intent.
- LinkExistingTicket requires positive Ticket ID, reason and thread port acceptance.
- Duplicate requires original Intake/Ticket link and reason.
- RejectSpam requires reason and never deletes mailbox/file.
- Routed/Confirmed terminal review rejects a second different operation.

- [ ] **Step 2: Write service tests**

```ts
await expect(service.decide({
  intakeId: 9,
  expectedVersion: '"4"',
  operationKey: "review-9-1",
  disposition: "LinkExistingTicket",
  targetTicketId: 42,
  reason: "Header/message reference đã xác minh",
})).resolves.toMatchObject({ status: "Routed", ticketId: 42 });
expect(threadPort.linkInbound).toHaveBeenCalledTimes(1);
expect(ticketWorkflow.changeStatus).not.toHaveBeenCalled();
```

Retry same operation must return the first result. Permission denial, cross-scope Ticket, stale ETag and thread unavailable must leave record unchanged.

- [ ] **Step 3: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest/email/IntakeEmailReviewPolicy.test.ts test/features/intakeRequest/email/IntakeEmailReviewService.test.ts --runInBand
```

- [ ] **Step 4: Implement service order**

1. Load Intake and current ETag.
2. Evaluate `intake.review` and Data Scope.
3. Validate status/disposition.
4. Reconcile existing operation key.
5. Call neutral Ticket/thread port only for selected disposition.
6. Persist outcome, reason, actor/time with ETag.
7. Return navigation intent; do not invoke Ticket workflow/SLA/RMA.

- [ ] **Step 5: Implement `retryClassification` and `retryMove`**

Classification retry calls the central protected gateway and validates response. Resolver unavailable or invalid response sets/keeps NeedsReview. Move retry calls a mailbox operation port, then updates move status; SPFx never calls Outlook directly.

- [ ] **Step 6: Run tests**

Expected: PASS.

- [ ] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(int): add email review service`.

---

### Task 5: Add NeedsReview ViewModel and UI

**Files:**

- Create: `src/features/intakeRequest/email/viewmodels/useIntakeEmailReviewVM.ts`
- Create: `src/features/intakeRequest/email/components/IntakeEmailReviewPanel.tsx`
- Create: `src/features/intakeRequest/email/components/IntakeEmailReviewPanel.module.scss`
- Create generated SCSS TS using the existing build convention
- Modify: `src/features/intakeRequest/components/IntakeFilter/IntakeFilter.tsx`
- Modify: `src/features/intakeRequest/components/IntakeList/IntakeTable.tsx`
- Modify: `src/features/intakeRequest/pages/intakePage/IntakePage.tsx`
- Test: `test/features/intakeRequest/email/useIntakeEmailReviewVM.test.tsx`
- Test: `test/features/intakeRequest/email/IntakeEmailReviewPanel.test.tsx`
- Modify: `test/features/intakeRequest/components/IntakeTable.test.tsx`

**Interfaces:** Renders only state/actions produced by VM; no SharePoint internal names, RBAC or classification logic in components.

- [ ] **Step 1: Write VM state tests**

Cover `loading | ready | empty | error | forbidden`, cursor next/previous, filter count, selection, retry, ETag conflict preserving draft and operation key stability.

- [ ] **Step 2: Write component tests**

Assert row/card includes sender, subject, received time, To/CC, reason, attachment warning, folder/move status and allowed actions. Forbidden state exposes no email metadata.

- [ ] **Step 3: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest/email/useIntakeEmailReviewVM.test.tsx test/features/intakeRequest/email/IntakeEmailReviewPanel.test.tsx --runInBand
```

- [ ] **Step 4: Implement VM contract**

```ts
export interface IIntakeEmailReviewVM {
  readonly state: "loading" | "ready" | "empty" | "error" | "forbidden";
  readonly items: readonly IIntakeEmailReviewItemVM[];
  readonly selected?: IIntakeEmailReviewItemVM;
  readonly draft: IIntakeEmailReviewDraft;
  readonly isSubmitting: boolean;
  readonly error?: string;
  retry(): void;
  select(id: number): void;
  submit(): Promise<void>;
  retryMove(id: number): Promise<void>;
}
```

- [ ] **Step 5: Implement tab/panel**

Add `Chờ xem xét`/`NeedsReview` to the existing status filter with badge. Keep current list states intact. Consequential dispositions use confirmation and validation summary. Item remains visible until command success.

- [ ] **Step 6: Implement responsive/accessibility styles**

Verify 375/768/1024/1440 widths, wrapping recipients, focus-visible, screen-reader labels and no color-only status.

- [ ] **Step 7: Run focused and existing UI tests**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest/components test/features/intakeRequest/email --runInBand
```

- [ ] **Step 8: Prepare a review boundary**

Suggested commit message only: `feat(int): add needs-review email queue`.

---

### Task 6: Extend Intake reply with CC carry-forward and truthful delivery audit

**Files:**

- Create: `src/features/intakeRequest/email/policies/IntakeEmailRecipientPolicy.ts`
- Modify: `src/features/intakeRequest/contracts/IIntakeEmailReply.ts`
- Modify: `src/features/intakeRequest/services/IntakeEmailReplyService.ts`
- Modify: `src/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.ts`
- Modify: `src/features/intakeRequest/components/IntakeEmailReplyModal/IntakeEmailReplyModal.tsx`
- Modify corresponding SCSS/generated TS
- Modify: `src/features/intakeRequest/helpers/intakeEmailReplyContext.ts`
- Test: `test/features/intakeRequest/email/IntakeEmailRecipientPolicy.test.ts`
- Modify: `test/features/intakeRequest/services/IntakeEmailReplyService.test.ts`
- Modify: `test/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.test.tsx`
- Modify: `test/features/intakeRequest/components/IntakeEmailReplyModal.test.tsx`

**Interfaces:** Produces exact To/CC/sender/operation payload; consumes feature-local transport and existing template gateway.

- [ ] **Step 1: Write recipient policy tests**

```ts
expect(resolveIntakeReplyRecipients({
  sender: { address: "customer@example.com" },
  inboundCc: [
    { address: " A@EXAMPLE.COM " },
    { address: "a@example.com" },
    { address: "flow.erp@ctin.vn" },
  ],
  senderMailbox: "flow.erp@ctin.vn",
})).toEqual({
  to: [{ address: "customer@example.com", source: "InboundSender" }],
  cc: [{ address: "a@example.com", source: "InboundCarryForward" }],
  senderMailbox: "flow.erp@ctin.vn",
  warnings: [],
});
```

Test no inbound CC, duplicate To/CC, invalid syntax and manual addition warning.

- [ ] **Step 2: Write service/VM tests**

Assert operation key survives validation/network retry; service logs `Sent`, not `Success`; `RecipientsJson` contains exact normalized To/CC/From/template/message key; send success plus tracking failure returns `sent_with_tracking_error` and prevents blind resend.

- [ ] **Step 3: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest/email/IntakeEmailRecipientPolicy.test.ts test/features/intakeRequest/services/IntakeEmailReplyService.test.ts test/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.test.tsx --runInBand
```

- [ ] **Step 4: Implement backward-compatible contract**

Add recipient arrays/operation key while keeping a compatibility mapper for existing single recipient callers during this task. Remove Date.now-based idempotency from service log; use caller operation key.

- [ ] **Step 5: Implement modal**

Show From read-only, To and CC with labels, auto-filled CC marker, remove action, manual-add warning, validation summary and disabled/loading send. Never append hidden recipients after confirm.

- [ ] **Step 6: Run focused tests**

Expected: PASS.

- [ ] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(int): carry inbound cc into email replies`.

---

### Task 7: Compose OAuth/protected classification and send gateways

**Files:**

- Create: `src/webparts/tss/composition/intake/PowerAutomateIntakeClassificationGateway.ts`
- Create: `src/webparts/tss/composition/intake/AuthenticatedIntakeEmailTransport.ts`
- Create: `src/webparts/tss/composition/intake/UnavailableIntakeThreadResolver.ts`
- Create: `src/webparts/tss/composition/intake/createIntakeEmailReviewRuntime.ts`
- Modify: `src/webparts/tss/composition/intake/createIntakeEmailReplyRuntime.ts`
- Test: `test/webparts/tss/composition/intake/IntakeEmailGateways.test.ts`

**Interfaces:** Adapts `AadHttpClient`/approved proxy responses to feature ports. Does not mutate core email service.

- [ ] **Step 1: Write gateway security/shape tests**

Assert missing endpoint produces explicit `Unavailable`; endpoint containing `sig`, `sv`+`sp` SAS pattern or non-HTTPS is rejected; Bearer token/client headers are not logged; 401/403 map to permission/configuration error; response with extra/invalid classification shape is rejected.

- [ ] **Step 2: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/webparts/tss/composition/intake/IntakeEmailGateways.test.ts --runInBand
```

- [ ] **Step 3: Implement authenticated POST**

Use `context.aadHttpClientFactory.getClient(ENV_TSS_EMAIL_COMMAND_RESOURCE)` and POST only to configured HTTPS OAuth endpoint. Payload contains operation key and approved domain data. Log correlation/status only.

- [ ] **Step 4: Update composition**

Inject authenticated send transport into `IntakeEmailReplyService`. Inject classification gateway/repository/access resolver into review runtime. Until TKT API exists, use `UnavailableIntakeThreadResolver`; this must route suspicious reply to NeedsReview rather than guessing.

- [ ] **Step 5: Run composition and page tests**

```powershell
.\node_modules\.bin\jest test/webparts/tss/composition/intake test/webparts/tss/composition/modules/tktModuleEmailReply.test.ts --runInBand
```

- [ ] **Step 6: Prepare a review boundary**

Suggested commit message only: `feat(int): secure email integration composition`.

---

### Task 8: Build Power Automate main and classification child flows

**Files:**

- Create: `.docs/knowledge/sharepoint/INT/email/int-email-main-flow.md`
- Update: `.docs/knowledge/sharepoint/INT/email/README.md`
- Validate against: `docs/integrations/int-email-envelope.schema.json`
- Validate against: `docs/integrations/int-email-classification-result.schema.json`

**Interfaces:** Produces two solution-aware cloud flows: `INT-Email-Main` and `INT-ClassifyEmail`. Tenant creation/import is external state and requires the gates from Task 0.

- [ ] **Step 1: Create Solution assets**

Use connection references for Office 365 Outlook, SharePoint and Graph/HTTP if approved. Environment variables:

```text
IntMailboxAddress=flow.erp@ctin.vn
IntNeedsReviewFolder=TSS-NeedsReview
IntSharePointSiteUrl=<environment value>
IntIntakeList=TSS_IntakeRequests
IntAttachmentList=TSS_IntakeAttachments
IntAttachmentLibrary=TSS_IntakeFiles
IntIntegrationLogList=TSS_IntegrationLogs
IntReconciliationWindowMinutes=<owner-approved value>
```

Do not record credentials or current environment secret values in repository docs.

- [ ] **Step 2: Configure main trigger and envelope**

Use `When a new email arrives in a shared mailbox (V2)` on Inbox with `Include Attachments=No`. Normalize mailbox, InternetMessageId, provider ID, From/To/CC/Reply-To, subject, received time, content hash and correlation. Enrich headers/immutable ID using Graph only when approved/required.

- [ ] **Step 3: Implement exact ingest order**

1. Find by unique idempotency key.
2. Existing row → `AlreadyProcessed`.
3. Create minimal durable Intake.
4. Call `INT-ClassifyEmail`.
5. Update classification/routing.
6. For NeedsReview set move pending, then move folder, then update move result/provider locator.
7. Fetch/archive attachments individually.
8. Write safe Integration Log.

Configure Catch to leave email Inbox when create failed and to retain Intake when later steps fail.

- [ ] **Step 4: Implement deterministic child-flow decision table**

Use the six ordered rules from Spec section 8. Centralize rule expressions in this child flow; do not duplicate them across trigger branches. Missing TKT resolver or conflicting signals returns NeedsReview with a stable reason code.

- [ ] **Step 5: Add flow fixture verification**

Run at least these fixtures and record run ID/result without message body:

```text
new-case.eml -> NewCase/New
reliable-reply.eml -> ExistingTicketReply/Routed (only with test resolver)
reused-conversation.eml -> NewCase or NeedsReview, never auto ExistingTicketReply
missing-message-id.eml -> NeedsReview
system-loop.eml -> LoopSuppressed
dynamic-delivery-second-trigger.eml -> AlreadyProcessed
```

- [ ] **Step 6: Enable Secure Inputs/Outputs and limited retry**

Enable on actions containing recipients/body/attachments. Connector retry must be bounded; duplicate create is handled by the unique key.

- [ ] **Step 7: Prepare a review boundary**

Suggested commit message only: `docs(int): define main intake and classification flows`.

---

### Task 9: Build reconciliation, archive retry and Defender runbook

**Files:**

- Create: `.docs/knowledge/sharepoint/INT/email/int-email-reconciliation-flow.md`
- Create: `docs/runbooks/int-email-intake-operations.md`
- Update: `.docs/knowledge/sharepoint/INT/email/README.md`

**Interfaces:** Produces scheduled recovery and operator procedure without auto-release/delete.

- [ ] **Step 1: Create `INT-Email-Reconciliation` scheduled Flow**

Scan Inbox and `TSS-NeedsReview` using approved bounded window or Graph per-folder delta token. Every candidate calls the same ingest child flow. Keep separate folder checkpoint/token and never put token in SPFx config/log.

- [ ] **Step 2: Add recovery rules**

- Missing Intake + durable source key → ingest with `RecoveredByReconciliation`.
- Metadata only → NeedsReview with warning.
- Existing key → AlreadyProcessed.
- Invalid/expired delta token → reset bounded window, alert operator and preserve last successful timestamp.
- Archive/move Failed → invoke matching idempotent retry without new Intake.

- [ ] **Step 3: Write Defender boundary runbook**

Document portal path, recipient filter, preview/release/request-release distinction, shared-mailbox permission boundary and the fact that release redelivers to mailbox. Explicitly forbid automated/bulk release in MVP.

- [ ] **Step 4: Write operational checks**

Include Flow enabled status, connection health, last main/reconciliation success, move/archive backlog, dead-letter counts, duplicate rate and message-trace escalation. Do not include customer message body in screenshots/evidence.

- [ ] **Step 5: Pilot reconciliation report-only then enable recovery**

First run compares candidates without writing; review counts. Enable ingest only after expected unmatched set is approved.

- [ ] **Step 6: Prepare a review boundary**

Suggested commit message only: `docs(int): add email reconciliation and operations runbook`.

---

### Task 10: Provision permission assignments and verify isolation

**Files:**

- Modify only if required by audit: `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js`
- Modify: `.docs/knowledge/sharepoint/INT/email/audit-int-email-intake-classification.js`
- Test: `test/docs/sharepoint/int/IntEmailIntakeSchemaMigration.test.ts`

**Interfaces:** Uses existing INT actions/set; does not map Exchange/Defender rights into TSS RBAC.

- [ ] **Step 1: Assert permission catalog**

Verify `INT_PROCESSOR` contains existing actions from Spec section 17. Do not create duplicate action codes.

- [ ] **Step 2: Add explicit UAT assignments through approved migration input**

Assignment input must name exact users/teams supplied by owner. Do not infer production identities and do not grant `ADM_SYS_ADMIN` as substitute.

- [ ] **Step 3: Test access matrix**

```text
Assigned INT_PROCESSOR + scope -> view/decide/retry
No intake.read -> route access denied
intake.read without review -> view only
Cross-scope actor -> no metadata/action
Exchange Full Access without TSS permission -> no TSS review access
TSS INT_PROCESSOR without Exchange role -> TSS UI works; direct mailbox/quarantine remains unavailable
```

- [ ] **Step 4: Run permission/schema audit**

Expected: no missing action/index/assignment warning for UAT principals; Microsoft 365 permissions reported separately, not claimed by SharePoint audit.

- [ ] **Step 5: Prepare a review boundary**

Suggested commit message only: `feat(int): provision email review access`.

---

### Task 11: Complete regression, security review, cutover and UAT

**Files:**

- Create: `.docs/knowledge/sharepoint/INT/email/int-email-uat-checklist.md`
- Update: `docs/runbooks/int-email-intake-operations.md`
- Modify tests only when a failure exposes an in-scope regression; do not weaken assertions.

**Interfaces:** Produces a merge/deployment-ready package and operator evidence; tenant apply remains separately recorded.

- [ ] **Step 1: Run focused suites**

```powershell
.\node_modules\.bin\jest test/features/intakeRequest test/webparts/tss/composition/intake test/docs/sharepoint/int --runInBand
```

- [ ] **Step 2: Run affected regressions**

```powershell
.\node_modules\.bin\jest test/features/tickets test/features/dynamicForms test/features/supportSla test/features/reporting test/config/envParity.test.ts --runInBand
```

- [ ] **Step 3: Run full tests and production build**

```powershell
npm test -- --runInBand
npm run build
```

Expected: PASS. A pre-existing baseline failure may be reported but not hidden or used to weaken new tests.

- [ ] **Step 4: Verify security invariants**

```powershell
rg -n "sig=|SharedAccessSignature|POWER_AUTOMATE_FLOW_URL" src .env .env.staging
rg -n "console\.(log|info|warn|error).*body|attachment|RecipientsJson" src/features/intakeRequest src/webparts/tss/composition/intake
```

Review results manually: no new client secret/SAS; no body/binary/token logging; old generated secret is a documented pre-existing security blocker and must not be consumed by the new runtime.

- [ ] **Step 5: Execute AC-INT-01 through AC-INT-15 UAT**

Checklist columns: environment, actor/Permission Set, mailbox fixture, Intake/Ticket IDs, expected, actual, Flow run/correlation, safe evidence link and result. Include concurrent main/reconciliation, move failure, protected mail and sent-with-tracking-error.

- [ ] **Step 6: Cut over in safe order**

1. Export baseline schema/permission/Flow configuration.
2. Apply/verify schema migration.
3. Deploy backward-compatible app with feature off.
4. Import/configure Solution and connections.
5. Assign UAT access.
6. Pilot main Flow.
7. Pilot reconciliation report-only then recovery.
8. Enable NeedsReview UI and authenticated outbound.
9. Observe metrics before wider rollout.

- [ ] **Step 7: Inspect final diff and repository state**

```powershell
git diff --check
rg -n "^(<<<<<<<|=======|>>>>>>>)" src test docs .docs
git status --short
```

Expected: no conflict/whitespace errors, no staged files, unrelated user changes preserved.

- [ ] **Step 8: Final handoff**

Report source/docs changed, tests/build, whether tenant migrations/flows were only prepared or actually applied, mailbox/permission evidence, known connector limitations and no commit/push unless explicitly requested.

Suggested commit message only: `feat(int): deliver email intake classification mvp`.

---

## Acceptance Traceability

- AC-INT-01: Tasks 1–3, 8, 9 and 11.
- AC-INT-02/03: Tasks 1, 4, 8 and 11.
- AC-INT-04/05: Tasks 2–5, 8 and 11.
- AC-INT-06: Tasks 8, 9 and 11.
- AC-INT-07/08: Tasks 1, 6, 7 and 11.
- AC-INT-09: Tasks 3–5 and 10.
- AC-INT-10: Tasks 2, 3, 8 and 9.
- AC-INT-11: Tasks 4, 6 and affected regression.
- AC-INT-12/13: Tasks 0, 7, 9 and 11.
- AC-INT-14: Task 5 and UAT.
- AC-INT-15: Tasks 3, 6, 7 and regression.

## Definition of Done

- Schema migration is additive, dry-run tested and post-apply auditable.
- Main/classification/reconciliation flows share durable idempotency and safe ordering.
- NeedsReview queue is visible, scoped and fully actionable without email loss.
- Reused conversation is not treated as a Ticket reply without reliable mapping.
- CC carry-forward and exact delivery audit pass.
- OAuth/protected outbound boundary is active; no new browser SAS endpoint exists.
- Defender and TSS review boundaries are documented and tested.
- Focused/affected/full tests and production build pass.
- Tenant actions, permissions and Flow evidence are explicitly recorded; no unauthorized Git action occurred.
