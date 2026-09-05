# RMA Ticket–Device–SLA MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Do not run `git add`, `git commit`, `git push`, merge, rebase, or create a PR unless the user gives a separate explicit Git instruction.

**Goal:** Xây dựng RMA nội bộ liên kết Ticket, Device, lịch sử thay thế và Vendor Communication; hỗ trợ cả nhánh sửa và đổi thiết bị; giữ vòng đời Ticket/SLA/Communication độc lập với vòng đời RMA; cung cấp menu RMA riêng, phân quyền RBAC, audit, retry và giao diện responsive.

**Architecture:** Feature mới tuân theo `Page/Component → ViewModel → Service → Repository`. RMA sở hữu state machine, dữ liệu `TSS_RMACases`/`TSS_RMAEvents` và các port trung lập. Adapter tại composition root đọc Ticket/Communication, ghi Ticket Activity, thao tác MDM, kiểm tra RBAC và tạo notification; RMA không import Service/Repository nội bộ của Ticket, SLA, MDM hoặc TKT Communication. `TSS_TicketCommunicationThreads.RmaCaseId` là liên kết vật lý duy nhất; RMA chỉ đọc summary/evidence reference qua port. Replacement dùng operation log idempotent vì SharePoint không có transaction nhiều list.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, React Router 6, SharePoint REST/OData, Jest 29, `ts-jest`, `react-test-renderer`, Power Automate email gateway hiện hữu.

**Spec:** `docs/superpowers/specs/2026-08-28-rma-ticket-device-sla-mvp-design.md`

## Global Constraints

- Nguồn schema đầu tiên và bắt buộc là `.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json`; không suy đoán list title, internal field name, kiểu cột hoặc lookup target từ nhãn UI.
- RMA là hồ sơ nội bộ CTIN. Vendor/Cisco không đăng nhập hệ thống và không có Permission Assignment.
- Ticket và RMA có hai vòng đời độc lập. Ticket được Resolve/Close khi dịch vụ đã phục hồi; Replacement RMA chỉ Closed khi có `DefectiveDeviceReturnedAt` (Ngày trả Cisco). RMA không tự Resolve, Close, Cancel, Waiting hoặc InProgress Ticket.
- RMA không có port ghi SLA. Policy hiện hành chỉ tạo pause request cho `Customer` hoặc `ApprovedHold`; `WaitingReason = Vendor` không pause SLA. Nếu BA muốn cho phép pause Vendor thì phải mở change Ticket/SLA riêng, không triển khai lẫn trong RMA MVP.
- Ticket giữ nguyên `DeviceId`, `DeviceCode`, `SerialNumber` và `DeviceSnapshotJson` ban đầu. Không được cập nhật các field này từ RMA.
- Repair giữ nguyên Device và serial cũ, không tạo Device mới, không tạo `TSS_DeviceReplacements`, và Closed ngay trong operation xác nhận lắp đặt/kiểm tra đạt.
- Replacement chỉ tạo Device mới sau khi lắp đặt/kiểm tra đạt. Device mới được append vào `TSS_Projects.DeviceId`; Device cũ vẫn thuộc Project nhưng chuyển SharePoint Choice `Thay thế`; tạo đúng một lineage theo `ReplacementKey = RMA:{RmaCaseId}`.
- `NewSerialCandidate` chưa phải serial canonical. Vendor xác nhận sẽ đổi thiết bị hoặc người dùng nhập SN mới chưa được phép làm thay đổi MDM.
- Một Device chỉ có một RMA non-terminal cùng thời điểm qua unique nullable `ActiveDeviceKey = DEVICE:{OldDeviceId}`. Một Ticket có thể có nhiều RMA cho các Device khác nhau.
- Status chỉ đổi qua action nghiệp vụ; UI không có dropdown sửa Status tự do. Milestone và Status phải được cập nhật trong cùng use case.
- Mọi update case/event dùng ETag/`IF-MATCH`; không dùng `ListRepository.updateItem` với wildcard cho RMA mutation có concurrency requirement.
- Mọi operation mutation có key ổn định; retry không tạo trùng case, event, Device, Project link, lineage, Ticket Activity hoặc Notification Log.
- `TSS_RMAEvents` là timeline nghiệp vụ chính. SharePoint Version History chỉ là lớp kiểm toán kỹ thuật dự phòng.
- TKT Communication sở hữu Vendor thread, message, `.eml`, body HTML/text đã sanitize và attachment. RMA không lưu bản sao binary/body và không thêm `CommunicationThreadId` vào `TSS_RMACases`; lookup duy nhất là `TSS_TicketCommunicationThreads.RmaCaseId`.
- Nhận email hãng chỉ tạo Communication message/archive và notification. Không tự đổi RMA/Ticket/SLA hoặc tạo RMA Event; actor phải xác minh rồi gọi action RMA có permission. Evidence trong RMA chỉ là reference đã được Communication port xác minh.
- Quyền `rma.*` và `ticket.communication.*` độc lập. RMA Detail không được lộ subject, recipient, message count, URL `.eml` hoặc attachment khi Communication port trả `Forbidden`.
- Lookup read phải `$select` child field và `$expand`; lookup write dùng `FieldNameId` với ID số. `OwnerId` và `ActorId` là Lookup `TSS_Employees`, không phải Person, nên không gọi `ensureUser` cho hai field này.
- Date milestone dùng SharePoint Date Only và helper date hiện hữu; không tạo helper trùng trong `src/core`. UI hiển thị theo `Asia/Ho_Chi_Minh`, không lệch ngày do UTC.
- Không query không giới hạn, không dùng `$top >= 5000`, không dùng OData `ne` trên list lớn; paging theo opaque `nextLink`.
- `src/core` là read-only. Không sửa route core; route RMA dùng `/assets?section=rma`, detail dùng `/assets?section=rma&rmaId={id}`.
- Giữ React 17, Fluent UI v8 và ngôn ngữ giao diện hiện hữu. Không thêm dependency, state library, UI library hoặc design system mới.
- Mọi data screen có loading, error/retry và empty state. Form có visible label, lỗi tại field, validation summary, submit disabled/loading và giữ draft khi lỗi. Không dùng màu làm tín hiệu trạng thái duy nhất.
- Responsive bắt buộc tại 375, 768, 1024 và 1440 px; mobile `<=768`, tablet `769–1024`, desktop `>=1025`.
- Không xóa legacy `src/features/assets` trong task này. Chỉ ngắt mọi consumer runtime để không còn hai nguồn RMA hoạt động; cleanup vật lý là task riêng sau khi có yêu cầu xóa.
- Không sửa thuật toán của task mapping SN trong `SharePointTicketCatalogGateway`, `TicketCatalogValidationService`, `AssetSerialRepository` hoặc `DeviceLookupRepository`. `RmaMdmAdapter` phải gọi các public resolver/check hiện hữu tại composition; nếu task SN thay đổi contract sau khi conflict được giải quyết, chỉ cập nhật adapter call site, không sao chép hoặc fork thuật toán normalize/SN→Device→Project.
- Baseline kiểm tra ngày 2026-08-28 cho thấy worktree không còn conflict `UU`. Executor vẫn phải chạy lại `git status --short`; nếu phát sinh `UU` hoặc thay đổi chồng lấn thì dừng, không tự resolve/reset/ghi đè.
- Không sửa trực tiếp `src/config/EnvConfig.ts`; cập nhật `.env` và `.env.staging`, sau đó để Gulp sinh file cấu hình.
- Mọi command commit trong plan chỉ là nhãn checkpoint. Executor phải bỏ qua nếu người dùng chưa cấp quyền Git rõ ràng trong turn hiện tại.

---

## Dependency Order

1. Preflight sạch conflict.
2. SharePoint schema và RBAC manifest.
3. Environment contract.
4. Domain/policy thuần.
5. SharePoint repositories.
6. Integration ports/adapters.
7. Application services và replacement operation.
8. Access/runtime composition.
9. ViewModel/UI.
10. Ticket, route/sidebar và MDM cutover.
11. TKT Communication runtime/schema/permission dependency và RMA card/evidence integration.
12. Regression, build, runbook và UAT evidence.

Không bắt đầu UI trước khi Tasks 1–9 pass. Không bật Communication card/evidence picker trước khi task TKT Communication đã provision list/runtime/public read API và permission. RMA core vẫn phải chạy khi port trả `Unavailable`; Definition of Done cho tích hợp chỉ đạt khi dependency TKT sẵn sàng. Không chạy SharePoint migration apply trong implementation local.

---

## File Map

### Create — SharePoint and permission artifacts

- `.docs/knowledge/sharepoint/RMA/migrate-rma-schema.js` — migration additive/idempotent, dry-run mặc định, apply có confirmation, final read-back.
- `.docs/knowledge/sharepoint/RMA/README.md` — runbook dry-run/apply/verify/rollback-by-correction.
- `test/docs/sharepoint/rma/RmaSchemaMigration.test.ts` — schema, lookup, unique, versioning, attachments, guard và idempotency.

### Create — RMA domain and application

- `src/features/rma/domain/RmaTypes.ts` — status, outcome, event, consistency, case/event/read models.
- `src/features/rma/domain/RmaCommands.ts` — create/update/transition/correction/retry/query contracts.
- `src/features/rma/domain/RmaErrors.ts` — error code ổn định và safe error class.
- `src/features/rma/domain/RmaPermissions.ts` — tám action code và access snapshot contract.
- `src/features/rma/domain/RmaStatusBarModel.ts` — model trình bày status bar theo outcome/status.
- `src/features/rma/policies/RmaTransitionPolicy.ts` — transition matrix, terminal/reopen target.
- `src/features/rma/policies/RmaMilestonePolicy.ts` — required field, chronology, repair/replacement completion.
- `src/features/rma/policies/RmaEligibilityPolicy.ts` — Ticket/Project/Device eligibility, active case và scope snapshot.
- `src/features/rma/policies/RmaPermissionPolicy.ts` — permission theo action/resource, deny-by-default.
- `src/features/rma/contracts/IRmaRepositories.ts` — case/event repository và ETag/idempotency contracts.
- `src/features/rma/contracts/IRmaIntegrationPorts.ts` — Ticket, MDM, authorization, employee, recipient, notification và read-only Vendor Communication ports.
- `src/features/rma/services/RmaCaseService.ts` — prepare/create/update/assign và read facade.
- `src/features/rma/services/RmaWorkflowService.ts` — simple transitions, repair close, reject/cancel/reopen/correction/retry dispatch.
- `src/features/rma/services/RmaReplacementCoordinator.ts` — idempotent multi-list replacement operation.
- `src/features/rma/services/RmaPostCommitEffects.ts` — Ticket Activity và notification post-commit, không rollback business mutation.
- `src/features/rma/index.ts` — public API có chủ đích; không export SharePoint internals.

### Create — RMA SharePoint persistence

- `src/features/rma/repositories/sharepoint/RmaSharePointFields.ts` — list projections/select/expand/internal names.
- `src/features/rma/repositories/sharepoint/RmaSharePointMapper.ts` — SharePoint row → domain, lookup/date/ETag mapping.
- `src/features/rma/repositories/sharepoint/RmaSharePointSerializer.ts` — domain patch → lookup/date/choice payload.
- `src/features/rma/repositories/sharepoint/SharePointRmaCaseRepository.ts` — paged query, create reconcile, ETag update, unique error mapping.
- `src/features/rma/repositories/sharepoint/SharePointRmaEventRepository.ts` — append-only event, operation state retry, paging.
- `src/features/rma/repositories/sharepoint/SharePointRmaAttachmentRepository.ts` — list/ensure-upload evidence attachment theo operation key.
- `src/features/rma/repositories/mock/InMemoryRmaRepositories.ts` — deterministic mock for workbench/tests, cùng uniqueness/concurrency semantics.

### Create — RMA UI

- `src/features/rma/access/RmaAccessService.ts` — resolve UI action snapshot từ authorization port.
- `src/features/rma/access/RmaAccessContext.tsx` — loading/error/reload provider và hook.
- `src/features/rma/viewmodels/useRmaCreateVM.ts` — eligibility, prefill, form state, validation, submit/retry.
- `src/features/rma/viewmodels/useRmaListVM.ts` — search/filter/cursor paging.
- `src/features/rma/viewmodels/useRmaDetailVM.ts` — case/timeline/actions/mutation/retry và Communication summary/evidence states.
- `src/features/rma/components/TicketRmaExtension.tsx` — action trung lập gắn vào Ticket detail extension slot.
- `src/features/rma/components/RmaCreatePanel.tsx` — Fluent UI v8 panel khởi tạo/backfill.
- `src/features/rma/components/RmaStatusBar.tsx` — status/milestone accessible.
- `src/features/rma/components/RmaListPageContent.tsx` — filters, desktop table, mobile cards.
- `src/features/rma/components/RmaDetailPageContent.tsx` — header, Ticket/SLA, Device, dates, timeline, actions và card `Trao đổi với hãng`.
- `src/features/rma/components/RmaActionDialogs.tsx` — action forms/confirm/validation summary.
- `src/features/rma/pages/RmaRoutePage.tsx` — chọn list/detail theo query.
- `src/features/rma/styles/Rma.module.scss` — responsive/focus/status styles.
- `src/features/rma/styles/Rma.module.scss.ts` — generated style bridge theo convention repo.

