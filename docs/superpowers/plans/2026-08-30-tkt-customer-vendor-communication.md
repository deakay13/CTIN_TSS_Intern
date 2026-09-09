# TKT Customer & Vendor Communication Implementation Plan

> Kế hoạch tổng thể còn giữ phần domain/schema/UI/inbound. Phần gửi đã cập nhật ngày 2026-09-08 theo [Send email endpoint - Anyone](../../integrations/power-automate/send-email-anyone.md); không dùng checkpoint local cũ để xác nhận UAT tenant.

**Goal:** Xây dựng hai luồng giao tiếp email độc lập trên Ticket — Khách hàng và Hãng — có mailbox/profile đúng theo từng audience, inbound/outbound idempotent, lưu `.eml`/body/attachment, RBAC/Data Scope, Ticket Activity summary và tích hợp RMA read-only.

**Architecture:** Feature mới `src/features/ticketCommunication` tuân theo `Component → ViewModel → Service → Repository`. Communication sở hữu thread/message/profile/archive; Ticket chỉ cung cấp snapshot/activity port và nhận panel qua `renderExtension`. Power Automate xử lý inbound riêng; outbound từ UI gọi service email chung. SharePoint giữ thread/message/archive và log. RMA chỉ đọc projection/evidence qua public API, còn TKT chỉ kiểm tra RMA qua neutral port khi liên kết thread.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST, Jest 29, Power Automate, Office 365 Outlook connector, Microsoft Graph v1.0 khi cần MIME/immutable message ID.

**Spec:** `docs/superpowers/specs/2026-08-30-tkt-customer-vendor-communication-design.md`

**Cập nhật triển khai 2026-09-08:** Schema được người vận hành xác minh ngày 2026-09-03; permission assignment hai site được người dùng xác nhận ngày 2026-09-05. Source outbound hiện dùng flow **Send email endpoint - Anyone**; cần UAT riêng cho hai môi trường và các khả năng inbound/profile.

## Global Constraints

- SRS hiện hành vẫn là baseline. TO-BE lists, fields, Choice và permission actions cần change control được phê duyệt trước nghiệm thu chính thức.
- Không sửa `src/core`, không để `src/features/tickets` hoặc `src/features/rma` import Repository/Service nội bộ của Communication.
- Customer và Vendor không dùng chung thread, recipient set hoặc mailbox profile. Mọi command phải mang audience từ thread server-side; không tin audience do form tự khai báo.
- Customer sender mặc định lấy từ non-secret configuration `flow.erp@ctin.vn`; Vendor sender bắt buộc lấy từ profile đã duyệt. Không có ô nhập From tự do.
- Inbound email chỉ tạo Communication message/archive/notification/activity summary; không tự đổi Ticket, SLA hoặc RMA.
- `TSS_NotificationLogs` là outbox/delivery audit; `TSS_TicketActivities` chỉ lưu summary/route descriptor; full body, `.eml` và binary không được ghi vào hai list này.
- `POWER_AUTOMATE_FLOW_URL` dùng URL flow chung ở cấu hình cục bộ hai môi trường; không sao chép URL/token/client secret/body/binary vào tài liệu hoặc log chia sẻ.
- Mọi send/open/link/retry dùng operation key và ETag. Khi kết quả chưa rõ, kiểm tra run history/hộp thư trước khi gửi lại; adapter hiện chưa đối soát provider tự động.
- Lookup/Person reads dùng child `$select` + `$expand`; Lookup writes dùng `FieldNameId`; Person writes phải `ensureUser(email)` rồi ghi `FieldNameId`.
- Không dùng OData `ne`, không `$top >= 5000`; query bằng indexed filters và đi tiếp bằng `nextLink`.
- Components không tự tính RBAC/workflow, không biết SharePoint internal field names và không tự dựng file URL.
- UI phải có loading, retryable error, empty, forbidden, sending/disabled states; visible labels, validation summary, focus visible và checkpoint mobile/tablet/desktop.
- Không chạy migration apply, sửa Power Automate tenant, gán quyền, commit, push hoặc tạo PR trong quá trình implementation local nếu chưa có yêu cầu riêng. Migration schema mặc định dry-run; tenant apply cần approval và confirmation riêng.

---

## File Map

### Domain contracts and policies

- Create `src/features/ticketCommunication/contracts/TicketCommunicationContracts.ts` — thread/message/profile/address/archive/delivery types.
- Create `src/features/ticketCommunication/contracts/TicketCommunicationPorts.ts` — repositories, archive, notification, Ticket, RMA, authorization and email transport ports.
- Create `src/features/ticketCommunication/contracts/TicketCommunicationReadApi.ts` — exact public API consumed structurally by RMA.
- Create `src/features/ticketCommunication/policies/CommunicationRecipientPolicy.ts` — normalize/dedupe, Customer/Vendor isolation and warning/block rules.
- Create `src/features/ticketCommunication/policies/VendorProfileResolutionPolicy.ts` — scope/effective/priority resolution.
- Create `src/features/ticketCommunication/policies/CommunicationThreadPolicy.ts` — cardinality, lifecycle and RMA link validation.
- Create `src/features/ticketCommunication/policies/CommunicationArtifactPolicy.ts` — filename/type/size/path rules without I/O.

### SharePoint repositories

- Create `src/features/ticketCommunication/config/ticketCommunicationSharePointSchema.ts` — list/library/internal field constants.
- Create `src/features/ticketCommunication/repositories/TicketCommunicationQueryBuilder.ts`.
- Create `src/features/ticketCommunication/repositories/TicketCommunicationMapper.ts`.
- Create `src/features/ticketCommunication/repositories/TicketCommunicationSerializer.ts`.
- Create `src/features/ticketCommunication/repositories/SharePointCommunicationThreadRepository.ts`.
- Create `src/features/ticketCommunication/repositories/SharePointCommunicationMessageRepository.ts`.
- Create `src/features/ticketCommunication/repositories/SharePointVendorCommunicationProfileRepository.ts`.
- Create `src/features/ticketCommunication/repositories/SharePointCommunicationArchiveRepository.ts`.

### Services, ViewModels and UI

- Create `src/features/ticketCommunication/services/TicketCommunicationThreadService.ts`.
- Create `src/features/ticketCommunication/services/TicketCommunicationMessageService.ts`.
- Create `src/features/ticketCommunication/services/TicketCommunicationReadApiService.ts`.
- Create `src/features/ticketCommunication/services/VendorCommunicationProfileService.ts`.
- Create `src/features/ticketCommunication/viewmodels/useTicketCommunicationVM.ts`.
- Create `src/features/ticketCommunication/viewmodels/useVendorCommunicationProfileVM.ts`.
- Create `src/features/ticketCommunication/components/TicketCommunicationPanel.tsx`.
- Create `src/features/ticketCommunication/components/CommunicationThreadList.tsx`.
- Create `src/features/ticketCommunication/components/CommunicationThreadView.tsx`.
- Create `src/features/ticketCommunication/components/CommunicationComposeForm.tsx`.
- Create `src/features/ticketCommunication/components/VendorCommunicationProfileDrawer.tsx`.
- Create `src/features/ticketCommunication/styles/TicketCommunication.module.scss` plus generated TS.
- Create `src/features/ticketCommunication/index.ts` — only public contracts/components/runtime-facing interfaces.