### Create — Composition adapters/runtime

- `src/webparts/tss/composition/rma/RmaRuntime.ts` — composition contract và `createRmaRuntime`.
- `src/webparts/tss/composition/rma/RmaAuthorizationAdapter.ts` — RBAC v2 + Data Scope adapter.
- `src/webparts/tss/composition/rma/RmaTicketAdapter.ts` — Ticket read và Worklog activity idempotent.
- `src/webparts/tss/composition/rma/RmaMdmAdapter.ts` — Device/Project/SN/replacement operations.
- `src/webparts/tss/composition/rma/RmaDirectoryAdapter.ts` — Owner/vendor options và actor Employee lookup.
- `src/webparts/tss/composition/rma/RmaNotificationAdapter.ts` — recipients, NotificationLog outbox và Power Automate dispatch/retry.
- `src/webparts/tss/composition/rma/RmaVendorCommunicationAdapter.ts` — anti-corruption adapter từ TKT Communication public read API sang RMA summary/evidence port; không gửi email hoặc mutation TKT.
- `src/webparts/tss/composition/rma/RmaAssetsRoute.tsx` — query-aware `/assets` switch và RMA route guard.
- `src/webparts/tss/composition/rma/RmaAwareLayout.tsx` — query-aware title/breadcrumb và menu visibility.

### Create — tests

- `test/features/rma/domain/RmaPolicies.test.ts`
- `test/features/rma/domain/RmaStatusBarModel.test.ts`
- `test/features/rma/repositories/RmaSharePointMapping.test.ts`
- `test/features/rma/repositories/SharePointRmaCaseRepository.test.ts`
- `test/features/rma/repositories/SharePointRmaEventRepository.test.ts`
- `test/features/rma/services/RmaCaseService.test.ts`
- `test/features/rma/services/RmaPortBoundaries.test.ts`
- `test/features/rma/services/RmaWorkflowService.test.ts`
- `test/features/rma/services/RmaReplacementCoordinator.test.ts`
- `test/features/rma/services/RmaPostCommitEffects.test.ts`
- `test/features/rma/access/RmaAccessService.test.ts`
- `test/features/rma/viewmodels/useRmaCreateVM.test.tsx`
- `test/features/rma/viewmodels/useRmaListVM.test.tsx`
- `test/features/rma/viewmodels/useRmaDetailVM.test.tsx`
- `test/features/rma/components/RmaCreatePanel.test.tsx`
- `test/features/rma/components/RmaListAndDetail.test.tsx`
- `test/features/rma/components/RmaResponsiveAndAccessibility.test.tsx`
- `test/webparts/tss/composition/rma/RmaAdapters.test.ts`
- `test/webparts/tss/composition/rma/RmaComposition.test.tsx`
- `test/features/rma/integration/RmaTicketMdmIsolation.test.ts`
- `test/features/rma/integration/RmaCommunicationIsolation.test.ts`

### Modify

- `.env` — thêm hai list title RMA.
- `.env.staging` — thêm cùng hai key.
- `test/config/envParity.test.ts` — required keys/generated export checks.
- `test/__mocks__/envConfig.ts` — Jest env exports.
- `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js` — thêm 8 action và mapping đã duyệt.
- `test/docs/sharepoint/TssPermissionMigration.test.ts` — sửa require path hiện hành, baseline và RMA matrix.
- `src/webparts/tss/Tss.tsx` — tạo runtime, bọc `RmaAccessProvider`, dùng `RmaAwareLayout`.
- `src/webparts/tss/composition/useTssPageModules.tsx` — nhận/push `RmaRuntime` vào TKT và MDM module.
- `src/webparts/tss/composition/modules/tktModule.tsx` — inject Ticket RMA extension; bỏ mock operations RMA.
- `src/webparts/tss/composition/modules/mdmModule.tsx` — route switch và MDM history deep-link; bỏ legacy RMA repository.
- `src/features/tickets/pages/detailPage/DetailPage.tsx` — bỏ import/prop RMA-specific, giữ `renderExtension` trung lập.
- `src/features/tickets/pages/detailPage/TicketDetailRoutePage.tsx` — bỏ `rmaOpenActionFactory`.
- `test/features/tickets/pages/TicketDetailExtension.test.tsx` — extension-neutral và no assets import.
- `src/features/layout/sidebar/Sidebar.tsx` — menu RMA và active match có query.
- `test/features/layout/Sidebar.test.tsx` — visibility/query active state.
- `src/features/supportCatalog/pages/AssetsPage.tsx` — neutral device-RMA-history callback, bỏ legacy repository type.
- `src/features/supportCatalog/components/AssetCatalogManager.tsx` — điều hướng history, bỏ legacy modal state.
- `src/features/supportCatalog/components/AssetManager/useAssetCatalogManager.ts` — bỏ legacy hook return.
- `src/features/supportCatalog/components/AssetManager/useAssetHooks.ts` — bỏ `useRmaLogic` sau khi conflict đã được giải quyết.
- `src/features/supportCatalog/components/AssetManager/AssetListSection.tsx` — chỉ truyền history callback.
- `src/features/supportCatalog/components/AssetManager/AssetTable.tsx` — bỏ `Đổi SN`, giữ `Lịch sử RMA` khi được phép.
- `src/features/supportCatalog/components/AssetManager/AssetModals.tsx` — bỏ legacy RMA form/history modal.
- `test/features/supportCatalog/components/AssetCatalogManager.test.ts`
- `test/features/supportCatalog/components/AssetTablePermissions.test.tsx`
- `test/features/supportCatalog/pages/AssetsPage.test.ts`

---

### Task 0: Establish a safe execution baseline

**Files:** Read-only inspection only.

**Interfaces:** Produces a recorded baseline; consumes current worktree, schema snapshot and approved spec.

- [x] **Step 1: Check repository status without modifying it**

Run:

```powershell
git status --short
```

If any line begins with `UU`, stop implementation and report the exact files. Do not run checkout/reset/merge tools and do not edit the conflicted files. Baseline ngày 2026-08-28 không còn `UU`; không được dùng danh sách conflict lịch sử làm lý do bỏ qua kiểm tra thực tế.

- [x] **Step 2: Re-read the authoritative inputs**

Read completely:

```text
docs/superpowers/specs/2026-08-28-rma-ticket-device-sla-mvp-design.md
.docs/analysis/2026-08-28-int-email-intake-and-tkt-communication-analysis.md
.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json
.docs/knowledge/sharepoint/ADM/permission/tss-permission-audit-20260827170627Z.json
```

Verify schema metadata: `complete = true`, 47 lists, 0 errors; `TSS_Devices` has `SerialNumberNormalized` unique and Device Status choices `Đang hoạt động`, `Thay thế`, `Trả lại`, `Ngưng sử dụng`; vendor list is `TSS_Vendor` singular.

- [x] **Step 3: Record focused baseline tests**

Run without changing code:

```powershell
.\node_modules\.bin\jest test/config/envParity.test.ts test/docs/sharepoint/TssPermissionMigration.test.ts test/features/tickets/pages/TicketDetailExtension.test.tsx test/features/supportCatalog/pages/AssetsPage.test.ts --runInBand
.\node_modules\.bin\jest test/features/assets test/features/supportCatalog/services/AssetService.test.ts test/features/tickets/services/TicketPolicies.test.ts --runInBand
```

Record every pre-existing failure. Baseline đã quan sát ngày 2026-08-28:

- `RmaWorkflowService.test.ts` và `RmaWorkflowTimeline.test.ts` không compile vì fake repository thiếu `getAllCases`.
- `RmaCasePanel.test.ts` không compile vì component `RmaCasePanel` không tồn tại.
- `envParity.test.ts` có một failure ngoài phạm vi RMA vì assertion yêu cầu `SupportProjectRepository.ts` import trực tiếp `ENV_TSS_PROJECTS_LIST_TITLE` trong khi code dùng `SupportProjectQueryBuilder`.
- `TssPermissionMigration.test.ts` đang trỏ path obsolete `.docs/knowledge/sharepoint/migrate-tss-permissions.js`; Task 2 phải sửa thành `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js`.

Không gọi các lỗi trên là pre-existing nếu baseline thực tế đã thay đổi. Không sửa failure ngoài phạm vi RMA chỉ để làm xanh; báo rõ blocker nếu nó còn ảnh hưởng full-suite Definition of Done.

- [x] **Step 4: Prepare a review boundary**

Do not edit, stage or commit. Record that Task 0 is complete only if conflicts are gone and the baseline is captured.

---

### Task 1: Add the guarded RMA SharePoint schema migration

**Files:**

- Create: `.docs/knowledge/sharepoint/RMA/migrate-rma-schema.js`
- Create: `.docs/knowledge/sharepoint/RMA/README.md`
- Create: `test/docs/sharepoint/rma/RmaSchemaMigration.test.ts`

**Interfaces:** Produces `MIGRATION_ID`, `APPLY_CONFIRMATION`, `SCHEMA_CONTRACT`, `buildMigrationPlan`, `inspectSchema`, `applySchemaChanges`, `migrateRmaSchema`. Consumes prerequisite list metadata only; does not create business items.

- [x] **Step 1: Write the failing migration contract test**

Assert the exact boundary and guard:

```ts
const migration = require("../../../../.docs/knowledge/sharepoint/RMA/migrate-rma-schema.js");

expect(migration.MIGRATION_ID).toBe("20260828-rma-mvp-v1");
expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260828_RMA_MVP_V1");
expect(migration.SCHEMA_CONTRACT.lists.map((item: any) => item.title)).toEqual([
  "TSS_RMACases",
  "TSS_RMAEvents",
]);
expect(migration.SCHEMA_CONTRACT.additiveFields.map((item: any) => item.internalName)).toEqual([
  "RmaId",
  "NewDeviceId",
  "ReplacementKey",
]);
```

Assert prerequisite lists exactly: `TSS_Tickets`, `TSS_Customers`, `TSS_Projects`, `TSS_Devices`, `TSS_Employees`, `TSS_Vendor`, `TSS_DeviceReplacements`.

- [x] **Step 2: Run the new test and verify red**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/rma/RmaSchemaMigration.test.ts --runInBand
```

Expected: FAIL because the migration file does not exist.

- [x] **Step 3: Define the exact list contract**

Implement the schema constants from section 7 of the spec. Required choice arrays must be exact:

```js
const RMA_STATUSES = [
  "Draft",
  "SubmittedToVendor",
  "VendorProcessing",
  "GoodDeviceReceived",
  "InstalledAndVerified",
  "DefectiveDeviceReceived",
  "Closed",
  "VendorRejected",
  "Cancelled"
];
const RMA_OUTCOMES = ["Pending", "Repair", "Replacement"];
const CONSISTENCY_STATES = ["Consistent", "Pending", "Failed"];
const EVENT_PERSISTENCE_STATES = ["Pending", "Completed", "Failed"];
```

Pin the field inventory in the migration test so a low-context implementation cannot silently omit a column:

```ts
expect(caseFields.map((field: any) => field.internalName)).toEqual([
  "Title", "TicketId", "CustomerId", "ProjectId", "OldDeviceId",
  "OldSerialSnapshot", "OwnerId", "VendorId", "VendorSrNumber",
  "VendorRmaNumber", "RmaCreatedAt", "SubmittedToVendorAt",
  "VendorProcessingAt", "OutcomeType", "Status", "GoodDeviceReceivedAt",
  "NewSerialCandidate", "NewDeviceId", "CustomerInstalledAt",
  "DefectiveDeviceReceivedAt", "DefectiveDeviceReturnedAt",
  "VendorRejectedAt", "VendorRejectedReason", "CancelledAt",
  "CancelledReason", "ClosedAt", "Notes", "ActiveDeviceKey",
  "OpenOperationKey", "ConsistencyState", "PendingOperationKey",
  "LastErrorCode",
]);

expect(eventFields.map((field: any) => field.internalName)).toEqual([
  "Title", "RmaCaseId", "TicketId", "EventType", "StatusBefore",
  "StatusAfter", "ActorId", "ActorEmailSnapshot",
  "ActorDisplayNameSnapshot", "OccurredAt", "Reason", "ChangesJson",
  "EvidenceJson", "OperationKey", "PersistenceState", "AttemptCount",
  "LastErrorCode",
]);
```

Lookup targets/ShowField must be exact:

```js
const CASE_LOOKUPS = {
  TicketId: ["TSS_Tickets", "TicketCode"],
  CustomerId: ["TSS_Customers", "CustomerCode"],
  ProjectId: ["TSS_Projects", "ProjectCode"],
  OldDeviceId: ["TSS_Devices", "DeviceCode"],
  OwnerId: ["TSS_Employees", "FullName"],
  VendorId: ["TSS_Vendor", "VendorID"],
  NewDeviceId: ["TSS_Devices", "DeviceCode"]
};
const EVENT_LOOKUPS = {
  RmaCaseId: ["TSS_RMACases", "Title"],
  TicketId: ["TSS_Tickets", "TicketCode"],
  ActorId: ["TSS_Employees", "FullName"]
};
```

Required case fields are `Title`, `TicketId`, `CustomerId`, `ProjectId`, `OldDeviceId`, `OldSerialSnapshot`, `OwnerId`, `VendorId`, `RmaCreatedAt`, `OutcomeType`, `Status`, `OpenOperationKey`, `ConsistencyState`. Required event fields are `Title`, `RmaCaseId`, `TicketId`, `EventType`, `ActorEmailSnapshot`, `ActorDisplayNameSnapshot`, `OccurredAt`, `OperationKey`, `PersistenceState`, `AttemptCount`. All business milestone fields except `CancelledAt`, `ClosedAt` and event `OccurredAt` use Date Only; those three use DateTime.

`TSS_RMACases` must contain every field in spec section 7.1, including unique `Title`, unique `OpenOperationKey`, unique nullable `ActiveDeviceKey`, all indexed lookup/date/search fields, and list settings `EnableVersioning = true`, `EnableAttachments = true`.

`TSS_RMAEvents` must contain every field in section 7.2, unique `OperationKey`, versioning enabled, and completed events treated append-only by application code.

Add `RmaId`, `NewDeviceId`, `ReplacementKey` to `TSS_DeviceReplacements`. `RmaId` and `NewDeviceId` are required indexed lookups; `ReplacementKey` is required/indexed/unique. If the existing list becomes populated before apply and cannot safely accept required/unique constraints, produce a conflict and stop.

- [x] **Step 4: Implement pure inspection and planning**

Follow the established ADM migration shape. Compare list template, field type, required, indexed, unique, lookup GUID/ShowField, choice set, Date Only display format, versioning and attachments. A matching schema returns:

```js
{
  migrationId: "20260828-rma-mvp-v1",
  listsToCreate: [],
  fieldsToCreate: [],
  fieldsToUpdate: [],
  listSettingsToUpdate: [],
  conflicts: []
}
```

Do not plan renames, deletes, type conversions, choice removal, uniqueness removal or destructive data repair.

- [x] **Step 5: Implement dry-run and guarded apply**

Dry-run may issue GET only. Apply order must be:

1. Validate exact confirmation before digest/POST.
2. Create `TSS_RMACases` shell.
3. Create its scalar fields.
4. Refresh list GUID registry.
5. Create its lookup fields.
6. Create `TSS_RMAEvents` shell and fields after `TSS_RMACases` GUID exists.
7. Add three fields to `TSS_DeviceReplacements`.
8. Apply safe indexes/unique/required/list settings.
9. Re-inspect and require an empty verification plan.

Use this exact guard:

```js
if (!settings.apply) return { migrationId: MIGRATION_ID, applied: false, plan };
if (settings.confirm !== APPLY_CONFIRMATION) {
  throw createMigrationError("RMA_SCHEMA_CONFIRMATION_REQUIRED", APPLY_CONFIRMATION);
}
```

- [x] **Step 6: Expand migration safety tests**

Cover missing prerequisite, wrong lookup target, wrong Choice set, populated replacement list conflict, unique/index mismatch, Date Only mismatch, versioning/attachments disabled, dry-run GET-only, wrong confirmation before POST, ordered lookup creation, final verification and matching-schema no-op.

Run:

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/rma/RmaSchemaMigration.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 7: Write the operator runbook**

Document these exact browser-console operations:

```js
await migrateRmaSchema();
await migrateRmaSchema({
  apply: true,
  confirm: "APPLY_20260828_RMA_MVP_V1"
});
```

State explicitly that local implementation never runs apply; an authorized operator applies on the target site, saves the report, and reruns dry-run until `verificationPlan` is empty.

- [x] **Step 8: Prepare a review boundary**

Inspect only Task 1 files. Suggested commit message only: `feat(rma): add guarded SharePoint schema migration`.

---

### Task 2: Add RMA Permission Actions and approved mappings

**Files:**

- Modify: `.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js`
- Modify: `test/docs/sharepoint/TssPermissionMigration.test.ts`

**Interfaces:** Produces eight RBAC action catalog rows and exact Permission Set mappings. Does not create Permission Assignments.

- [x] **Step 1: Fix the test import and pin the current baseline**

Change the require path to:

```ts
const migration = require("../../../.docs/knowledge/sharepoint/ADM/permission/migrate-tss-permissions.js");
```

Before adding RMA, verify the runtime manifest has 73 actions, 9 managed sets and 137 managed mappings. Do not preserve the stale test assertion of 68 actions.

- [x] **Step 2: Write failing tests for the approved RMA matrix**

Use the exact action list:

```ts
const RMA_ACTIONS = [
  "rma.read",
  "rma.create",
  "rma.update",
  "rma.transition",
  "rma.assign",
  "rma.cancel",
  "rma.reopen",
  "rma.correct",
];
```

Assert:

```ts
expect(actionsOf("TKT_SUPPORT_ENGINEER")).toEqual(expect.arrayContaining([
  "rma.read", "rma.create", "rma.update", "rma.transition"
]));
expect(actionsOf("TKT_TEAM_LEAD")).toEqual(expect.arrayContaining(RMA_ACTIONS));
expect(actionsOf("TKT_DISPATCHER")).toEqual(expect.arrayContaining(["rma.read", "rma.assign"]));
expect(actionsOf("MDM_PROJECT_OWNER")).toContain("rma.read");
expect(actionsOf("MDM_Support_Engineer")).toContain("rma.read");
expect(actionsOf("REP_LEADERSHIP_VIEWER")).toContain("rma.read");
expect(actionsOf("ADM_SYS_ADMIN")).toEqual(expect.arrayContaining(RMA_ACTIONS));
expect(actionsOf("ADM_COORDINATOR")).not.toEqual(expect.arrayContaining(["rma.read"]));
```

- [x] **Step 3: Run permission tests and verify red**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/TssPermissionMigration.test.ts --runInBand
```

Expected: FAIL for absent `rma.*` and absent managed `MDM_Support_Engineer` set.

- [x] **Step 4: Extend the manifest idempotently**

Add eight action rows with category `RMA`. Add the existing live Permission Set `MDM_Support_Engineer` to the managed manifest using its audited title/description and its current 13 actions plus `rma.read`. Do not add `FRM_SYS_ADM` to the RMA matrix.

Final managed totals must be computed from the manifest and expected as:

```ts
expect(migration.MANIFEST.actions).toHaveLength(81);
expect(migration.MANIFEST.permissionSets).toHaveLength(10);
expect(mappingCount(migration.MANIFEST)).toBe(175);
```

The total 175 includes the existing 13 actions of newly managed `MDM_Support_Engineer` plus its one RMA action. Do not remove extra live mappings automatically; report them as current planner behavior does.

- [x] **Step 5: Test no-op, missing mapping and aliases**

Update fixtures from the manifest rather than duplicating arrays. Assert matching state plans zero writes, deleting one RMA mapping plans exactly one mapping, duplicate action validation fails, and aliases only receive canonical actions when the alias set already exists.

- [x] **Step 6: Run permission tests**

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/TssPermissionMigration.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 7: Do not apply permissions locally**

Record that the migration helper changed only. UAT/go-live requires an authorized operator to dry-run, apply and rerun the full permission audit. No Permission Assignment is created by code.

- [x] **Step 8: Prepare a review boundary**

Suggested commit message only: `feat(rma): add RBAC action catalog and permission mappings`.

---

### Task 3: Add RMA environment configuration

**Files:**

- Modify: `.env`
- Modify: `.env.staging`
- Modify: `test/config/envParity.test.ts`
- Modify: `test/__mocks__/envConfig.ts`

**Interfaces:** Produces `ENV_TSS_RMA_CASES_LIST_TITLE` and `ENV_TSS_RMA_EVENTS_LIST_TITLE` through the existing generated config pipeline.

- [x] **Step 1: Write failing parity assertions**

Add both keys to required-list arrays and generated export checks:

```ts
expect(parsedEnv.TSS_RMA_CASES_LIST_TITLE).toBe("TSS_RMACases");
expect(parsedEnv.TSS_RMA_EVENTS_LIST_TITLE).toBe("TSS_RMAEvents");
expect(generatedSource).toContain("ENV_TSS_RMA_CASES_LIST_TITLE");
expect(generatedSource).toContain("ENV_TSS_RMA_EVENTS_LIST_TITLE");
```

- [x] **Step 2: Run parity test and verify red**

```powershell
.\node_modules\.bin\jest test/config/envParity.test.ts --runInBand
```

- [x] **Step 3: Add values to both environments**

```dotenv
TSS_RMA_CASES_LIST_TITLE=TSS_RMACases
TSS_RMA_EVENTS_LIST_TITLE=TSS_RMAEvents
```

Keep `TSS_DEVICE_REPLACEMENTS_LIST_TITLE=TSS_DeviceReplacements`. Keep `TSS_ASSET_RMA_CASES_LIST_TITLE` in the obsolete-key deny list; do not revive it.

- [x] **Step 4: Update Jest env mock**

```ts
export const ENV_TSS_RMA_CASES_LIST_TITLE = "TSS_RMACases";
export const ENV_TSS_RMA_EVENTS_LIST_TITLE = "TSS_RMAEvents";
```

- [x] **Step 5: Regenerate through the normal Gulp path**

Run the lightest existing Gulp/config generation command used by the repository. Do not hand-edit `src/config/EnvConfig.ts`. Then rerun:

```powershell
.\node_modules\.bin\jest test/config/envParity.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 6: Prepare a review boundary**

Suggested commit message only: `chore(rma): configure SharePoint list titles`.

---

### Task 4: Define RMA domain contracts and pure policies

**Files:**

- Create: `src/features/rma/domain/RmaTypes.ts`
- Create: `src/features/rma/domain/RmaCommands.ts`
- Create: `src/features/rma/domain/RmaErrors.ts`
- Create: `src/features/rma/domain/RmaPermissions.ts`
- Create: `src/features/rma/domain/RmaStatusBarModel.ts`
- Create: `src/features/rma/policies/RmaTransitionPolicy.ts`
- Create: `src/features/rma/policies/RmaMilestonePolicy.ts`
- Create: `src/features/rma/policies/RmaEligibilityPolicy.ts`
- Create: `src/features/rma/policies/RmaPermissionPolicy.ts`
- Create: `test/features/rma/domain/RmaPolicies.test.ts`
- Create: `test/features/rma/domain/RmaStatusBarModel.test.ts`

**Interfaces:** Produces all stable domain types/policies; consumes no React, SharePoint, Ticket, SLA or MDM implementation.

- [x] **Step 1: Write failing tests for constants and transition matrix**

Pin the domain values:

```ts
export const RMA_STATUSES = [
  "Draft", "SubmittedToVendor", "VendorProcessing", "GoodDeviceReceived",
  "InstalledAndVerified", "DefectiveDeviceReceived", "Closed",
  "VendorRejected", "Cancelled",
] as const;

export const RMA_OUTCOMES = ["Pending", "Repair", "Replacement"] as const;
export const RMA_CONSISTENCY_STATES = ["Consistent", "Pending", "Failed"] as const;
```

Test every allowed edge and at least one rejected edge from every source status. Explicitly reject `Draft → Closed`, `Repair → DefectiveDeviceReceived`, Replacement Closed without return date, and any ordinary transition from a terminal state.

- [x] **Step 2: Write failing milestone/date tests**

Cover:

- no future date;
- non-decreasing chronology;
- equal-day milestones accepted;
- Repair forbids a different new serial;
- Replacement requires normalized new serial at Good Device Received;
- Repair closes after install/verify;
- Replacement remains open after install/verify and closes only after defective return;
- future milestone blank is valid;
- backfill beyond Draft requires correction permission and reason.

- [x] **Step 3: Write failing eligibility and active-key tests**

Allowed Ticket statuses are exactly `Assigned`, `InProgress`, `Waiting`, `Resolved`, `PendingApproval`. Reject `New`, `Triage`, `Closed`, `Cancelled`. Require Customer, Project, project membership, serial and no active case. Device preselection may differ from Ticket Device only when the chosen Device still belongs to the same Project; this must not mutate Ticket.

- [x] **Step 4: Write failing permission tests**

Use exact action codes:

```ts
export const RMA_PERMISSION_ACTION_CODES = {
  read: "rma.read",
  create: "rma.create",
  update: "rma.update",
  transition: "rma.transition",
  assign: "rma.assign",
  cancel: "rma.cancel",
  reopen: "rma.reopen",
  correct: "rma.correct",
} as const;
```

Policy must deny missing/unknown decisions. UI capability flags are derived from policy, never from role names.

- [x] **Step 5: Run domain tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/domain/RmaPolicies.test.ts test/features/rma/domain/RmaStatusBarModel.test.ts --runInBand
```

- [x] **Step 6: Implement the case/event/read contracts**

`IRmaCase` must contain IDs plus display snapshots, all milestone dates, `version`, `activeDeviceKey`, operation/consistency fields and `modifiedAt`. Keep date-only values as canonical `YYYY-MM-DD` strings in domain; convert to `Date` only at UI formatting boundary.