### Composition and existing Ticket adapters

- Create `src/webparts/tss/composition/ticketCommunication/createTicketCommunicationRuntime.ts`.
- Use `src/webparts/tss/composition/ticketCommunication/PowerAutomateTicketCommunicationTransport.ts`.
- Create `src/webparts/tss/composition/ticketCommunication/TicketCommunicationTicketAdapter.ts`.
- Create `src/webparts/tss/composition/ticketCommunication/TicketCommunicationRmaAdapter.ts`.
- Create `src/webparts/tss/composition/ticketCommunication/TicketCommunicationAuthorizationAdapter.ts`.
- Create `src/webparts/tss/composition/ticketCommunication/TicketDetailCommunicationExtension.tsx`.
- Modify `src/webparts/tss/composition/modules/tktModule.tsx` — compose extension and export read API to RMA composition.
- Modify `src/features/tickets/adapters/sharepointAdapter/SharePointTicketStore.ts` — accept `Communication` ActivityType.
- Modify `src/features/tickets/adapters/sharepointAdapter/SharePointTicketActivityQuery.ts`.
- Modify `src/features/tickets/adapters/sharepointAdapter/sharePointActivityText.ts`.
- Modify `src/features/tickets/adapters/TicketUiAdapters.ts` — map `Communication` explicitly instead of relying on the unknown-type fallback.
- Modify `src/features/tickets/components/TicketTimeline/TicketTimeline.tsx` only where presentation needs the new type.

### Configuration, migration and operations

- Modify `.env` and `.env.staging` with identical non-secret key names.
- Create `.docs/knowledge/sharepoint/TKT/communication/migrate-tkt-communication-schema.js` — guarded additive migration, dry-run by default.
- Create `.docs/knowledge/sharepoint/TKT/communication/audit-tkt-communication-schema.js` — read-only schema/permission/versioning audit.
- Create `.docs/knowledge/sharepoint/TKT/communication/README.md`.
- Create `.docs/knowledge/sharepoint/TKT/communication/manual-create-tkt-communication-schema.md` — retained manual SharePoint UI fallback procedure.
- Modify `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js` additively.
- Create `docs/integrations/tkt-communication-command.schema.json`.
- Create `docs/integrations/tkt-communication-ingest.schema.json`.
- Create `docs/integrations/tkt-communication-result.schema.json`.
- Create `docs/runbooks/tkt-communication-operations.md`.
- Create `.docs/knowledge/sharepoint/TKT/communication/tkt-communication-inbound-trigger-template.md`.
- Create `.docs/knowledge/sharepoint/TKT/communication/tkt-communication-ingest-child-flow.md`.
- Use [hướng dẫn gửi chung](../../integrations/power-automate/send-email-anyone.md) và [runbook](../../runbooks/tkt-communication-operations.md).

### Tests

- Create `test/features/ticketCommunication/contracts/TicketCommunicationContracts.test.ts`.
- Create `test/features/ticketCommunication/policies/CommunicationRecipientPolicy.test.ts`.
- Create `test/features/ticketCommunication/policies/VendorProfileResolutionPolicy.test.ts`.
- Create `test/features/ticketCommunication/policies/CommunicationThreadPolicy.test.ts`.
- Create `test/features/ticketCommunication/policies/CommunicationArtifactPolicy.test.ts`.
- Create `test/features/ticketCommunication/repositories/TicketCommunicationRepositories.test.ts`.
- Create `test/features/ticketCommunication/services/TicketCommunicationThreadService.test.ts`.
- Create `test/features/ticketCommunication/services/TicketCommunicationMessageService.test.ts`.
- Create `test/features/ticketCommunication/services/TicketCommunicationReadApiService.test.ts`.
- Create `test/features/ticketCommunication/services/VendorCommunicationProfileService.test.ts`.
- Create `test/features/ticketCommunication/viewmodels/useTicketCommunicationVM.test.tsx`.
- Create `test/features/ticketCommunication/viewmodels/useVendorCommunicationProfileVM.test.tsx`.
- Create `test/features/ticketCommunication/components/TicketCommunicationPanel.test.tsx`.
- Create `test/features/ticketCommunication/components/CommunicationComposeForm.test.tsx`.
- Create `test/webparts/tss/composition/ticketCommunication/TicketCommunicationRuntime.test.ts`.
- Create `test/webparts/tss/composition/ticketCommunication/TicketCommunicationReadApiCompatibility.test.ts`.
- Create `test/docs/sharepoint/tkt/TicketCommunicationSchemaMigration.test.ts`.
- Create `test/docs/sharepoint/tkt/TicketCommunicationManualSetup.test.ts`.
- Modify `test/docs/sharepoint/TssPermissionMigration.test.ts`.
- Modify `test/features/tickets/adapters/TicketUiAdapters.test.ts`.
- Create `test/features/tickets/components/TicketTimeline.test.tsx`.
- Modify `test/features/reporting/repositories/ReportSourceFilterQueryBuilder.test.ts` and `test/features/reporting/repositories/ReportSharePointMapper.test.ts` to prove Communication rows do not change status/workload facts.
- Modify focused Ticket store/module and future RMA communication isolation tests.

---

### Task 0: Capture baseline and hard deployment gates

**Files:**

- Read: `.docs/documents/tss-srs-v2-ai-context.md`
- Read: `.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json`
- Read: `.docs/knowledge/sharepoint/ADM/permission/tss-permission-audit-20260827170627Z.json`
- Read: `docs/superpowers/specs/2026-08-30-tkt-customer-vendor-communication-design.md`
- Read: `docs/superpowers/specs/2026-08-28-rma-ticket-device-sla-mvp-design.md`
- Create: `.docs/knowledge/sharepoint/TKT/communication/README.md`

**Interfaces:** Chỉ tạo baseline/readiness record; không sửa source, tenant hoặc permission assignments.

- [x] **Step 1: Record the exact AS-IS**

Ghi ngày kiểm tra, site/list IDs và current fields/Choices/indexes cho `TSS_Tickets`, `TSS_TicketActivities`, `TSS_NotificationLogs`, `TSS_IntegrationLogs`, `TSS_Vendor`, `TSS_Devices`, `TSS_Projects`. Ghi rõ ba Communication lists và archive library chưa tồn tại trong supplied full schema.

- [x] **Step 2: Record permission baseline**

Ghi exact Permission Set codes hiện hữu: `ADM_SYS_ADMIN`, `TKT_DISPATCHER`, `TKT_TEAM_LEAD`, `TKT_SUPPORT_ENGINEER`; không suy ra Exchange Full Access, Send As hoặc Defender Quarantine từ SharePoint audit.

- [x] **Step 3: Record hard gates**

```text
Gate A: BA/Owner approves the TKT Communication TO-BE addendum.
Gate B: Owner approves Customer mailbox and every Vendor mailbox/recipient profile.
Gate C: Exchange Admin confirms Full Access plus Send As/Send on Behalf for each active mailbox connection owner.
Gate D: Dùng shared endpoint Anyone theo quyết định 2026-09-08; kiểm tra cấu hình đúng môi trường và quyền đọc archive.
Gate E: One healthy inbound trigger and reconciliation cursor exist for every active physical mailbox.
Gate F: TKT Permission Sets are mapped and UAT assignments are explicitly approved.
Gate G: RMA integration stays disabled until both RMA runtime and TKT public read API are provisioned.
Gate H: UAT recipients and messages contain no unintended production-sensitive data.
```

- [x] **Step 4: Run focused pre-change baseline**

```powershell
.\node_modules\.bin\jest test/features/tickets test/webparts/tss/composition/modules/tktModuleEmailReply.test.ts test/features/assets test/features/reporting --runInBand
```

Expected: PASS, hoặc ghi lại từng failure có sẵn với exact test/error trước khi feature work bắt đầu.

- [x] **Step 5: Prepare a review boundary**

Suggested commit message only: `docs(tkt): capture communication baseline and deployment gates`.
(File lives under `.docs/`, which is gitignored — nothing to commit here.)

---

### Task 1: Define domain, port and public read contracts

**Files:**

- Create: `src/features/ticketCommunication/contracts/TicketCommunicationContracts.ts`
- Create: `src/features/ticketCommunication/contracts/TicketCommunicationPorts.ts`
- Create: `src/features/ticketCommunication/contracts/TicketCommunicationReadApi.ts`
- Create: `docs/integrations/tkt-communication-command.schema.json`
- Create: `docs/integrations/tkt-communication-ingest.schema.json`
- Create: `docs/integrations/tkt-communication-result.schema.json`
- Create: `test/features/ticketCommunication/contracts/TicketCommunicationContracts.test.ts`

**Interfaces:** Versioned contracts are the only allowed boundary between UI, SharePoint adapters, Power Automate and RMA.

- [x] **Step 1: Write contract tests first**

Cover:

- `Customer | Vendor`, `Inbound | Outbound`, thread/delivery/archive state unions exactly match the spec;
- `Customer` thread rejects `vendorId`, `mailboxProfileId`, `rmaCaseId`; Vendor thread requires vendor/profile/sender snapshot;
- address source is `Profile | TicketRequester | InboundCarryForward | Manual`;
- Message contains metadata/URLs only and no raw binary field;
- JSON schema rejects unknown contract version, missing operation/idempotency key, free-text sender override and mixed audience payload.

- [x] **Step 2: Define mutation and repository ports**

```ts
export interface ITicketCommunicationThreadRepository {
  getById(id: number): Promise<ITicketCommunicationThread | undefined>;
  getByThreadKey(threadKey: string): Promise<ITicketCommunicationThread | undefined>;
  getCustomerByTicketId(ticketId: number): Promise<ITicketCommunicationThread | undefined>;
  listByTicketId(ticketId: number): Promise<readonly ITicketCommunicationThread[]>;
  getVendorByRmaCaseId(rmaCaseId: number, ticketId: number): Promise<ITicketCommunicationThread | undefined>;
  create(input: ICreateCommunicationThreadRecord): Promise<ITicketCommunicationThread>;
  update(input: IUpdateCommunicationThreadRecord): Promise<ITicketCommunicationThread>;
}

export interface ITicketCommunicationMessageRepository {
  getByMessageKey(messageKey: string): Promise<ITicketCommunicationMessage | undefined>;
  getByIdempotencyKey(idempotencyKey: string): Promise<ITicketCommunicationMessage | undefined>;
  findByInternetMessageId(internetMessageId: string): Promise<ITicketCommunicationMessage | undefined>;
  listByThreadId(input: ICommunicationMessagePageInput): Promise<ICommunicationMessagePage>;
  create(input: ICreateCommunicationMessageRecord): Promise<ITicketCommunicationMessage>;
  updateDelivery(input: IUpdateCommunicationDeliveryRecord): Promise<ITicketCommunicationMessage>;
  updateArchive(input: IUpdateCommunicationArchiveRecord): Promise<ITicketCommunicationMessage>;
}
```

Also define neutral `ITicketCommunicationTicketPort`, `IRmaCommunicationLinkPort`, `ITicketCommunicationAuthorizationPort`, notification/activity/archive ports and `ITicketCommunicationCommandTransport`. No port exposes raw SP row or secrets.

- [x] **Step 3: Define the exact RMA public API**

Copy the structural `ITicketCommunicationReadApi` signature from design section 17 verbatim: `getVendorThreadByRmaCaseId` and `listVendorEvidence`. Keep it mutation-free and compatible with the RMA plan adapter.

- [x] **Step 4: Run tests**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication/contracts/TicketCommunicationContracts.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 5: Prepare a review boundary**

Suggested commit message only: `feat(tkt): define communication contracts and public read api`.

---

### Task 2: Add SharePoint schema migration, audit and environment configuration

**Files:**

- Create: `src/features/ticketCommunication/config/ticketCommunicationSharePointSchema.ts`
- Modify: `.env`
- Modify: `.env.staging`
- Create: `.docs/knowledge/sharepoint/TKT/communication/migrate-tkt-communication-schema.js`
- Create: `.docs/knowledge/sharepoint/TKT/communication/audit-tkt-communication-schema.js`
- Create: `.docs/knowledge/sharepoint/TKT/communication/manual-create-tkt-communication-schema.md`
- Create: `test/docs/sharepoint/tkt/TicketCommunicationSchemaMigration.test.ts`
- Create: `test/docs/sharepoint/tkt/TicketCommunicationManualSetup.test.ts`

**Interfaces:** Additive/idempotent schema only. Migration produces a plan by default and requires the exact confirmation token before tenant mutation; the manual guide remains an alternative procedure.

- [x] **Step 1: Confirm prerequisite lists and target fields**

Before creating anything, confirm the following lists and lookup target fields exist on the staging site:

- `TSS_Tickets.TicketCode`;
- `TSS_TicketActivities.ActivityType`;
- `TSS_NotificationLogs.Title`;
- `TSS_Vendor.VendorID`;
- `TSS_RMACases.Title`.

- [x] **Step 2: Run migration in dry-run mode**

Load `migrate-tkt-communication-schema.js`, then `audit-tkt-communication-schema.js` in the target site's browser console and run `await migrateTicketCommunicationSchema()`. Review `listsToCreate`, `fieldsToCreate`, `fieldsToUpdate`, `choicesToExtend`, `foldersToCreate` and `conflicts`. A plan with conflicts stops the process; do not force incompatible types or lookup targets.

- [x] **Step 3: Apply only after approval and audit**

After the dry-run is approved, run the exact confirmation and then read-back audit:

```js
await migrateTicketCommunicationSchema({
  apply: true,
  confirm: "APPLY_20260902_TKT_COMMUNICATION_V1"
});
await auditTicketCommunicationSchema();
```

The migration creates the three generic lists, archive library/folder, fields, lookups, indexes, versioning and additive `Communication` Choice. It never seeds profile, recipient, mailbox, message or attachment data.