Use a stable error class:

```ts
export class RmaDomainError extends Error {
  public constructor(
    public readonly code: RmaErrorCode,
    message: string,
    public readonly context?: Readonly<Record<string, string | number>>,
  ) {
    super(message);
    this.name = "RmaDomainError";
    Object.setPrototypeOf(this, RmaDomainError.prototype);
  }
}
```

Include all error codes in spec section 17; never store raw SharePoint body in `context`.

- [x] **Step 7: Implement deterministic identity helpers**

```ts
export const buildActiveDeviceKey = (deviceId: number): string => `DEVICE:${deviceId}`;
export const buildReplacementKey = (rmaId: number): string => `RMA:${rmaId}`;
export const buildEventOperationKey = (rootOperationKey: string, eventType: RmaEventType): string =>
  `${rootOperationKey}:${eventType}`;
export const buildRmaCode = (date: string, openOperationKey: string): string => {
  const compact = openOperationKey.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase();
  return `RMA-${date.replace(/-/g, "")}-${compact}`;
};
```

Reject an operation key that cannot supply eight alphanumeric characters instead of generating a second random key inside the service.

One command may emit multiple domain events, so it must derive a different stable child key per event type. For example Repair completion uses `{root}:InstallationVerified` and `{root}:Closed`; retry reuses both keys.

- [x] **Step 8: Implement policies and status bar projection**

Status bar outputs `{ key, label, iconName, state, date }`, where state is `completed | current | pending | terminal`. Repair, Replacement and Pending have separate step arrays. Rejected/Cancelled return a terminal branch with reason and do not mark future milestones completed.

- [x] **Step 9: Rerun domain tests**

```powershell
.\node_modules\.bin\jest test/features/rma/domain/RmaPolicies.test.ts test/features/rma/domain/RmaStatusBarModel.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 10: Prepare a review boundary**

Suggested commit message only: `feat(rma): define domain state machine and policies`.

---

### Task 5: Define repositories and SharePoint mapping

**Files:**

- Create: `src/features/rma/contracts/IRmaRepositories.ts`
- Create: `src/features/rma/repositories/sharepoint/RmaSharePointFields.ts`
- Create: `src/features/rma/repositories/sharepoint/RmaSharePointMapper.ts`
- Create: `src/features/rma/repositories/sharepoint/RmaSharePointSerializer.ts`
- Create: `src/features/rma/repositories/sharepoint/SharePointRmaCaseRepository.ts`
- Create: `src/features/rma/repositories/sharepoint/SharePointRmaEventRepository.ts`
- Create: `src/features/rma/repositories/sharepoint/SharePointRmaAttachmentRepository.ts`
- Create: `src/features/rma/repositories/mock/InMemoryRmaRepositories.ts`
- Create: `test/features/rma/repositories/RmaSharePointMapping.test.ts`
- Create: `test/features/rma/repositories/SharePointRmaCaseRepository.test.ts`
- Create: `test/features/rma/repositories/SharePointRmaEventRepository.test.ts`

**Interfaces:** Produces durable case/event persistence with paging, unique reconciliation, ETag and append-only semantics.

- [x] **Step 1: Write repository interfaces before adapters**

Use exact method boundaries:

```ts
export interface IRmaCaseRepository {
  getById(id: number): Promise<IRmaCase | undefined>;
  getByOpenOperationKey(key: string): Promise<IRmaCase | undefined>;
  getActiveByDeviceId(deviceId: number): Promise<IRmaCase | undefined>;
  create(input: IRmaCaseCreateRecord): Promise<IRmaCase>;
  update(id: number, patch: IRmaCasePatch, expectedVersion: string): Promise<IRmaCase>;
  listPage(query: IRmaListQuery): Promise<IRmaPage<IRmaCaseListItem>>;
}

export interface IRmaEventRepository {
  getByOperationKey(operationKey: string): Promise<IRmaEvent | undefined>;
  begin(input: IRmaEventCreateRecord): Promise<{ event: IRmaEvent; created: boolean }>;
  markCompleted(id: number, expectedVersion: string): Promise<IRmaEvent>;
  markFailed(id: number, expectedVersion: string, errorCode: string): Promise<IRmaEvent>;
  listPage(rmaCaseId: number, nextLink?: string, pageSize?: number): Promise<IRmaPage<IRmaEvent>>;
}

export interface IRmaAttachmentRepository {
  list(rmaCaseId: number): Promise<readonly IRmaEvidenceAttachment[]>;
  ensureUpload(input: {
    readonly rmaCaseId: number;
    readonly operationKey: string;
    readonly fileName: string;
    readonly content: Blob | ArrayBuffer;
  }): Promise<IRmaEvidenceAttachment>;
}
```

- [x] **Step 2: Write failing mapping tests**

Assert lookup reads include child properties and expands:

```ts
expect(RMA_CASE_SELECT).toEqual(expect.arrayContaining([
  "TicketId/Id", "TicketId/TicketCode",
  "CustomerId/Id", "CustomerId/CustomerCode",
  "ProjectId/Id", "ProjectId/ProjectCode",
  "OldDeviceId/Id", "OldDeviceId/DeviceCode",
  "OwnerId/Id", "OwnerId/FullName", "OwnerId/Title",
  "VendorId/Id", "VendorId/VendorID", "VendorId/VendorName",
  "NewDeviceId/Id", "NewDeviceId/DeviceCode",
]));
expect(RMA_CASE_EXPAND).toEqual([
  "TicketId", "CustomerId", "ProjectId", "OldDeviceId", "OwnerId", "VendorId", "NewDeviceId"
]);
```

Assert serializer writes `TicketIdId`, `CustomerIdId`, `ProjectIdId`, `OldDeviceIdId`, `OwnerIdId`, `VendorIdId`, optional `NewDeviceIdId`; it must never write expanded objects.

- [x] **Step 3: Write failing ETag/idempotency tests**

Cover opaque `__metadata.etag`/`@odata.etag`, required expected version, HTTP 412 mapped to `RMA_CONCURRENT_UPDATE`, create retry reconciliation by `OpenOperationKey`, duplicate `ActiveDeviceKey` mapped to `RMA_ACTIVE_CASE_EXISTS`, and duplicate `OperationKey` reconciliation.

- [x] **Step 4: Run repository tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/repositories --runInBand
```

- [x] **Step 5: Implement mapping and date-only serialization**

Reuse `toSharePointDateOnly` and `formatSharePointDateToISO` from `@core/helper/dateHelper`. A value such as `2026-09-11` must round-trip as `2026-09-11` in Asia/Ho_Chi_Minh regardless of browser UTC offset.

Map `OwnerId.FullName || OwnerId.Title`; map Device status separately in the MDM adapter, not in case mapper.

- [x] **Step 6: Implement SharePoint case reads and paging**

Page size defaults to 50 and caps at 200. First request uses indexed filters; later pages call `getItemsByUrl(nextLink)` without reconstructing the cursor. Search builds an OR across `Title`, `VendorSrNumber`, `VendorRmaNumber`, `OldSerialSnapshot`, `NewSerialCandidate`; exact numeric Ticket filter uses `TicketIdId`.

Never issue `Status ne 'Closed'`. Active lookup must filter exact key:

```ts
filter: `ActiveDeviceKey eq 'DEVICE:${deviceId}'`
```

- [x] **Step 7: Implement create reconciliation and ETag update**

Like `SharePointTicketStore`, create uses a no-retry POST followed by reconciliation; do not let network retry create duplicates. Implement a private ETag merge using `IF-MATCH: expectedVersion`. Map 412 and known unique-value SharePoint failures to domain errors.

- [x] **Step 8: Implement append-only event repository**

`begin` finds exact OperationKey first, creates Pending if absent, and reconciles after ambiguous create failure. Once event state is Completed, repository rejects any update except reading. Pending/Failed may only update `PersistenceState`, `AttemptCount`, `LastErrorCode`.

- [x] **Step 9: Implement idempotent evidence attachments**

Store evidence on the `TSS_RMACases` item. Sanitize the visible filename and prefix the stored name with a stable short operation fragment, for example `a1b2c3d4_vendor-response.pdf`. On retry, list current attachments first and reuse an exact stored filename instead of uploading twice. Return only file name, safe absolute URL, size and unique ID; never serialize binary content into `EvidenceJson`. Event `EvidenceJson` records the returned metadata.

- [x] **Step 10: Implement deterministic in-memory repositories**

Mocks must enforce OpenOperationKey, ActiveDeviceKey and OperationKey uniqueness and a monotonically changing version such as `W/\"1\"`, `W/\"2\"`. This prevents unit tests from passing with weaker semantics than production.

- [x] **Step 11: Rerun repository tests**

```powershell
.\node_modules\.bin\jest test/features/rma/repositories --runInBand
```

Expected: PASS.

- [x] **Step 12: Prepare a review boundary**

Suggested commit message only: `feat(rma): add idempotent SharePoint repositories`.

---

### Task 6: Define neutral integration ports

**Files:**

- Create: `src/features/rma/contracts/IRmaIntegrationPorts.ts`
- Create: `test/features/rma/services/RmaPortBoundaries.test.ts`

**Interfaces:** Produces neutral ports. These contracts are the only cross-module knowledge visible to RMA services.

- [x] **Step 1: Write the port-boundary test**

Scan `src/features/rma` service/policy/domain files and fail if they import from `@features/tickets`, `@features/supportSla`, `@features/supportCatalog`, `@features/assets`, or `@features/supportAccess`.

- [x] **Step 2: Define Ticket and activity ports**

```ts
export interface IRmaTicketSnapshot {
  readonly id: number;
  readonly code: string;
  readonly status: string;
  readonly waitingReason?: string;
  readonly customerId: number;
  readonly customerCode?: string;
  readonly projectId: number;
  readonly projectCode?: string;
  readonly deviceId?: number;
  readonly serialNumber?: string;
  readonly assignedTeamKey?: string;
  readonly regionKey?: string;
  readonly createdByEmail?: string;
  readonly primaryAssigneeEmail?: string;
  readonly primaryAssigneeName?: string;
  readonly participantEmails: readonly string[];
  readonly slaState?: string;
  readonly slaDeadline?: string;
}

export interface IRmaTicketPort {
  getById(ticketId: number): Promise<IRmaTicketSnapshot | undefined>;
  appendActivity(input: IRmaTicketActivityInput): Promise<void>;
}
```

Do not add `updateStatus`, `pauseSla`, `resumeSla`, `resolve` or `close` methods.

- [x] **Step 3: Define MDM ports**

Include methods to get Device/Project, list active eligible Devices in Project, list Vendor options, normalize/check serial, ensure replacement Device by deterministic code, ensure Project lookup membership, ensure old Device is Replaced, ensure lineage by ReplacementKey, and resolve SN to Device→Project→Customer for verification.

Every `ensure*` method returns `{ value, created | changed }` and must be idempotent. Do not expose `AssetService.replaceSerial`.

- [x] **Step 4: Define authorization/directory/notification ports**

```ts
export interface IRmaAuthorizationPort {
  evaluate(actorEmail: string, action: RmaPermissionActionCode, resource: IRmaAuthorizationResource): Promise<boolean>;
  evaluateMany(actorEmail: string, actions: readonly RmaPermissionActionCode[], resource: IRmaAuthorizationResource): Promise<Readonly<Record<RmaPermissionActionCode, boolean>>>;
}

export interface IRmaEmployeeDirectoryPort {
  findByEmail(email: string): Promise<IRmaEmployeeOption | undefined>;
  getById(id: number): Promise<IRmaEmployeeOption | undefined>;
  listActive(): Promise<readonly IRmaEmployeeOption[]>;
}

export interface IRmaNotificationPort {
  enqueue(input: IRmaNotificationIntent): Promise<{ id: number; created: boolean }>;
  dispatch(ids: readonly number[]): Promise<{ sent: number; failed: number }>;
}
```

Recipient resolution may be a separate `IRmaRecipientPort`; it must support Owner, old Owner, actor and eligible Team Leads.

- [x] **Step 5: Define the read-only Vendor Communication port**

Add these exact neutral types to `IRmaIntegrationPorts.ts`:

```ts
export interface IRmaVendorCommunicationSummary {
  readonly threadKey: string;
  readonly ticketId: number;
  readonly rmaCaseId: number;
  readonly vendorId?: number;
  readonly status: "Draft" | "Active" | "Closed" | "Error";
  readonly lastMessageAt?: string;
  readonly lastInboundAt?: string;
  readonly lastOutboundAt?: string;
  readonly hasNewInbound: boolean;
  readonly openThreadUrl: string;
}

export interface IRmaCommunicationEvidenceReference {
  readonly referenceKey: string;
  readonly source: "TicketCommunication";
  readonly threadKey: string;
  readonly messageKey: string;
  readonly attachmentKey?: string;
  readonly label: string;
  readonly occurredAt: string;
}

export interface IRmaCommunicationEvidenceCandidate extends IRmaCommunicationEvidenceReference {
  readonly url: string;
}

export type IRmaCommunicationAccessResult =
  | { readonly state: "Available"; readonly summary?: IRmaVendorCommunicationSummary }
  | { readonly state: "Forbidden" | "Unavailable" };

export interface IRmaVendorCommunicationPort {
  getLinkedThread(input: { rmaCaseId: number; ticketId: number; actorEmail: string }): Promise<IRmaCommunicationAccessResult>;
  listEvidenceCandidates(input: { rmaCaseId: number; ticketId: number; actorEmail: string }): Promise<readonly IRmaCommunicationEvidenceCandidate[]>;
  resolveEvidence(input: { rmaCaseId: number; ticketId: number; actorEmail: string; referenceKeys: readonly string[] }): Promise<readonly IRmaCommunicationEvidenceReference[]>;
}
```