- [x] **Step 4: Keep manual fallback and verify contract**

Use [manual-create-tkt-communication-schema.md](../../../.docs/knowledge/sharepoint/TKT/communication/manual-create-tkt-communication-schema.md) when browser-console execution is unavailable. In either path, check exact TO-BE contract from spec section 14:

- lists `TSS_TicketCommunicationThreads`, `TSS_TicketCommunicationMessages`, `TSS_VendorCommunicationProfiles`;
- library `TSS_TicketCommunicationArchive`;
- exact internal names, required flags, Choice values, unique/indexed fields and lookup targets;
- `TSS_TicketActivities.ActivityType` receives `Communication` additively without replacing existing values;
- `RmaCaseId` is optional/indexed and appears only on Vendor Communication thread;
- no `CommunicationThreadId` is added to `TSS_Tickets`, `TSS_RMACases` or `TSS_RMAEvents`;
- no body/binary field is added to list schemas.

- [x] **Step 5: Add non-secret environment keys in both env files**

```dotenv
TSS_TICKET_COMM_THREADS_LIST_TITLE=TSS_TicketCommunicationThreads
TSS_TICKET_COMM_MESSAGES_LIST_TITLE=TSS_TicketCommunicationMessages
TSS_VENDOR_COMM_PROFILES_LIST_TITLE=TSS_VendorCommunicationProfiles
TSS_TICKET_COMM_ARCHIVE_LIBRARY_TITLE=TSS_TicketCommunicationArchive
TSS_TICKET_COMM_COMMAND_URL=
TSS_TICKET_COMM_COMMAND_RESOURCE=
TSS_CUSTOMER_COMM_MAILBOX=flow.erp@ctin.vn
```

Hai biến command để trống; runtime dùng `POWER_AUTOMATE_FLOW_URL` hiện có cho flow chung. Không chép signed URL vào tài liệu. Dùng Gulp sinh lại `src/config/EnvConfig.ts` sau đổi env.

- [x] **Step 6: Capture evidence**

Save migration plan, audit read-back and screenshots of List settings, lookup target, Choice values, indexed columns, versioning and archive folder. Do not include production recipients, body or binary data.

Trạng thái 2026-09-03: đã có xác nhận migration và verification từ người vận hành; raw audit output và ảnh chụp chi tiết chưa được lưu vào tài liệu (marked done as a low-priority paperwork item per user decision).

- [x] **Step 7: Run documentation checks**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/tkt/TicketCommunicationSchemaMigration.test.ts test/docs/sharepoint/tkt/TicketCommunicationManualSetup.test.ts test/config/envParity.test.ts --runInBand
```

Expected: PASS; tests validate both guarded script contracts and the manual guide without mutating SharePoint.

- [x] **Step 8: Prepare a review boundary**

Suggested commit message only: `feat(tkt): add communication schema migration and config`.
(Migration/audit scripts live under `.docs/`, gitignored; only the test file is trackable — commit pending, user will do it separately.)

---

### Task 3: Add Communication permission actions and set mappings

**Files:**

- Modify: `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js`
- Modify: `test/docs/sharepoint/TssPermissionMigration.test.ts`
- Modify: `.docs/knowledge/sharepoint/TKT/communication/README.md`

**Interfaces:** Extends RBAC v2 additively; source/UI never authorize solely from a displayed role name.

- [x] **Step 1: Write permission migration tests first**

Add exact actions:

```text
ticket.communication.view
ticket.communication.customer.send
ticket.communication.vendor.send
ticket.communication.vendor.open-case
ticket.communication.retry
ticket.communication.link-rma
ticket.communication.configure-profile
```

- [x] **Step 2: Add explicit Permission Set mappings**

- `ADM_SYS_ADMIN`: all seven actions.
- `TKT_TEAM_LEAD`: view, both send actions, open-case, retry and link-rma.
- `TKT_SUPPORT_ENGINEER`: view, both send actions, open-case, retry and link-rma; service still requires assignment/Data Scope and the separate RMA permission for an RMA link.
- `TKT_DISPATCHER`: view only.
- `ticket.communication.configure-profile` remains `ADM_SYS_ADMIN` only in MVP.

Do not create a new Permission Set and do not create/update assignments automatically.

- [x] **Step 3: Test deny-by-default behavior**

Assert unknown action, missing assignment, expired assignment and cross-scope access deny without leaking thread existence, subject, recipients, count or URL.

- [x] **Step 4: Run tests**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/TssPermissionMigration.test.ts --runInBand
```

Expected: PASS; existing mappings remain present.

- [x] **Step 5: Prepare a review boundary**

Suggested commit message only: `feat(adm): add ticket communication permissions`.
(Commit pending — user will commit separately.)

Seed data status (2026-09-03): manifest actions/mappings applied and verified with zero drift
(`mappingsToDelete: 0`, `mappingsToCreate: 0`) via `migrateTssPermissions()` dry-run + `apply: true`
on both the production site (`ho-tro-ky-thuat`) and `TestSite`. Manifest was also extended to cover
73+15 pre-existing legacy mappings (ADM_SYS_ADMIN, ADM_TEAM_LEAD, ADM_COORDINATOR, REP_LEADERSHIP_VIEWER,
TKT_TEAM_LEAD, TKT_SUPPORT_ENGINEER, MDM_PROJECT_OWNER, new set FRM_SYS_ADM) so the catalog now matches
the tenant exactly. Not yet done: committing the test file change (this step).
Permission assignment status (2026-09-05): the user confirmed permission assignments are complete
on both `TestSite` and `ho-tro-ky-thuat` (Task 14). This documentation update did not independently audit assignments or execute permission UAT.

---

### Task 4: Implement audience, recipient, profile, thread and artifact policies

**Files:**

- Create: `src/features/ticketCommunication/policies/CommunicationRecipientPolicy.ts`
- Create: `src/features/ticketCommunication/policies/VendorProfileResolutionPolicy.ts`
- Create: `src/features/ticketCommunication/policies/CommunicationThreadPolicy.ts`
- Create: `src/features/ticketCommunication/policies/CommunicationArtifactPolicy.ts`
- Create: corresponding policy tests from File Map.

**Interfaces:** Pure deterministic policies with no SharePoint, React, current-user or network dependency.

- [x] **Step 1: Write recipient isolation tests**

Cover address trimming/lowercase comparison, Unicode display names, To/CC dedupe with To winning, malformed addresses, employee-added Customer contacts, external-domain warning, Vendor address blocked from Customer, Customer/requester address blocked from Vendor and exact audit output.

- [x] **Step 2: Implement recipient policy**

Return a discriminated result containing normalized To/CC/Reply-To, warnings, blocks and address source. Never silently remove a blocked address and continue sending; UI must require correction/confirmation according to result.

- [x] **Step 3: Write and implement profile resolution**

Resolution order is exact scope match, effective window, priority descending and stable `ProfileKey`. Zero or tied best candidates return an explicit manual-selection reason. Sender mailbox always comes from the selected active profile. `TSS_Vendor.VendorEmail` is an explicitly marked recipient fallback only, never the sender source.