The port has no send/reply/archive/delete method and no RMA/Ticket/SLA mutation. Add compile-time test doubles for `Available`, `Forbidden` and `Unavailable`; assert RMA domain/service source contains no import from the TKT Communication implementation.

- [x] **Step 6: Run the boundary test**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaPortBoundaries.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 7: Prepare a review boundary**

Suggested commit message only: `feat(rma): define integration ports`.

---

### Task 7: Implement create, read, update and assign use cases

**Files:**

- Create: `src/features/rma/services/RmaCaseService.ts`
- Create: `test/features/rma/services/RmaCaseService.test.ts`

**Interfaces:** Consumes repositories, Ticket/MDM/auth/directory ports and policies; produces create context, idempotent case creation, scoped reads and ordinary field updates.

- [x] **Step 1: Write create-context tests**

Test prefill order:

1. Ticket Customer/Project are read-only snapshots.
2. Device preselects Ticket Device if it belongs to Project and is Operating.
3. Picker contains only Operating devices in Project without active RMA.
4. Owner prefills Ticket primary assignee if mapped to active `TSS_Employees`; otherwise current actor employee.
5. Vendor prefills selected Device vendor.
6. Ineligible Ticket returns specific disabled reason, not a generic error.

- [x] **Step 2: Write idempotent create tests**

Use a fixed command:

```ts
const command: IRmaCreateCommand = {
  actor: { email: "engineer@ctin.vn", displayName: "Kỹ sư A" },
  ticketId: 42,
  oldDeviceId: 501,
  ownerId: 17,
  vendorId: 7,
  rmaCreatedAt: "2026-08-28",
  outcomeType: "Pending",
  openOperationKey: "b8c3b732-e93b-4b06-9f6a-92db150c02c5",
};
```

Calling `create` twice must return the same ID and leave one case, one Created event and one Ticket Activity intent. Concurrent create for the same Device with different operation keys must return `RMA_ACTIVE_CASE_EXISTS` and existing RMA ID in safe context.

- [x] **Step 3: Write scope and mutation tests**

Test `rma.read` on list/detail, `rma.update` for SR/vendor RMA/notes, `rma.assign` for Owner change, and deny-by-default. OwnerChanged must record old/new IDs and later notify both owners. Scope snapshot correction is not accepted by ordinary update.

- [x] **Step 4: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaCaseService.test.ts --runInBand
```

- [x] **Step 5: Implement `prepareCreate`**

Load Ticket, Project/Device candidates, active RMA keys, owners and vendors. Run authorization against resource keys from Ticket snapshot. Return a structured result with `eligible`, `disabledReason`, read-only source fields, options and defaults. Do not throw for ordinary disabled eligibility; reserve exceptions for unavailable dependencies.

- [x] **Step 6: Implement idempotent create**

Algorithm:

1. Find `OpenOperationKey`; return existing if found and readable.
2. Read Ticket/Device/Project immediately before mutation.
3. Assert `rma.create`, Ticket status/scope, Project membership, serial and no active case.
4. Create case in `ConsistencyState = Pending`, `Status = Draft`, deterministic Title, normalized serial snapshot and active key.
5. Begin Created event with `OperationKey = RMA:OPEN:{OpenOperationKey}`.
6. Mark event Completed.
7. Update case to `ConsistencyState = Consistent` with current ETag.
8. Invoke post-commit effects; notification/activity failure becomes warning/retry state, not a second case.

- [x] **Step 7: Implement ordinary update and assignment**

Ordinary update whitelist: `VendorSrNumber`, `VendorRmaNumber`, `Notes`. Owner uses a separate command and `rma.assign`. Before every write, reload case, re-evaluate permission/scope, require expectedVersion and write Updated/OwnerChanged event with before/after JSON.

- [x] **Step 8: Implement scoped reads**

List queries may fetch candidate rows page-by-page, but must filter out rows outside effective scope before exposing them. Do not report `totalCount` as global when rows were scope-filtered client-side; return cursor and visible page semantics explicitly.

- [x] **Step 9: Rerun tests**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaCaseService.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 10: Prepare a review boundary**

Suggested commit message only: `feat(rma): implement case creation and scoped updates`.

---

### Task 8: Implement workflow transitions, repair completion and terminal actions

**Files:**

- Create: `src/features/rma/services/RmaWorkflowService.ts`
- Create: `test/features/rma/services/RmaWorkflowService.test.ts`

**Interfaces:** Produces action-driven workflow mutations except the replacement finalize saga delegated to Task 9.

- [x] **Step 1: Write tests for every action**

Cover:

- submit to vendor;
- vendor processing;
- good device received;
- Repair installation verified + Closed in one operation;
- defective device received;
- defective device returned + Replacement Closed in one operation;
- vendor rejected;
- CTIN cancelled;
- reopen;
- correction/backfill;
- retry Pending/Failed operation.

For every action test permission, invalid source state, missing required data, future/out-of-order date, stale ETag and retry idempotency.

For `communicationReferenceKeys`, use an `IRmaVendorCommunicationPort` fake and assert the service re-resolves references immediately before `begin` event. Authorized descriptors without file URL are serialized into `EvidenceJson`; unknown/cross-RMA/forbidden references fail with `RMA_COMMUNICATION_REFERENCE_INVALID` before case/event mutation. Email arrival alone never invokes this service or creates an event.

- [x] **Step 2: Write Ticket/SLA isolation tests**

Use a Ticket port exposing only `getById` and `appendActivity`. Assert each RMA action leaves the Ticket snapshot untouched. There must be no SLA mock or SLA invocation in the test fixture.

- [x] **Step 3: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaWorkflowService.test.ts --runInBand
```

- [x] **Step 4: Implement common operation wrapper**

The wrapper must:

1. Reload case and require expectedVersion.
2. Re-evaluate permission/resource scope.
3. Validate transition and milestone policy.
4. Resolve optional Communication `referenceKey` values through `IRmaVendorCommunicationPort.resolveEvidence`; accept only returned descriptors, never persist a Communication file URL and never trust client URL/label.
5. Ensure optional RMA-local evidence attachments by stable operation-prefixed filename and collect safe metadata; do not copy Communication `.eml`/body/binary.
6. `begin` event by unique operation key with combined `EvidenceJson` descriptors/metadata.
7. If Completed, return current case without a second mutation.
8. If Pending/Failed, execute idempotent mutation.
9. Update case with ETag.
10. Mark event Completed.
11. Run post-commit effects.
12. On failure, mark event/case Failed with safe code and rethrow domain error.

- [x] **Step 5: Implement simple transitions**

Use exact mapping:

```ts
const SIMPLE_TRANSITIONS = {
  submitToVendor: ["Draft", "SubmittedToVendor", "SubmittedToVendor"],
  startVendorProcessing: ["SubmittedToVendor", "VendorProcessing", "VendorProcessingStarted"],
  receiveGoodDevice: ["VendorProcessing", "GoodDeviceReceived", "GoodDeviceReceived"],
  receiveDefectiveDevice: ["InstalledAndVerified", "DefectiveDeviceReceived", "DefectiveDeviceReceived"],
} as const;
```

Submit requires at least SR or vendor RMA number. Start processing requires evidence or note. Receive good device requires outcome; Replacement requires new serial; Repair requires no different serial.

- [x] **Step 6: Implement Repair completion**

Within one root operation: validate old serial, ensure event `{root}:InstallationVerified`, set `CustomerInstalledAt`, set Status `Closed`, `ClosedAt`, clear ActiveDeviceKey, then ensure event `{root}:Closed`. Both child events are idempotent and carry the same correlation ID but different unique OperationKeys. Do not call MDM replacement methods and do not require defect receive/return dates. If retry observes the case already Closed but one child event/activity is missing, reconcile the missing child effect without applying a second case mutation.

- [x] **Step 7: Implement reject/cancel**

VendorRejected requires timestamp, reason and optional evidence; Cancelled requires confirmation reason and `rma.cancel`. Both clear ActiveDeviceKey and never mutate Ticket. Preserve `StatusBefore` so reopen can derive the last non-terminal status.

Replacement return completion follows the same two-child-event rule: ensure `{root}:DefectiveDeviceReturned`, update `DefectiveDeviceReturnedAt`, Status `Closed`, `ClosedAt` and clear ActiveDeviceKey only after NewDevice/lineage/milestones exist, then ensure `{root}:Closed`. Ngày trả Cisco closes the RMA only.

- [x] **Step 8: Implement reopen and correction**

Reopen requires `rma.reopen`, reason, allowed target and reclaims `DEVICE:{OldDeviceId}`. If another active RMA owns it, return `RMA_REOPEN_DEVICE_BUSY`.

Correction requires `rma.correct`, reason and before/after JSON. It creates a new Correction event and never edits completed events. If correcting old Device on an active case, check Project membership and active-key uniqueness before changing both snapshot and key. Never silently alter Ticket scope.

- [x] **Step 9: Implement backfill as sequential actions**

Backfill command does not write Status directly. It executes the same transition methods in chronology order under one parent correlation ID, with deterministic child operation keys. If a child fails, retain completed prior events and expose the failed child for retry.

- [x] **Step 10: Rerun workflow tests**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaWorkflowService.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 11: Prepare a review boundary**

Suggested commit message only: `feat(rma): implement action-driven workflow`.

---

### Task 9: Implement idempotent replacement finalization

**Files:**

- Create: `src/features/rma/services/RmaReplacementCoordinator.ts`
- Create: `test/features/rma/services/RmaReplacementCoordinator.test.ts`

**Interfaces:** Consumes MDM ensure methods, case/event repositories and policies; produces `InstalledAndVerified` with one canonical Device and lineage.

- [x] **Step 1: Write the happy-path test**

Given a Replacement case at GoodDeviceReceived, verify exact order and result:

```text
begin Pending event {root}:ReplacementFinalized
reload case/ticket/project/old Device
normalize and check new serial
ensure DeviceCode RMA-{RmaCaseId}
ensure new Device in Project.DeviceId
ensure lineage ReplacementKey RMA:{RmaCaseId}
ensure old Device status Thay thế
update RMA NewDeviceId + InstalledAndVerified + Consistent
complete ReplacementFinalized event
ensure completed event {root}:InstallationVerified
append each missing Ticket Activity by its event key
```

Assert Project retains old ID and appends new ID exactly once. Assert Ticket Device/serial are unchanged.

- [x] **Step 2: Write fault-injection retry tests**

Inject failure after each side effect: new Device create, Project append, lineage create, old status update, RMA update, event complete and Ticket Activity. Retry with the same operation key must end with one Device, one Project link, one lineage, one completed event and one Ticket Activity.

- [x] **Step 3: Write duplicate/conflict tests**

Cover duplicate SN, deterministic DeviceCode occupied by incompatible data, lineage key occupied by different Device, old Device no longer in Project, stale case ETag and retry while another operation key is Pending.

- [x] **Step 4: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaReplacementCoordinator.test.ts --runInBand
```

- [x] **Step 5: Implement the saga exactly**

Do not use rollback deletes. Each step reads current state and either reuses an exact compatible artifact or creates/updates it once. Set case `ConsistencyState = Pending` and `PendingOperationKey` before external MDM mutation. If a step fails, set `Failed`, retain key/error and allow retry. `ReplacementFinalized` is the Pending operation-log event; `InstallationVerified` is a second completed timeline event derived from the same root command. Never reuse one unique OperationKey for both event rows.

New Device payload must be:

```ts
{
  deviceCode: `RMA-${rma.id}`,
  deviceName: oldDevice.deviceName,
  serialNumber: normalizedNewSerial,
  partNumber: oldDevice.partNumber,
  installationLocation: oldDevice.installationLocation,
  vendorId: rma.vendorId,
  status: "Operating",
  warrantyStartAt: undefined,
  warrantyEndAt: undefined,
}
```

Adapter maps `Operating` to SharePoint `Đang hoạt động`. Do not copy support dates automatically.

- [x] **Step 6: Enforce lineage mapping**

Create `TSS_DeviceReplacements` with:

```ts
{
  RmaIdId: rma.id,
  OldDeviceIdId: rma.oldDeviceId,
  NewDeviceIdId: newDevice.id,
  NewSerial: newDevice.serialNumber,
  ReplacementAt: rma.customerInstalledAt,
  RmaCaseNo: rma.vendorRmaNumber || rma.code,
  TicketIdId: rma.ticketId,
  ReceiveDate: rma.goodDeviceReceivedAt,
  RMACreatedDate: rma.rmaCreatedAt,
  OwnerId: rma.ownerId,
  ReplacementKey: `RMA:${rma.id}`,
}
```

The actual existing internal field is `Owner`, so SharePoint serializer writes `OwnerId`; do not invent `OwnerIdId`.

- [x] **Step 7: Verify SN reverse lookup**

After completion, call the shared MDM resolver for the new SN and assert Device ID, Project ID and Customer ID equal the RMA snapshots. Treat mismatch as `RMA_OPERATION_FAILED`; do not report success before this verification.

- [x] **Step 8: Rerun replacement tests**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaReplacementCoordinator.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 9: Prepare a review boundary**

Suggested commit message only: `feat(rma): finalize replacement idempotently`.

---

### Task 10: Implement Ticket Activity and notification post-commit effects

**Files:**

- Create: `src/features/rma/services/RmaPostCommitEffects.ts`
- Create: `src/webparts/tss/composition/rma/RmaTicketAdapter.ts`
- Create: `src/webparts/tss/composition/rma/RmaNotificationAdapter.ts`
- Create: `src/webparts/tss/composition/rma/RmaDirectoryAdapter.ts`
- Create: `test/features/rma/services/RmaPostCommitEffects.test.ts`
- Create: `test/webparts/tss/composition/rma/RmaAdapters.test.ts`

**Interfaces:** Produces idempotent Worklog activity and recipient-specific NotificationLog rows. Business mutation remains committed if post-commit delivery fails.

- [x] **Step 1: Write Ticket Activity adapter tests**

Assert it delegates to existing `SharePointTicketStore.appendActivity` using:

```ts
{
  ticketId: rma.ticketId,
  type: "Worklog",
  actorId: event.actorEmailSnapshot,
  occurredAt: new Date(event.occurredAt),
  content: `[RMA] ${rma.code} - ${event.eventType} - ${event.statusAfter || rma.status}`,
  linksJson: JSON.stringify([{ url: `${appPageUrl}#/assets?section=rma&rmaId=${rma.id}`, label: rma.code }]),
  idempotencyKey: `RMA:${rma.id}:${event.operationKey}:TICKET`,
  persistenceState: "Completed",
}
```

`appPageUrl` is the absolute current SharePoint page URL with its existing hash removed, so the stored link uses `https:` and survives the Ticket activity URL safety filter. Do not store a relative `#/assets...` link. Do not add a new `ActivityType` Choice.

- [x] **Step 2: Write notification tests**

Events/recipients:

- Created: current Owner.
- OwnerChanged: old and new Owner, deduplicated by normalized email.
- GoodDeviceReceived: current Owner.
- VendorRejected: current Owner plus eligible `TKT_TEAM_LEAD` recipients in resource scope.
- OperationFailed: current Owner plus actor.

Key is exactly `RMA:{RmaCaseId}:{OperationKey}:NOTIFY:{normalizedRecipientEmail}`.

- [x] **Step 3: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaPostCommitEffects.test.ts test/webparts/tss/composition/rma/RmaAdapters.test.ts --runInBand
```

- [x] **Step 4: Implement Ticket adapter**

Map `ITicketReadModel` to the neutral snapshot and expose only get/append. Preserve SLA state/deadline as read-only display values. Do not expose Ticket command service.

- [x] **Step 5: Implement recipient resolution**

Resolve Owner through `TSS_Employees`. For Team Leads, read active assignments whose Permission Set is `TKT_TEAM_LEAD`; expand direct User principals and active SupportTeam `Leader` members, then re-evaluate `rma.read` against the RMA resource. Ignore M365Group as an email recipient unless a verified mail address exists; record a safe warning rather than guessing an address.

- [x] **Step 6: Implement NotificationLog outbox**

Read existing by unique key before add. Required payload:

```ts
{
  Title: `RMA-${rma.id}-${event.eventType}`,
  TicketIdId: rma.ticketId,
  ProjectIdId: rma.projectId,
  EntityKey: `RMA:${rma.id}`,
  IdempotencyKey: key,
  SourceModule: "RMA",
  Channel: "Email",
  Status: "Pending",
  RetryCount: 0,
  MaxRetries: 3,
  RecipientsJson: JSON.stringify([recipient]),
}
```

Do not write unsupported `ActionType` or `Target` Choice values.

- [x] **Step 7: Implement dispatch/retry**

Use `PowerAutomateEmailService` from composition. Pass idempotencyKey and notificationLogId. Update Sent/SentAt on success; Failed/RetryCount/LastError/NextAttemptAt on failure. Do not store stack traces, webhook URLs or tokens. A sent row is never resent.

- [x] **Step 8: Implement post-commit behavior**

Ticket Activity and notification failures return a warning and keep retry information. They do not rollback case/Device/lineage. If core business event is not Completed, do not enqueue notifications.

- [x] **Step 9: Rerun tests**

```powershell
.\node_modules\.bin\jest test/features/rma/services/RmaPostCommitEffects.test.ts test/webparts/tss/composition/rma/RmaAdapters.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 10: Prepare a review boundary**

Suggested commit message only: `feat(rma): link ticket activity and notifications`.

---

### Task 11: Implement MDM, authorization and Vendor Communication adapters plus runtime composition

**Files:**

- Create: `src/webparts/tss/composition/rma/RmaAuthorizationAdapter.ts`
- Create: `src/webparts/tss/composition/rma/RmaMdmAdapter.ts`
- Create: `src/webparts/tss/composition/rma/RmaVendorCommunicationAdapter.ts`
- Create: `src/webparts/tss/composition/rma/RmaRuntime.ts`
- Create: `src/features/rma/access/RmaAccessService.ts`
- Create: `src/features/rma/access/RmaAccessContext.tsx`
- Create: `test/features/rma/access/RmaAccessService.test.ts`
- Create: `test/features/rma/integration/RmaCommunicationIsolation.test.ts`
- Modify: `src/features/rma/index.ts`

**Interfaces:** Produces real SharePoint runtime and deterministic mock runtime; production RMA never uses `operationsRuntime.openRma`. Communication is exposed only through `IRmaVendorCommunicationPort`; the adapter consumes the TKT public read API and never imports its Repository or mutates email/thread state.

- [x] **Step 1: Write authorization tests**

Build `IAuthorizationPrincipalContext` from normalized email and active support-team memberships. `AuthorizationService.evaluateActions` determines grants; `AuthorizationPolicy.isResourceAllowed` evaluates Project/Customer/Region/Own/Assigned/Participating scope. Site admin fallback applies only according to existing RBAC service behavior; it must not bypass RMA business rules.

- [x] **Step 2: Write MDM adapter tests**

Assert exact SharePoint fields from current schema:

- Device serial `SerialNumberNormalized`.
- Device vendor write `VendorIdId`.
- Project multi-lookup write `DeviceIdId: { results: [...] }`.
- Old status write `Status: "Thay thế"`.
- Vendor list `TSS_Vendor`.
- Replacement owner write `OwnerId` because field internal name is `Owner`.

Assert `ensureProjectContainsDevice` preserves all existing Device IDs and appends once.

- [x] **Step 3: Write Vendor Communication adapter/isolation tests**

Use a structural composition dependency with these required methods from the TKT public read API:

```ts
interface ITicketCommunicationReadApi {
  getVendorThreadByRmaCaseId(input: { rmaCaseId: number; ticketId: number; actorEmail: string }): Promise<
    | { state: "Available"; thread?: { threadKey: string; ticketId: number; rmaCaseId: number; vendorId?: number; status: "Draft" | "Active" | "Closed" | "Error"; lastMessageAt?: string; lastInboundAt?: string; lastOutboundAt?: string; hasNewInbound: boolean; openThreadUrl: string } }
    | { state: "Forbidden" | "Unavailable" }
  >;
  listVendorEvidence(input: { rmaCaseId: number; ticketId: number; actorEmail: string }): Promise<readonly { threadKey: string; messageKey: string; attachmentKey?: string; label: string; occurredAt: string; url: string }[]>;
}
```

Assert:

- missing API returns `Unavailable` and an empty evidence list without failing RMA case/timeline load;
- `Forbidden` returns no subject, recipient, message count, `.eml` URL or attachment URL;
- the adapter queries by both `rmaCaseId` and `ticketId` and rejects mismatched results;
- evidence keys are deterministic: `COMM:{threadKey}:{messageKey}` or `COMM:{threadKey}:{messageKey}:ATT:{attachmentKey}`;
- `resolveEvidence` intersects requested keys with the current authorized candidate set and rejects unknown, cross-RMA or arbitrary URL input with `RMA_COMMUNICATION_REFERENCE_INVALID`;
- the RMA feature tree has no import from TKT Communication implementation and the adapter has no send/reply/archive/delete method.

- [x] **Step 4: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/access/RmaAccessService.test.ts test/webparts/tss/composition/rma/RmaAdapters.test.ts test/features/rma/integration/RmaCommunicationIsolation.test.ts --runInBand
```

- [x] **Step 5: Implement authorization adapter**

Use the RBAC v2 repositories and `AuthorizationService`, not `ISupportAccess`/`SupportAction`. Evaluate resource fields with Project/Customer codes and actor ownership/assignment snapshots. Cache only within a short-lived access snapshot; service mutations reevaluate immediately before write.

- [x] **Step 6: Implement MDM adapter with ETag-safe writes**

Read Device/Project with child lookups and ETag. Delegate duplicate checking to the current public Asset serial contract and reverse verification to `SharePointTicketCatalogGateway.resolveDeviceBySerial`; do not implement a second normalizer/resolver. Create Device by deterministic DeviceCode, reconcile ambiguous create, then update Project and old Device with their ETags. Do not call current `AssetService.replaceSerial`, because it updates one existing Device instead of preserving old/new records.

- [x] **Step 7: Implement Vendor Communication anti-corruption adapter**

The adapter receives `ITicketCommunicationReadApi | undefined` from composition. When undefined, return `Unavailable`; do not query SharePoint with guessed list/internal field names. Delegate permission/Data Scope enforcement to the TKT public API and pass the normalized current actor email on every call. Validate returned `ticketId`/`rmaCaseId`, map only the neutral fields from Task 6, create deterministic reference keys and resolve evidence by re-reading the authorized candidate list. `listEvidenceCandidates` may return the current authorized URL for UI use; `resolveEvidence` strips URL before returning descriptors for `EvidenceJson`. Never return raw body/binary or copy `.eml`/attachment into RMA storage.

- [x] **Step 8: Implement access service/provider**

Provider state is `{ isLoading, error, access, reload }`. Access snapshot has `can(action)` and `hasAnyAccess`. On failure it denies all actions and logs only normalized user email plus safe message.

- [x] **Step 9: Compose `RmaRuntime`**

`createRmaRuntime(context, currentUser, isSharePointLive, ticketCommunicationReadApi?)` returns repositories, adapters, access service, case service, workflow service and replacement coordinator. SharePoint mode constructs real dependencies. Mock mode uses in-memory RMA repositories and deterministic neutral ports. Missing Communication API creates an explicit unavailable read adapter; it does not switch RMA to mock or create a local conversation fallback. Never select mock mode merely because a SharePoint list call failed.

- [x] **Step 10: Export only public contracts/UI**

`src/features/rma/index.ts` exports types, runtime-facing service interfaces, provider/hook and components/pages. Do not export raw SharePoint row interfaces or internal field constants.

- [x] **Step 11: Rerun tests**

```powershell
.\node_modules\.bin\jest test/features/rma/access/RmaAccessService.test.ts test/webparts/tss/composition/rma/RmaAdapters.test.ts test/features/rma/integration/RmaCommunicationIsolation.test.ts --runInBand
```

Expected: PASS.

- [x] **Step 12: Prepare a review boundary**

Suggested commit message only: `feat(rma): compose authorization MDM and communication adapters`.

---

### Task 12: Implement RMA ViewModels

**Files:**

- Create: `src/features/rma/viewmodels/useRmaCreateVM.ts`
- Create: `src/features/rma/viewmodels/useRmaListVM.ts`
- Create: `src/features/rma/viewmodels/useRmaDetailVM.ts`
- Create: `test/features/rma/viewmodels/useRmaCreateVM.test.tsx`
- Create: `test/features/rma/viewmodels/useRmaListVM.test.tsx`
- Create: `test/features/rma/viewmodels/useRmaDetailVM.test.tsx`

**Interfaces:** Produces render-ready state/actions; Components do not calculate RBAC/workflow.

- [x] **Step 1: Write create VM tests**

Cover loading, retryable error, eligible/disabled state, prefill, device change updates vendor/serial, field errors, validation summary, submit lock, draft preservation, idempotency key stability across retry and panel reset only after success.

- [x] **Step 2: Write list VM tests**

Cover debounced search input, explicit Apply filters, cursor next/previous stack, reset filters, stale request cancellation, empty page and safe retry. Search term and filters must not mutate the opaque nextLink.

- [x] **Step 3: Write detail VM and Communication state tests**

Cover case/timeline parallel load, action capabilities from service, dialog draft, mutation loading, stale ETag conflict preserving input, consistency alert, same-key retry and navigation link models.

Also cover `communicationState` as `loading | available | empty | forbidden | unavailable`:

- case/timeline still render for `forbidden` and `unavailable`;
- `forbidden` exposes no summary, subject, recipient or file URL;
- `available` exposes only Task 6 summary and safe `openThreadUrl`;
- retry reloads only the Communication read without discarding RMA action drafts;
- evidence candidates load lazily when an action dialog opens, and selected `referenceKey` values remain stable across validation/network retry;
- closing/reloading the Communication card never changes RMA/Ticket/SLA state.

- [x] **Step 4: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/viewmodels --runInBand
```