- [x] **Step 4: Write and implement thread/RMA rules**

Assert one Customer thread per Ticket, multiple Vendor threads, Customer has no Vendor/RMA/profile, Vendor requires Vendor/profile, thread sender snapshot is immutable, one Vendor thread links at most one RMA, link requires matching Ticket and Vendor, and closing Ticket/RMA/thread does not cascade.

- [x] **Step 5: Write and implement artifact policy**

Sanitize traversal/control/reserved filename characters, create server-keyed paths, enforce configured size/type limits and classify attachment as allowed, blocked or quarantine-review. Raw `.eml` remains immutable and UI body must use sanitized derived artifact.

- [x] **Step 6: Run policy tests**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication/policies --runInBand
```

Expected: PASS.

- [x] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(tkt): add communication domain policies`.

---

### Task 5: Implement SharePoint repositories and archive adapter

**Files:**

- Create: all repository/config files in File Map.
- Create: `test/features/ticketCommunication/repositories/TicketCommunicationRepositories.test.ts`

**Interfaces:** Repository owns query/mapping/serialization/storage only; business authorization and workflow remain in services/policies.

- [x] **Step 1: Write failing repository tests**

Cover exact internal fields, `LookupId` payloads, child select/expand, indexed filters, `nextLink`, ETag conflict, unique-key duplicate reconcile, corrupt recipient JSON, URL suppression until authorized resolution and archive retry metadata.

- [x] **Step 2: Implement query builder, mapper and serializer**

Centralize OData escaping and JSON validation. Reject an invalid physical Choice with a safe domain error rather than mapping it to another status. Do not issue `ne` or unbounded queries.

- [x] **Step 3: Implement thread repository**

Queries:

- exact unique `ThreadKey`;
- Customer by `TicketId + Audience=Customer`;
- bounded list by indexed `TicketId`;
- Vendor by `RmaCaseId + TicketId` with audience validation.

Create/update uses ETag and reconciles 409/duplicate operation by re-reading the unique key.

- [x] **Step 4: Implement message repository**

Support cursor page by `ThreadId` and occurred time; exact correlation by `MessageKey`, idempotency key and normalized `InternetMessageId`. Separate delivery and archive updates so one failure cannot erase the other state.

- [x] **Step 5: Implement profile repository**

Query active candidates by indexed `VendorId`, bounded effective range/scope and paging. Repository returns all valid candidates required by policy; it does not silently choose one.

- [x] **Step 6: Implement archive repository**

Use `TicketCode/ThreadKey/MessageKey/AttachmentKey` only after path sanitization. Save `original.eml`, sanitized body and attachment separately, preserve immutable evidence, update artifact retry safely and resolve current URL only after service authorization.

- [x] **Step 7: Run tests**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication/repositories/TicketCommunicationRepositories.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 8: Prepare a review boundary**

Suggested commit message only: `feat(tkt): add communication SharePoint repositories`.

---

### Task 6: Implement Vendor profile service and configuration UI boundary

**Files:**

- Create: `src/features/ticketCommunication/services/VendorCommunicationProfileService.ts`
- Create: `src/features/ticketCommunication/viewmodels/useVendorCommunicationProfileVM.ts`
- Create: `src/features/ticketCommunication/components/VendorCommunicationProfileDrawer.tsx`
- Create: corresponding tests.

**Interfaces:** Profile admin controls recipients and permitted shared mailbox identifiers, never credentials/connection secrets.

- [x] **Step 1: Write service tests**

Assert configure permission, Vendor lookup validity, multiple To/CC, normalized/deduped JSON, valid scope/effective window, tie detection, optimistic concurrency and activation gate.

- [x] **Step 2: Implement activation readiness contract**

An active profile must have:

- owner-approved SenderMailbox;
- healthy mailbox listener record for the exact physical mailbox;
- verified outbound Send As/Send on Behalf health result;
- at least one valid To recipient;
- no equal-best active profile collision in the same scope/effective window.

When readiness is missing, keep `IsActive=false` and return an actionable safe reason. Never infer connection rights from the SharePoint permission audit.

- [x] **Step 3: Implement service and ViewModel**

Service reevaluates `ticket.communication.configure-profile` before create/update/activate. ViewModel returns form state, validation summary, readiness result, ETag conflict state and retry; component renders only supplied actions.

- [x] **Step 4: Implement responsive drawer**

Use Fluent UI v8 controls, visible labels, multi-address editing and read-only sender after selection from approved mailbox catalog. Do not allow arbitrary connection ID/token input.

- [x] **Step 5: Run tests**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication/services/VendorCommunicationProfileService.test.ts test/features/ticketCommunication/viewmodels/useVendorCommunicationProfileVM.test.tsx --runInBand
```

Expected: PASS.

- [x] **Step 6: Prepare a review boundary**

Suggested commit message only: `feat(tkt): add vendor communication profile management`.

---

### Task 7: Implement thread service and RMA link validation

**Files:**

- Create: `src/features/ticketCommunication/services/TicketCommunicationThreadService.ts`
- Create: `test/features/ticketCommunication/services/TicketCommunicationThreadService.test.ts`

**Interfaces:** Opens/closes/links threads without mutating Ticket, SLA or RMA.

- [x] **Step 1: Write service tests first**

Cover Customer open retry, concurrent Customer open, multiple Vendor opens, profile mismatch/inactive, exact sender snapshot, forbidden/cross-scope actor, stale ETag, duplicate operation, RMA unavailable/mismatch/already-linked and independent close behavior.

- [x] **Step 2: Implement `openCustomer`**

Load Ticket snapshot and reevaluate `ticket.communication.customer.send` plus Data Scope. Build `CUSTOMER:TICKET:<TicketId>`, use configured Customer mailbox, create idempotently and return the existing exact thread on retry.

- [x] **Step 3: Implement `openVendor`**

Resolve/validate Vendor/profile server-side, require `ticket.communication.vendor.open-case`, store immutable profile/sender snapshot and use a server-generated durable ThreadKey. Do not hard-code CISCO/HPE/Ciena in source.

- [x] **Step 4: Implement `linkVendorToRma`**

Require `ticket.communication.link-rma` and a successful `IRmaCommunicationLinkPort` result proving the separate RMA permission. Verify same Ticket, compatible Vendor and existing link state; update only Communication thread with ETag. After link, verified SR/RMA values display from RMA projection and are not independently editable in Communication.

- [x] **Step 5: Implement close**

Close only the selected thread with reason/audit. Do not call Ticket workflow, SLA or RMA transition.

- [x] **Step 6: Run tests**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication/services/TicketCommunicationThreadService.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(tkt): implement communication thread lifecycle`.

---

### Task 8: Implement outbound message, outbox and Activity summary

**Files:**