- [x] **Step 5: Implement create VM**

Generate `openOperationKey` once when opening a new form. Do not regenerate on validation failure/network retry. Local validation runs before service; service errors map by stable error code to Vietnamese messages. Backfill mode is visible only with `rma.correct` and requires reason.

- [x] **Step 6: Implement list VM**

Use page size 50 desktop and 20 mobile only if UI requests it; never fetch all. Store cursor history rather than numeric page assumptions. Expose `items`, `state`, `hasNext`, `hasPrevious`, `filters`, `apply`, `reset`, `next`, `previous`, `retry`.

- [x] **Step 7: Implement detail VM**

Expose action descriptors with key, Vietnamese label, icon, disabled reason, confirmation requirement and submit handler. Component receives only valid actions for current permission/state. Reload after mutation to get new ETag; do not synthesize version client-side.

Load Communication summary after the RMA case passes `rma.read`, using the current actor email and the case `id`/`ticketId`. Map `Forbidden` and `Unavailable` to non-leaking UI states. Evidence picker submits only selected `referenceKey` values; the Service calls `resolveEvidence` immediately before mutation and serializes descriptors without URL into `EvidenceJson`. Timeline links are recreated from current authorized candidates, never from stored client URL. Do not accept client-provided URL/label as authoritative and do not block unrelated RMA actions when Communication is unavailable.

- [x] **Step 8: Rerun ViewModel tests**

```powershell
.\node_modules\.bin\jest test/features/rma/viewmodels --runInBand
```

Expected: PASS.

- [x] **Step 9: Prepare a review boundary**

Suggested commit message only: `feat(rma): add create list and detail view models`.

---

### Task 13: Add Ticket RMA action and create panel

**Files:**

- Create: `src/features/rma/components/TicketRmaExtension.tsx`
- Create: `src/features/rma/components/RmaCreatePanel.tsx`
- Create: `test/features/rma/components/RmaCreatePanel.test.tsx`
- Modify: `src/features/tickets/pages/detailPage/DetailPage.tsx`
- Modify: `src/features/tickets/pages/detailPage/TicketDetailRoutePage.tsx`
- Modify: `src/webparts/tss/composition/modules/tktModule.tsx`
- Modify: `test/features/tickets/pages/TicketDetailExtension.test.tsx`

**Interfaces:** Ticket remains feature-neutral; composition injects RMA through existing `renderExtension`.

- [x] **Step 1: Write neutral Ticket extension regression test**

Assert Ticket Detail renders an arbitrary `renderExtension(ticket)` and source no longer imports `@features/assets`, `RmaCaseOpenForm`, `IRmaOpenActions` or accepts `rmaOpenActionFactory`.

- [x] **Step 2: Write create panel tests**

Fields and behavior:

- Ticket/Customer/Project read-only.
- Owner, Vendor, RMA date, old Device/SN required.
- SR and vendor RMA optional in Draft.
- Outcome Pending/Repair/Replacement.
- future milestone fields blank by default.
- Replacement new SN requirement appears with corresponding milestone.
- validation summary links/focuses invalid fields.
- submit disabled/loading; close confirmation when dirty.
- success exposes link to RMA detail.

- [x] **Step 3: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaCreatePanel.test.tsx test/features/tickets/pages/TicketDetailExtension.test.tsx --runInBand
```

- [x] **Step 4: Remove legacy Ticket-specific RMA wiring**

Delete the assets import/props from `DetailPage` and `TicketDetailRoutePage`, preserving the generic extension. In `tktModule`, remove `IAsset`, `mdm.assets`, `platform.operationsRuntime.openRma` and `rmaOpenActionFactory` usage.

- [x] **Step 5: Compose both Ticket extensions**

Use one neutral render slot:

```tsx
renderExtension={(ticket) => (
  <>
    <TicketIntakeEmailReplyExtension ticket={ticket} runtime={emailReplyRuntime} />
    <TicketRmaExtension ticketId={ticket.id} runtime={rmaRuntime} />
  </>
)}
```

RMA extension hides the action when no `rma.create`; shows disabled with a specific reason when authorized but ineligible.

- [x] **Step 6: Implement Fluent UI v8 panel**

Use visible labels, DatePicker/date-only conversion, Dropdown/ComboBox for lookups, MessageBar validation summary, PrimaryButton submit and DefaultButton cancel. Do not define a component inside another component. Keep user values after service error.

- [x] **Step 7: Add Ticket/SLA explanatory text**

Panel may state: “Tạo RMA không tự chuyển Ticket sang Waiting và không tự tạm dừng SLA.” Do not add controls that mutate Ticket/SLA.

- [x] **Step 8: Rerun tests**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaCreatePanel.test.tsx test/features/tickets/pages/TicketDetailExtension.test.tsx --runInBand
```

Expected: PASS.

- [x] **Step 9: Prepare a review boundary**

Suggested commit message only: `feat(rma): open RMA from ticket detail`.

---

### Task 14: Build RMA list, detail, status bar and action dialogs

**Files:**

- Create: `src/features/rma/components/RmaStatusBar.tsx`
- Create: `src/features/rma/components/RmaListPageContent.tsx`
- Create: `src/features/rma/components/RmaDetailPageContent.tsx`
- Create: `src/features/rma/components/RmaActionDialogs.tsx`
- Create: `src/features/rma/pages/RmaRoutePage.tsx`
- Create: `src/features/rma/styles/Rma.module.scss`
- Create: `src/features/rma/styles/Rma.module.scss.ts`
- Create: `test/features/rma/components/RmaListAndDetail.test.tsx`
- Create: `test/features/rma/components/RmaResponsiveAndAccessibility.test.tsx`

**Interfaces:** Produces complete RMA workspace using ViewModels only.

- [x] **Step 1: Write list/detail rendering tests**

List desktop columns: RMA code, SR/vendor RMA, Ticket, Customer/Project, Owner, old SN, new SN, outcome, status, next step, open days, Modified. Mobile cards show the same critical identity/status. Filters match spec section 14.3.

Detail sections: header/actions, status bar, vendor, Ticket/SLA read-only card, devices, milestones, notes/evidence, timeline, consistency/retry alert and card `Trao đổi với hãng`.

Communication card assertions:

- loading uses the existing data-state pattern;
- empty states that no Vendor thread is linked;
- forbidden states that the actor cannot view communication without exposing metadata;
- unavailable provides a retry action and does not replace the RMA page error state;
- available shows thread status, last inbound/outbound time, new-response indicator and safe link; it does not render raw `.eml` or unsanitized HTML.

- [x] **Step 2: Write status bar accessibility tests**

Every step has text and icon plus `aria-current="step"` for current step. Rejected/Cancelled display reason. Color is decorative only. Repair displays install verification before Closed even though both occur in one operation.

- [x] **Step 3: Write action-dialog tests**

Each consequential action has confirmation and required reason/evidence/date fields according to policy. There is no status dropdown. Date forms show chronology error before submit. Stale ETag message offers Reload while preserving draft. Evidence picker shows only authorized candidates from the VM, submits `referenceKey` values rather than URLs and preserves selection across retry.

- [x] **Step 4: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaListAndDetail.test.tsx test/features/rma/components/RmaResponsiveAndAccessibility.test.tsx --runInBand
```

- [x] **Step 5: Implement list states and filters**

Use existing `PageState`, `DataTable`/card conventions and Fluent UI v8 controls. The list must not infer full total from one cursor page. Search/filter Apply resets cursor stack.

- [x] **Step 6: Implement detail and action dialogs**

Render only action descriptors supplied by VM. Ticket/SLA card includes link to Ticket and status/waiting reason/deadline, never a pause/resume button. Device card keeps old and replacement devices separate. Communication card consumes only VM states/summary and opens the TKT-provided safe URL; it never constructs SharePoint field names, queries TKT repositories or exposes a send/reply action from RMA.

- [x] **Step 7: Implement responsive styles**

At 375/768: one-column form/detail, cards, wrapping actions, vertical or horizontally scrollable labeled status bar; Communication card link/evidence rows wrap without horizontal page overflow. At 1024: compact table/two-column sections. At 1440: full table/multi-column detail. Use visible `:focus-visible` outlines.

- [x] **Step 8: Generate/verify SCSS bridge**

Use the repository’s normal SCSS generation/build convention; do not hand-invent a CSS-in-JS system.

- [x] **Step 9: Rerun UI tests**

```powershell
.\node_modules\.bin\jest test/features/rma/components/RmaListAndDetail.test.tsx test/features/rma/components/RmaResponsiveAndAccessibility.test.tsx --runInBand
```

Expected: PASS.

- [x] **Step 10: Prepare a review boundary**

Suggested commit message only: `feat(rma): add operational list and detail UI`.

---

### Task 15: Add query route, separate menu and permission-aware layout

**Files:**

- Create: `src/webparts/tss/composition/rma/RmaAssetsRoute.tsx`
- Create: `src/webparts/tss/composition/rma/RmaAwareLayout.tsx`
- Modify: `src/webparts/tss/Tss.tsx`
- Modify: `src/webparts/tss/composition/useTssPageModules.tsx`
- Modify: `src/webparts/tss/composition/modules/mdmModule.tsx`
- Modify: `src/features/layout/sidebar/Sidebar.tsx`
- Create/Modify: `test/webparts/tss/composition/rma/RmaComposition.test.tsx`
- Modify: `test/features/layout/Sidebar.test.tsx`

**Interfaces:** Reuses core `/assets` route while exposing a separate permission-aware RMA menu and detail deep links.

- [x] **Step 1: Write routing tests**

Assert:

- `/assets` renders existing Assets page.
- `/assets?section=rma` renders RMA list.
- `/assets?section=rma&rmaId=12` renders RMA detail 12.
- invalid `rmaId` renders safe error with link back to list.
- `deviceId` filters RMA history.
- actor without `rma.read` receives AccessDenied and does not see menu.

- [x] **Step 2: Write sidebar active-state tests**

Add item:

```ts
{
  id: "rma",
  title: "RMA",
  icon: "Repair",
  iconFilled: "Repair",
  path: "/assets?section=rma"
}
```

`/assets` activates Thiết bị; `/assets?section=rma` and detail query activate RMA, not Thiết bị.

- [x] **Step 3: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/webparts/tss/composition/rma/RmaComposition.test.tsx test/features/layout/Sidebar.test.tsx --runInBand
```

- [x] **Step 4: Implement query-aware assets route**

`RmaAssetsRoute` reads `useSearchParams`. When `section !== "rma"`, render the original MDM gate/page unchanged. For RMA, use `rma.read` gate and `RmaRoutePage`. Do not edit `src/core/config/tssRoutes`.

- [x] **Step 5: Thread one runtime through composition**

Create `rmaRuntime` once in `Tss.tsx`, pass it to `useTssPageModules`, then into TKT and MDM module hooks. Wrap routed app with `RmaAccessProvider` using that runtime’s access service.

- [x] **Step 6: Implement query-aware layout/menu visibility**

`RmaAwareLayout` consumes access context. Before access resolves, hide RMA menu to avoid flashing unauthorized navigation. When query is RMA, clone route presentation only at composition level with title `RMA`; do not mutate route catalog/core. Pass `hiddenSidebarItems={["rma"]}` when no read grant.

- [x] **Step 7: Fix non-child query matching**

In Sidebar, compute `currentLocation = pathname + search`. For an item whose path contains `?`, match exact query base and preserve active state when extra query parameters such as `rmaId` or `deviceId` exist with `section=rma`. Parse search params rather than relying on arbitrary parameter order.

- [x] **Step 8: Rerun route/sidebar tests**

```powershell
.\node_modules\.bin\jest test/webparts/tss/composition/rma/RmaComposition.test.tsx test/features/layout/Sidebar.test.tsx --runInBand
```

Expected: PASS.

- [x] **Step 9: Prepare a review boundary**

Suggested commit message only: `feat(rma): add separate menu and query route`.

---

### Task 16: Cut MDM over to RMA history links and isolate legacy RMA

**Files:**