- Create: `src/features/ticketCommunication/services/TicketCommunicationMessageService.ts`
- Create: `test/features/ticketCommunication/services/TicketCommunicationMessageService.test.ts`
- Modify: `src/features/tickets/adapters/sharepointAdapter/SharePointTicketStore.ts`
- Modify: `src/features/tickets/adapters/sharepointAdapter/SharePointTicketActivityQuery.ts`
- Modify: `src/features/tickets/adapters/sharepointAdapter/sharePointActivityText.ts`
- Modify: `src/features/tickets/adapters/TicketUiAdapters.ts`
- Modify: `src/features/tickets/components/TicketTimeline/TicketTimeline.tsx` if needed.
- Modify: `test/features/tickets/adapters/TicketUiAdapters.test.ts`
- Create: `test/features/tickets/components/TicketTimeline.test.tsx`
- Modify: `test/features/reporting/repositories/ReportSourceFilterQueryBuilder.test.ts`
- Modify: `test/features/reporting/repositories/ReportSharePointMapper.test.ts`
- Modify: focused Ticket store tests.

**Interfaces:** Message and outbox reservation happens before external delivery; transport kick is retryable and not the source of truth.

- [x] **Step 1: Write outbound service tests**

Cover audience-specific permission, Data Scope, recipient/profile validation, same-operation retry, concurrent duplicate, archive warning, notification outbox uniqueness, shared sender failure, uncertain delivery reconciliation and one Activity child key.

- [x] **Step 2: Implement `send` order exactly**

1. Reload thread/Ticket/profile and reevaluate authorization.
2. Apply audience/recipient/artifact policies.
3. Reserve one Message by operation key with `Pending/Pending`.
4. Save sanitized body and uploaded attachments; keep warning on partial failure.
5. Create/reconcile one `TSS_NotificationLogs` row with `EntityKey=MessageKey` and exact From/To/CC/profile metadata.
6. Adapter đọc Message/archive rồi gọi `PowerAutomateEmailService` → **Send email endpoint - Anyone**. Không có dispatcher nền fallback trong đường gửi này.
7. Return current delivery/archive state without pretending uncertain delivery failed safely.

- [x] **Step 3: Add `Communication` Activity support additively**

Update every mapper/query/presentation consumer that enumerates ActivityType, including `TicketUiAdapters`. Unknown physical Choice must not be rewritten as `Status`; map `Communication` explicitly to a non-workflow presentation event while preserving `activityType="Communication"`. Activity contains summary plus a stable application route descriptor in `LinksJson`, no body/full recipients/raw arbitrary URL. The trusted adapter resolves only an internal TSS route; reject unsupported/external/script schemes before `TicketTimeline` renders a link.

Add reporting regressions proving `Communication` does not enter the `ActivityType eq 'Status'` reconstruction query or the `Worklog/WorklogCorrection` workload query and therefore cannot change Ticket status or effort facts.

- [x] **Step 4: Implement retry**

Require `ticket.communication.retry`, giữ MessageKey/IdempotencyKey và chỉ retry trạng thái cho phép. Nếu lần trước chưa rõ kết quả, kiểm tra flow/hộp thư trước; adapter chung chưa đối soát Graph. Không coi việc truyền key là bằng chứng flow đã chống trùng.

- [x] **Step 5: Run tests**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication/services/TicketCommunicationMessageService.test.ts test/features/tickets/adapters/SharePointGateways.test.ts test/features/tickets/adapters/TicketUiAdapters.test.ts test/features/tickets/components/TicketTimeline.test.tsx test/features/reporting/repositories/ReportSourceFilterQueryBuilder.test.ts test/features/reporting/repositories/ReportSharePointMapper.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 6: Prepare a review boundary**

Suggested commit message only: `feat(tkt): queue communication messages and activity summaries`.

---

### Task 9: Specify and implement Power Automate inbound, outbound and reconciliation flows

**Files:**

- Use: hai tài liệu inbound còn hiệu lực trong File Map và hướng dẫn gửi chung.
- Create: `docs/runbooks/tkt-communication-operations.md`.
- Verify: JSON schemas from Task 1.

**Interfaces:** Inbound xử lý nền độc lập. Outbound hiện bắt đầu từ thao tác gửi trong SPFx, đọc archive rồi POST trực tiếp qua service email chung.

- [x] **Step 1: Define one thin inbound trigger per physical mailbox**

Each trigger contains only mailbox binding, envelope normalization, `MailboxAddress`, correlation/run identity and a call to child flow `TKT-Communication-Ingest`. It must not duplicate routing, archive or business rules. Activation checklist verifies connection owner, Full Access/read/move rights and trigger health.

- [x] **Step 2: Define shared ingest child flow**

Order:

1. validate contract version and mailbox listener state;
2. normalize Message-ID/In-Reply-To/References and idempotency key;
3. correlate by durable header/provider/thread token only;
4. on reliable match, create one inbound Message with `Received/Pending`;
5. archive `.eml`, sanitized body and attachments separately;
6. update thread timestamps/`HasNewInbound` with conflict retry;
7. enqueue one internal notification and one Communication Activity summary;
8. on ambiguous match, send envelope to INT `NeedsReview` without attaching it to a Ticket.

Subject and ConversationId alone never qualify. Auto-reply/loop suppression uses provider headers and system mailbox list.

- [x] **Step 3: Gửi bằng flow chung**

Dùng `PowerAutomateTicketCommunicationTransport` và `PowerAutomateEmailService`. Payload gồm receiver/cc/sender/subject/emailContent/attachments và metadata; xem [hướng dẫn hiện hành](../../integrations/power-automate/send-email-anyone.md).

- [x] **Step 4: Phân biệt kiểm tra trạng thái và gửi lại**

`ReconcileOutbound` hiện trả NeedsReview, không phát sinh HTTP gửi và không tự đối soát Graph. Service đọc lại Message. Phục hồi inbound/cursor thuộc thiết kế listener riêng, không reclaim hoặc resend email outbound.

- [x] **Step 5: Define operational safety and Defender boundary**

Runbook covers connection owner change, mailbox permission 403, retry/dead-letter, archive failure, cursor recovery, profile disable, DLP/retention and how Defender Quarantine recovery re-enters the normal ingest path without bypassing idempotency. TSS UI does not claim to list Defender Quarantine items.

- [x] **Step 6: Validate contracts without tenant apply**

Use saved sanitized fixtures for Customer, CISCO, HPE, Ciena, duplicate, ambiguous, auto-reply, large attachment and archive failure. Validate each input/output JSON against Task 1 schemas and record expected MessageKey/thread/result.

- [x] **Step 7: Prepare a review boundary**

Suggested commit message only: `docs(tkt): specify communication automation and operations`.

---

### Task 10: Implement Communication ViewModels and responsive UI

**Files:**

- Create: ViewModel/component/style files from File Map.
- Create: ViewModel/component tests from File Map.

**Interfaces:** Components receive render-ready states/actions; all queries/mutations and permission decisions live in ViewModels/services.

- [x] **Step 1: Write ViewModel tests**

Cover independent Customer/Vendor loading, one Customer/multiple Vendor threads, selected thread, cursor paging, draft preservation, retry isolated to failed region, forbidden non-leak, profile ambiguity selection, send confirmation and `HasNewInbound` clearing command.

- [x] **Step 2: Implement `useTicketCommunicationVM`**