- Modify: `src/features/supportCatalog/pages/AssetsPage.tsx`
- Modify: `src/features/supportCatalog/components/AssetCatalogManager.tsx`
- Modify: `src/features/supportCatalog/components/AssetManager/useAssetCatalogManager.ts`
- Modify: `src/features/supportCatalog/components/AssetManager/useAssetHooks.ts`
- Modify: `src/features/supportCatalog/components/AssetManager/AssetListSection.tsx`
- Modify: `src/features/supportCatalog/components/AssetManager/AssetTable.tsx`
- Modify: `src/features/supportCatalog/components/AssetManager/AssetModals.tsx`
- Modify: `src/webparts/tss/composition/modules/mdmModule.tsx`
- Modify: `test/features/supportCatalog/components/AssetCatalogManager.test.ts`
- Modify: `test/features/supportCatalog/components/AssetTablePermissions.test.tsx`
- Modify: `test/features/supportCatalog/pages/AssetsPage.test.ts`
- Modify: `test/features/assets/services/RmaWorkflowService.test.ts`
- Modify: `test/features/assets/services/RmaWorkflowTimeline.test.ts`
- Modify: `test/features/assets/components/RmaCasePanel.test.ts`
- Create: `test/features/rma/integration/RmaTicketMdmIsolation.test.ts`

**Interfaces:** MDM exposes neutral history navigation only; RMA operations remain in RMA workspace/Ticket entry point.

- [x] **Step 1: Recheck conflict state before touching MDM**

```powershell
git status --short src/features/supportCatalog
```

If `useAssetHooks.ts` or any target is `UU`, stop. Read the resolved diff before editing so the SN mapping task is preserved.

- [x] **Step 2: Write MDM behavior tests**

Assert:

- no `Đổi SN` action;
- `Lịch sử RMA` appears only when neutral `canViewRmaHistory` is true;
- clicking navigates to `/assets?section=rma&deviceId={id}`;
- Operating default picker/list behavior still excludes Replaced where it did before;
- user may deliberately filter status Replaced for history;
- asset edit/import/project actions remain unchanged.

- [x] **Step 3: Write source-isolation regression test**

Scan production consumers and reject:

```ts
const forbidden = [
  "@features/assets",
  "../../assets",
  "operationsRuntime.openRma",
  "AssetRmaRepository",
  "RmaCaseOpenForm",
  "RmaReplacementModal",
];
```

Scope the scan to Ticket pages/composition, MDM pages/components/composition and new RMA feature. Do not fail on the intentionally retained legacy source directory itself.

- [x] **Step 4: Run tests and verify red**

```powershell
.\node_modules\.bin\jest test/features/supportCatalog/components/AssetCatalogManager.test.ts test/features/supportCatalog/components/AssetTablePermissions.test.tsx test/features/supportCatalog/pages/AssetsPage.test.ts test/features/rma/integration/RmaTicketMdmIsolation.test.ts --runInBand
```

- [x] **Step 5: Replace legacy props with neutral navigation props**

Use props such as:

```ts
export interface IDeviceRmaHistoryNavigation {
  readonly canView: boolean;
  open(deviceId: number): void;
}
```

SupportCatalog must not import RMA models/repositories. Composition builds the callback with React Router navigation and RMA access.

- [x] **Step 6: Remove legacy modal state from active MDM code**

Remove `rmaRepository`, `useRmaLogic`, old form/history state, submit handler and legacy RMA sections in `AssetModals`. Keep unrelated import/edit modals and existing worktree changes intact.

- [x] **Step 7: Preserve old Device visibility semantics**

Do not remove old Device from Project and do not change the SN resolver in this UI task. Replacement coordinator already marks old Device `Thay thế`; default active selection excludes it, while explicit history/status filters can show it.

- [x] **Step 8: Repair stale legacy RMA test contracts**

- Add `getAllCases` to fake repositories in the two workflow tests so they satisfy the current interface.
- Replace the stale `RmaCasePanel` import/assertion with a read-only rendering test for the existing `RmaSidePanel`, or another existing legacy component with equivalent retained responsibility. Do not recreate a deleted/missing production component only to satisfy the stale test.
- These tests protect the retained legacy source only; they must not re-enable any production consumer.

- [x] **Step 9: Rerun MDM/isolation and retained legacy tests**

```powershell
.\node_modules\.bin\jest test/features/supportCatalog/components/AssetCatalogManager.test.ts test/features/supportCatalog/components/AssetTablePermissions.test.tsx test/features/supportCatalog/pages/AssetsPage.test.ts test/features/rma/integration/RmaTicketMdmIsolation.test.ts test/features/assets --runInBand
```

Expected: PASS.

- [x] **Step 10: Verify no runtime legacy consumers**

```powershell
rg -n "@features/assets|\.\./\.\./assets|operationsRuntime\.openRma|AssetRmaRepository|RmaCaseOpenForm|RmaReplacementModal" src/features/tickets src/features/supportCatalog src/webparts/tss/composition
```

Expected: no active RMA consumer matches. Do not delete `src/features/assets`.

- [x] **Step 11: Prepare a review boundary**

Suggested commit message only: `refactor(rma): cut MDM and Ticket over to canonical workflow`.

---

### Task 17: Complete regression, build, runbook and UAT evidence

**Files:**

- Modify: `.docs/knowledge/sharepoint/RMA/README.md`
- Create: `.docs/knowledge/sharepoint/RMA/rma-mvp-uat-checklist.md`
- Modify tests only if a failure exposes an RMA regression; do not weaken assertions.

**Interfaces:** Produces verified local package and an operator/UAT handoff. Does not apply tenant changes or Git mutations.

- [x] **Step 1: Run all focused RMA tests**

```powershell
.\node_modules\.bin\jest test/features/rma test/webparts/tss/composition/rma test/docs/sharepoint/rma --runInBand
```

Expected: PASS.

Result: PASS — 22 suites, 125 tests.

- [x] **Step 2: Run affected regression suites**

```powershell
.\node_modules\.bin\jest test/features/tickets test/features/supportCatalog test/features/assets test/features/layout test/config/envParity.test.ts test/docs/sharepoint/TssPermissionMigration.test.ts test/features/rma/integration/RmaCommunicationIsolation.test.ts --runInBand
```

Expected: PASS, excluding only failures proven and recorded as pre-existing in Task 0. Do not label a new failure pre-existing without Task 0 evidence.

Result: 103/106 suites and 758/762 tests pass. The four remaining assertions are the Task 0 baseline failures in Ticket closure, Ticket Intake (2) and Breadcrumbs; no RMA suite failed.

- [x] **Step 3: Run full test suite**

```powershell
npm test -- --runInBand
```

Expected: PASS. Nếu còn failure ngoài phạm vi đã chứng minh tại Task 0, RMA focused/affected suites vẫn phải PASS và handoff phải ghi failure ngoài phạm vi như một blocker của full-green; không được âm thầm sửa hoặc bỏ test.

Result: executed, but the repository is not full-green. Existing out-of-scope failures were observed in Ticket/Breadcrumb, Reporting, SupportOrganization and DynamicForms; Node then terminated with OOM before a complete summary. This remains a release blocker unless waived/fixed separately.

- [x] **Step 4: Run production build**

```powershell
npm run build
```

Expected: SPFx bundle/package succeeds with no TypeScript error. Confirm generated config includes both RMA exports and no dependency/lockfile change occurred.

Result: PASS — TypeScript, webpack and `package-solution --ship` completed; no dependency or lockfile changed.

- [x] **Step 5: Inspect final diff and conflict markers**

```powershell
git diff --check
rg -n "^(<<<<<<<|=======|>>>>>>>)" src test .docs docs
git status --short
```

Expected: no whitespace error/conflict marker; unrelated user changes remain untouched; no staged files.

Result: PASS — `git diff --check` and conflict-marker search are clean; no staged file and `src/core` is unchanged.

- [x] **Step 6: Verify architectural invariants**

Check:

- no RMA service imports Ticket/SLA/MDM implementation;
- no RMA port can mutate SLA;
- no Ticket device/snapshot write in RMA code;
- no full-list Device query;
- all RMA update paths use ETag;
- all side effects use operation/idempotency keys;
- no production `operationsRuntime.openRma` consumer;
- no active legacy `AssetRmaRepository` consumer;
- no RMA domain/service/repository import from TKT Communication implementation;
- no `CommunicationThreadId` field or payload on `TSS_RMACases`/`TSS_RMAEvents`;
- no email-arrival path that calls RMA/Ticket/SLA mutation or appends RMA Event;
- no raw body, `.eml` binary or attachment binary persisted in RMA lists;
- Communication `Forbidden` state exposes no message metadata/file URL, and evidence resolution rejects arbitrary/cross-RMA references;
- `src/core` unchanged by this feature.

Result: PASS by focused boundary tests, source searches and final diff inspection.

- [x] **Step 7: Create UAT checklist mapped to acceptance criteria**

Include AC-01 through AC-21 from the spec with columns for environment, actor/Permission Set, test data IDs, expected, actual, evidence link and result. Required scenario data:

1. One Repair case.
2. One Replacement case.
3. Two RMA cases on one Ticket for different Devices.
4. Duplicate active RMA attempt.
5. Duplicate new SN attempt.
6. VendorRejected and Cancelled.
7. Ticket resolved before defective return.
8. Waiting Vendor with SLA not paused.
9. Waiting Customer hoặc ApprovedHold với pause/resume được phê duyệt vẫn hoạt động độc lập; RMA không gọi SLA. Không tạo scenario pause Vendor nếu chưa có change Ticket/SLA riêng được BA phê duyệt.
10. Fault/retry verification without duplicate rows.
11. Vendor thread linked by `RmaCaseId`, actor has both permissions and RMA Detail opens the correct thread.
12. Same RMA with actor lacking Communication permission: RMA remains usable and no email metadata/URL is exposed.
13. New vendor email arrives: message/notification exists but RMA/Ticket/SLA/Event remain unchanged until an authorized actor submits an RMA action.
14. Authorized message/attachment evidence stores only a resolved descriptor without file URL in `EvidenceJson`; URL is resolved again under current permission, arbitrary or cross-RMA reference is rejected and `.eml`/binary remains in Communication storage.

- [x] **Step 8: Document deployment order**

Runbook order:

1. Back up/export current permission/schema audit.
2. Deploy app package containing backward-compatible code with Communication integration disabled/unavailable by default.
3. Complete the separately approved TKT Communication schema migration/library/runtime/public read API and permission migration; verify `RmaCaseId` is optional/indexed on Vendor thread and no reverse RMA lookup was added.
4. Dry-run RMA schema migration.
5. Authorized RMA apply and empty verification plan.
6. Dry-run RMA permission migration.
7. Authorized apply and full permission audit.
8. Assign existing Permission Sets to UAT users; never assign SYS_ADMIN merely for RMA and do not infer Communication permission from `rma.*`.
9. Enable the RMA Communication adapter/card only after the TKT public read API and permissions pass smoke tests.
10. Run AC-01 through AC-21 smoke/UAT.
11. Enable wider access only after evidence passes.

- [x] **Step 9: Document recovery behavior**

There is no destructive rollback. If a multi-list operation fails, leave case/event/Device/lineage for retry/correction. If Communication integration fails, disable/unwire the adapter/card and keep RMA core available; do not create a local email fallback, delete Communication archive or edit Completed RMA Events. Disable access by Permission Assignment or pause deployment; do not delete audit rows. Schema additions remain additive.

- [x] **Step 10: Final handoff**

Report modified files, test/build results, whether SharePoint migrations were only prepared or actually applied, known warnings from permission audit, unresolved operational assignments and confirmation that nothing was staged/committed/pushed.

Suggested commit message only: `feat(rma): deliver ticket device and SLA-isolated MVP`.

---

## Acceptance Traceability

- AC-01 to AC-03: Tasks 5, 7, 13.
- AC-04: Tasks 4 and 8.
- AC-05 to AC-07: Tasks 9, 11 and 16.
- AC-08 and AC-09: Tasks 8, 9, 13 and 17.
- AC-10: Tasks 6, 8, 10 and regression suite.
- AC-11 and AC-12: Task 8.
- AC-13 to AC-15: Tasks 5, 7, 8, 9 and 10.
- AC-16: Tasks 2 and 11.
- AC-17: Tasks 15 and 16.
- AC-18: Task 14 and UAT checkpoints.
- AC-19: Tasks 6, 11, 12 and 14.
- AC-20: Tasks 6, 11, 12, 14 and regression/UAT in Task 17.
- AC-21: Tasks 6, 8, 11, 12, 14 and 17.

## Definition of Done

- New schema migration is tested, dry-run safe and documented; tenant apply is separately authorized/evidenced.
- Eight RMA actions and exact set mappings exist in the migration manifest; no automatic Permission Assignment.
- RMA create/read/update/assign/workflow/retry paths enforce permission, Data Scope, ETag, chronology and idempotency.
- Repair and Replacement follow different completion rules exactly.
- New replacement SN resolves to new Device, same Project and Customer; old Device remains in Project as Replaced.
- Ticket retains original Device/SN; Ticket Close and SLA workflow remain independent.
- Menu, list, detail, status bar, Ticket create panel and MDM history link pass responsive/accessibility tests.
- Vendor Communication card/evidence integration passes AC-19 to AC-21: lookup remains TKT-owned, permissions are isolated, email cannot mutate RMA/Ticket/SLA automatically and RMA stores only resolved evidence descriptors.
- Production composition has one canonical RMA source and no legacy/mock RMA consumer.
- Focused tests, affected regressions, full Jest and production build pass.
- Worktree preserves unrelated changes and contains no new conflict marker or unauthorized Git mutation.