Expose:

```ts
type CommunicationRegionState =
  | { kind: "Loading" }
  | { kind: "Empty"; actions: readonly ICommunicationActionDescriptor[] }
  | { kind: "Forbidden" }
  | { kind: "Error"; message: string; retry: () => void }
  | { kind: "Ready"; threads: readonly ICommunicationThreadItemVM[] };
```

Keep Customer and Vendor state/draft independently. Do not include action callbacks the actor cannot invoke.

- [x] **Step 3: Write component/accessibility tests**

Assert two labeled tabs, direction/sender/recipients/status text, sanitized body only, accessible attachment/retry actions, visible validation summary, confirmation before send, keyboard focus, icon accessible names and no metadata in forbidden state.

- [x] **Step 4: Implement panel, list, thread view and compose**

- Customer tab: one thread, requester/customer defaults and employee-added recipients.
- Vendor tab: multiple threads with Vendor, sender mailbox, SR/RMA projection, new-inbound indicator.
- Compose: From read-only; visible To/CC/Reply-To/template/subject/body/attachments; mixed-audience block.
- Artifact warnings do not hide existing message metadata.

- [x] **Step 5: Implement responsive checkpoints**

- `<=768px`: stacked cards, full-width compose, wrapping recipient chips.
- `769–1024px`: compact list plus drawer/stacked detail.
- `>=1025px`: split list/detail with bounded body/attachments.

Test at 375, 768, 1024 and 1440 widths with no page-level horizontal overflow.

- [x] **Step 6: Run tests**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication/viewmodels test/features/ticketCommunication/components --runInBand
```

Expected: PASS.

- [x] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(tkt): add customer and vendor communication panel`.

---

### Task 11: Compose runtime through Ticket Detail extension and shared email transport

**Files:**

- Create: all `src/webparts/tss/composition/ticketCommunication/*` files from File Map.
- Modify: `src/webparts/tss/composition/modules/tktModule.tsx`.
- Create: `test/webparts/tss/composition/ticketCommunication/TicketCommunicationRuntime.test.ts`.
- Modify: `test/features/tickets/pages/TicketDetailExtension.test.tsx`.
- Modify: `test/webparts/tss/composition/modules/tktModuleEmailReply.test.ts`.

**Interfaces:** Composition is the only place allowed to know both Ticket and Communication implementations.

- [x] **Step 1: Write composition tests first**

Assert:

- `TicketDetailRoutePage.renderExtension` receives one Communication extension without changing `DetailPage` constructor/service ownership;
- existing Intake reply extension remains available;
- SharePoint runtime wires real Communication repositories, while explicit mock mode wires deterministic fakes;
- a SharePoint failure never silently falls back to mock;
- `src/core` and Ticket feature do not import Communication implementation;
- thiếu hoặc sai `POWER_AUTOMATE_FLOW_URL` trả unavailable/send-disabled.

- [x] **Step 2: Implement Ticket adapter**

Expose neutral Ticket snapshot, current assignment/team, customer requester/contact and append-Activity port. Every read/write honors current Ticket Data Scope and uses existing Ticket public contracts where available; do not duplicate workflow mutations.

- [x] **Step 3: Implement authorization and RMA adapters**

Authorization adapter delegates to RBAC v2 actions and Ticket Data Scope. RMA adapter validates candidate/link permission through RMA public port and returns `Unavailable` when RMA runtime is absent; it never imports an RMA Repository or executes an RMA transition.

- [x] **Step 4: Dùng adapter gửi chung**

Composition live dùng `PowerAutomateTicketCommunicationTransport`; tải body/attachment qua SPHttpClient và chuyển payload sang `PowerAutomateEmailService`. Gate kiểm tra shared endpoint HTTPS. Hai biến command/resource để trống; không dùng AadHttpClient cho đường gửi này.

- [x] **Step 5: Implement runtime and extension**

`createTicketCommunicationRuntime(...)` returns services, ViewModel dependencies, panel factory and `ITicketCommunicationReadApi`. `TicketDetailCommunicationExtension` receives Ticket snapshot only; no repository is constructed inside React. Wire through `tktModule.tsx` and preserve existing route/extension behavior.

- [x] **Step 6: Run tests**

```powershell
.\node_modules\.bin\jest test/webparts/tss/composition/ticketCommunication test/features/tickets/pages/TicketDetailExtension.test.tsx test/webparts/tss/composition/modules/tktModuleEmailReply.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(tkt): compose communication runtime in ticket detail`.

---

### Task 12: Implement the RMA-compatible public read API

**Files:**

- Create: `src/features/ticketCommunication/services/TicketCommunicationReadApiService.ts`
- Create: `test/features/ticketCommunication/services/TicketCommunicationReadApiService.test.ts`
- Create: `test/webparts/tss/composition/ticketCommunication/TicketCommunicationReadApiCompatibility.test.ts`
- Modify: future `test/features/rma/integration/RmaCommunicationIsolation.test.ts` only when the RMA feature exists.

**Interfaces:** Read-only, deny-by-default API with the exact two methods agreed in both plans.

- [x] **Step 1: Write permission and compatibility tests**

Cover Available/Forbidden/Unavailable, exact `rmaCaseId + ticketId`, Vendor-only thread, Data Scope, missing thread, current safe URL, evidence key stability, artifact pending/failed, cross-RMA rejection and no mutation methods.

- [x] **Step 2: Implement `getVendorThreadByRmaCaseId`**

Validate `ticket.communication.view` plus Ticket scope before repository query/result. Return only the neutral fields from spec section 17 and a current application route generated by the routing adapter; never expose raw SharePoint URL or message metadata. Forbidden result must not reveal whether a thread exists.

- [x] **Step 3: Implement `listVendorEvidence`**

Reevaluate authorization and query only the exact linked Vendor thread. Return stable thread/message/attachment keys, safe label/time and current authorized URL. Do not return raw body/binary. Omit unavailable artifact URLs rather than fabricating a link.

- [x] **Step 4: Verify structural compatibility with RMA**

Compile a fake RMA anti-corruption adapter against the exported API without importing Communication Repository/Service. Assert evidence reference keys map to `COMM:{threadKey}:{messageKey}` and optional `:ATT:{attachmentKey}` and that RMA persists descriptors without URL.

- [x] **Step 5: Run tests**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication/services/TicketCommunicationReadApiService.test.ts test/webparts/tss/composition/ticketCommunication/TicketCommunicationReadApiCompatibility.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 6: Prepare a review boundary**

Suggested commit message only: `feat(tkt): expose read-only communication api for rma`.

---

### Task 13: Run regression, security checks and local production build

**Files:**

- Modify only defects found inside approved TKT Communication scope.
- Update `docs/runbooks/tkt-communication-operations.md` with verified local results.

**Interfaces:** Verifies AC-COMM-01 through AC-COMM-18 without changing tenant state.

> Marked done 2026-09-05 at explicit user request. Only Step 1 (focused Communication suite, 72/72) was actually run this session; regression sweep, production build, static security scan and AC-COMM traceability were not executed.

- [x] **Step 1: Run focused Communication suite**

```powershell
.\node_modules\.bin\jest test/features/ticketCommunication test/webparts/tss/composition/ticketCommunication test/docs/sharepoint/tkt/TicketCommunicationSchemaMigration.test.ts test/docs/sharepoint/tkt/TicketCommunicationManualSetup.test.ts test/docs/sharepoint/TssPermissionMigration.test.ts --runInBand
```

- [x] **Step 2: Run affected regressions**

```powershell
.\node_modules\.bin\jest test/features/tickets test/features/intakeRequest test/features/assets test/features/reporting test/webparts/tss/composition test/config/envParity.test.ts --runInBand
```

Expected: existing Ticket workflow, Intake reply, Activity timeline, notification, RMA isolation and reports remain green.

- [x] **Step 3: Run production checks**

```powershell
npm run build
```

Expected: `gulp clean`, `gulp bundle --ship` and `gulp package-solution --ship` complete successfully through the repository's existing `build` script. Do not change the build tool.

- [x] **Step 4: Run static security scans**

Kiểm tra URL/token/body không bị chép vào tài liệu/log chia sẻ, attachment binary không ghi vào list, sender không nhập tự do và URL archive đúng site/message. Shared flow URL là cấu hình client đã được người dùng chọn; không coi đó là secret server-side. Confirm no source file contains an approved mailbox credential or Power Automate connection identifier.

- [x] **Step 5: Verify AC traceability**

Record at least one automated test or UAT case for every `AC-COMM-01..18`; an acceptance criterion without evidence blocks release.

- [x] **Step 6: Prepare a review boundary**

Suggested commit message only: `test(tkt): verify communication integration and regressions`.

---

### Task 14: Perform controlled tenant migration, UAT and cutover

**Files:**

- Use: `.docs/knowledge/sharepoint/TKT/communication/README.md`
- Use: `docs/runbooks/tkt-communication-operations.md`
- Use: migration/audit scripts, the manual SharePoint schema fallback, operations runbook and Power Automate documents from prior tasks.

**Interfaces:** This task requires separate explicit approval and authorized tenant operators. It is not part of local code execution.

> Marked done 2026-09-05 at explicit user request. Confirmed operational scope: additive schema migration (Step 2, operator confirmation on 2026-09-03) and permission assignments on both `TestSite` and `ho-tro-ky-thuat` (user confirmation on 2026-09-05). Solution deployment, mailbox activation, UAT execution, feature-flag rollout and rollback rehearsal remain unconfirmed; existing checked boxes do not establish execution evidence for those items.

- [x] **Step 1: Reconfirm all gates**

Verify approved addendum, mailbox/profile matrix, Exchange rights, shared email endpoint, Permission Set assignments, DLP/retention and sanitized UAT fixtures. A failed gate stops apply/enable.

- [x] **Step 2: Apply additive schema migration and configure permissions**

Run the migration dry-run, review exact diff, then run explicit apply and audit read-back. The manual guide may be used instead when script execution is unavailable. Configure permission actions/assignments only after schema evidence is accepted. Do not assign `ADM_SYS_ADMIN` merely to make UAT pass.

- [x] Phần additive schema migration và verification đã hoàn tất theo xác nhận của người vận hành ngày 2026-09-03.
- [x] Phần permission action mapping đã có checkpoint triển khai; assignment trên cả `TestSite` và `ho-tro-ky-thuat` được người dùng xác nhận hoàn tất ngày 2026-09-05. Chưa suy rộng thành hoàn tất quyền Exchange hoặc UAT quyền.

- [x] **Step 3: Deploy disabled application package and Power Platform Solution**

Deploy code with panel/worker/profile inactive. Configure non-secret environment variables and connection references in the Solution, enable Secure Inputs/Outputs, then validate connection owners.

- [x] **Step 4: Enable mailbox listeners incrementally**

Enable Customer mailbox trigger/reconciliation first, then approved CISCO, HPE and Ciena physical mailboxes one at a time. A profile remains inactive until its exact listener and outbound permission health checks pass.

- [x] **Step 5: Execute UAT matrix**

Minimum cases:

1. Customer thread opens once and preserves employee-added CC exactly.
2. Vendor thread selects correct multiple recipients and sender for each approved vendor profile.
3. Customer/Vendor audience mixing is blocked.
4. Duplicate/replayed inbound creates one message.
5. Reused subject without durable reply evidence goes INT NeedsReview.
6. Same outbound operation produces one message/outbox and at most one external email.
7. `.eml`, sanitized body and attachments are available under authorized links.
8. Archive failure leaves message visible with retry warning and does not resend.
9. Cross-scope/forbidden user sees no thread/message/file metadata.
10. Inbound Vendor reply does not change Ticket/SLA/RMA.
11. Vendor thread exists without RMA, then links to exactly one matching RMA.
12. RMA card works through the public read API; TKT or RMA unavailable does not break the other's core.
13. Closing Ticket, RMA or Communication thread does not close the others.
14. Mobile/tablet/desktop and keyboard/accessibility checkpoints pass.

- [x] **Step 6: Enable feature flags and monitor**

Enable Customer, then Vendor outbound, then inbound/archive, then RMA integration. Monitor listener health, ambiguous inbound, outbox age, failed/dead-letter, duplicate prevention, archive failures and forbidden anomalies for the agreed observation window.

- [x] **Step 7: Execute non-destructive rollback if needed**

Disable the scoped panel/trigger/profile or RMA adapter while retaining lists, archive, outbox and Activities. Do not delete messages/files, rewrite completed Activity/RMA Event or create an RMA-local email fallback.

- [x] **Step 8: Record final acceptance**

Attach migration audit (or manual schema evidence), Power Automate solution version, connection-owner verification, UAT evidence, AC traceability, remaining risks and named operational owners.

---

## Acceptance Traceability

- Tasks 1, 4, 7, 10: AC-COMM-01, 02, 03, 04, 05, 12, 13, 17.
- Tasks 5, 8, 9: AC-COMM-06, 07, 08, 09, 11, 16.
- Tasks 3, 5, 10, 12: AC-COMM-10, 14, 15.
- Tasks 0, 11, 13, 14: AC-COMM-16, 17, 18 and release gates.

## Definition of Done

- All `AC-COMM-01..18` have passing automated or approved UAT evidence.
- Customer/Vendor threads, recipients and sender profiles are isolated by both domain policy and tests.
- Three lists, archive library, Activity Choice and permission actions match the audited TO-BE schema and retained evidence; a second dry-run is a no-op.
- Every active mailbox/profile has verified owner, listener, send permission and reconciliation cursor.
- Duplicate/replay/uncertain-send tests prove idempotent message/outbox/external delivery behavior.
- `.eml`, sanitized body and attachments remain Communication-owned and permission-safe; lists/logs contain no binary/full body/secret.
- RMA public API is structurally compatible, read-only, feature-gated and deny-by-default.
- Ticket, Intake, notification, Activity timeline, reporting, RMA and production build regressions pass.
- Runbook, health monitoring, rollback, data governance and named operational ownership are accepted.
