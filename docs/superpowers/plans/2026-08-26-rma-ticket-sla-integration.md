# RMA – Ticket – SLA Integration Implementation Plan

> **Trạng thái:** Kế hoạch triển khai, chưa thực hiện thay đổi mã nguồn.
>
> **Cách thực hiện:** Hoàn thành tuần tự từng task, bắt đầu bằng test thất bại, chỉ chuyển task khi focused tests của task hiện tại đã pass. Không tự động `git add`, `git commit`, `git push` hoặc tạo Pull Request.

**Mục tiêu:** Đưa RMA vào luồng vận hành yêu cầu kỹ thuật trên dữ liệu SharePoint thật; liên kết bất biến giữa RMA, Ticket và thiết bị; đồng thời phát tín hiệu chuẩn cho SLA để theo dõi, yêu cầu pause khi chờ hãng, resume khi Ticket tiếp tục xử lý, cảnh báo và báo cáo mà không làm RMA trở thành một phần CRUD của module SLA.

**Kiến trúc:** Giữ trách nhiệm `Page/Component → ViewModel → Service → Repository`. Feature `assets` sở hữu hồ sơ và timeline RMA; feature `tickets` sở hữu trạng thái yêu cầu kỹ thuật và Ticket activities; feature `supportSla` sở hữu clock, pause/resume, SLA events và cảnh báo. Các feature kết nối qua contract/gateway hẹp được inject tại `supportRuntime`/composition, không xây repository trong React component và không để UI quyết định workflow/RBAC.

**Tech stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST/ListRepository, Jest, Gulp/SPFx build pipeline.

## 1. Quyết định thiết kế

### 1.1 Ranh giới trách nhiệm

```text
Ticket yêu cầu kỹ thuật
        │
        ├── liên kết thiết bị
        │
        └── mở/cập nhật RMA
                │
                ▼
        RmaWorkflowService
          ├── RMA case hiện tại
          ├── RMA timeline bất biến
          ├── Ticket activity: RmaUpdated
          └── tín hiệu tích hợp SLA
                         │
                         ▼
               Ticket SLA
          ├── tiếp tục chạy mặc định
          ├── pause khi Ticket chờ hãng và được duyệt
          ├── resume khi Ticket quay lại InProgress
          └── cảnh báo/báo cáo thời gian RMA
```

- RMA thuộc nghiệp vụ thiết bị/Ticket, không chuyển CRUD RMA vào `supportSla`.
- SLA chỉ nhận tín hiệu nghiệp vụ đã chuẩn hóa; SLA không đọc trực tiếp SharePoint list RMA.
- Mở RMA không tự động pause SLA.
- `Waiting` với `waitingReason = Vendor` mới tạo yêu cầu pause SLA với lý do `PendingVendor`.
- Nhận thiết bị thay thế không tự động resume SLA. Ticket phải được chuyển về `InProgress`.
- Đóng RMA không tự động resolve Ticket.
- SLA Ticket khách hàng và thời gian xử lý RMA/vendor là hai chỉ số riêng.
- Serial cũ là lineage bất biến; không được ghi đè để mất lịch sử.

### 1.2 Ma trận sự kiện

| Hành động | RMA | Ticket | SLA |
| --- | --- | --- | --- |
| Mở hồ sơ | `Opened` | Ghi `RmaUpdated` | Vẫn chạy |
| Hãng chấp nhận | `VendorAuthorized` | Ghi timeline | Vẫn chạy; chưa tự chuyển Ticket |
| Chờ hãng | Không bắt buộc đổi RMA | `Waiting/Vendor` | Tạo yêu cầu pause `PendingVendor` |
| Duyệt pause | Không đổi | Vẫn `Waiting/Vendor` | Pause các clock policy cho phép |
| Nhận thiết bị mới | `ReplacementReceived` | Ghi serial mới và timeline | Chưa tự resume |
| Tiếp tục xử lý | Không đổi | `InProgress` | Resume và bù deadline theo calendar |
| Đóng RMA | `Closed` | Ghi kết quả | Chốt thời gian RMA, không kết thúc SLA Ticket |
| Hủy RMA | `Cancelled` | Ghi lý do | Không tự thay đổi trạng thái Ticket |
| Resolve Ticket | RMA phải đóng/hủy nếu rule được phê duyệt | `Resolved` | Chốt resolution SLA |

## 2. Phạm vi

### Trong phạm vi

- RMA production trên SharePoint, không dùng mock/local storage.
- Liên kết `TicketId`, `AssetId`, serial cũ/mới và RMA case.
- RMA lifecycle và timeline bất biến.
- Ticket timeline nhận sự kiện RMA.
- Mapping `Waiting/Vendor → PendingVendor` cho SLA.
- Cơ chế retry/idempotency cho operation đi qua nhiều list.
- UI theo dõi RMA trên Ticket và Assets.
- Điểm theo dõi RMA trong read model SLA, cảnh báo và báo cáo.
- RBAC, loading/error/retry/empty và responsive ba breakpoint.

### Ngoài phạm vi

- Đồng bộ hai chiều với portal RMA của vendor/TAC.
- Tự động đặt hàng, quản lý kho hoặc logistics đầy đủ.
- Tự động resolve/close Ticket dựa trên trạng thái RMA.
- Thay đổi design system, React/Fluent UI hoặc build pipeline.
- Refactor các module SLA/Ticket không liên quan.
- Thay đổi `src/core`; thư mục này là read-only.

## 3. Điều kiện cần chốt trước khi code

- [ ] Bổ sung hoặc cung cấp tài liệu schema chuẩn `.docs/knowledge/sharepoint/ho-tro-ky-thuat-sharepoint-schema-full.json`; file hiện không có trong worktree.
- [ ] Xác minh internal field name và kiểu cột của `TSS_DeviceReplacements`, `TSS_Tickets`, Ticket activities/events, `TSS_TicketSLA` và `TSS_TicketSLAEvents`.
- [ ] Chốt tạo list `TSS_RMAEvents` hay lưu timeline RMA trong list event hiện hữu. Khuyến nghị dùng `TSS_RMAEvents` để truy vấn theo RMA case.
- [ ] Chốt RMA phát sinh từ yêu cầu kỹ thuật có bắt buộc `TicketId` hay vẫn cho phép RMA độc lập từ màn hình Assets.
- [ ] Chốt một Ticket/thiết bị có được có nhiều RMA đang mở đồng thời hay không.
- [ ] Chốt các SLA target được pause khi chờ hãng. Khuyến nghị chỉ pause target chưa hoàn thành mà policy cho phép; không hồi tố response/onsite đã đạt.
- [ ] Chốt Team Lead/SLA Admin phải duyệt pause hay cho phép auto-approve theo policy. Mặc định kế hoạch giữ quy trình duyệt hiện có.
- [ ] Chốt ngưỡng cảnh báo turnaround RMA, ví dụ 50%, 80%, 100%, và nguồn target duration.
- [ ] Chốt rule resolve Ticket khi còn RMA `Opened`, `VendorAuthorized` hoặc `ReplacementReceived`.

## 4. Kế hoạch triển khai

### Task 1: Khóa baseline và chứng minh khoảng trống production

**Mục tiêu:** Có test bảo vệ để chứng minh SharePoint runtime không được sử dụng mock RMA và mọi entry point phải đi qua workflow service.

**Files dự kiến:**

- Modify: `test/features/supportRuntime/TssRuntimeFactory.test.ts`
- Create: `test/features/supportRuntime/SharePointRmaRuntimeIsolation.test.ts`
- Modify: `test/features/tickets/pages/TicketDetailExtension.test.tsx`
- Inspect only: `src/features/supportRuntime/useSharePointTssRuntime.ts`
- Inspect only: `src/webparts/tss/composition/modules/tktModule.tsx`
- Inspect only: `src/features/supportCatalog/components/AssetManager/useAssetHooks.ts`

**Các bước:**

- [ ] Viết test thất bại chứng minh runtime `sharepoint` không được construct hoặc gọi `MockAssetRmaRepository`/`useMockOperationsRuntime` cho thao tác RMA.
- [ ] Viết test thất bại chứng minh mở RMA từ Ticket gọi command boundary, không gọi repository trực tiếp.
- [ ] Ghi baseline cho focused tests RMA, Ticket-SLA và runtime trước khi sửa production code.
- [ ] Không sửa dashboard/on-call mock ngoài phần cần thiết cho RMA.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportRuntime/SharePointRmaRuntimeIsolation.test.ts test/features/tickets/pages/TicketDetailExtension.test.tsx
```

Kỳ vọng ban đầu: test mới thất bại đúng vì SharePoint runtime đang dùng mock operations runtime cho RMA.

---

### Task 2: Chuẩn hóa RMA contract và policy

**Mục tiêu:** Có một lifecycle RMA duy nhất, dữ liệu ngày/serial rõ ràng và policy có thể kiểm thử độc lập.

**Files dự kiến:**

- Modify: `src/features/assets/models/IAssetRmaCase.ts`
- Modify: `src/features/assets/services/RmaWorkflowService.ts`
- Create: `src/features/assets/services/policies/RmaTransitionPolicy.ts`
- Create: `src/features/assets/services/policies/RmaInputPolicy.ts`
- Modify: `test/features/assets/services/RmaWorkflowService.test.ts`
- Modify: `test/features/assets/services/RmaWorkflowTimeline.test.ts`
- Create: `test/features/assets/services/RmaPolicies.test.ts`

**Các bước:**

- [ ] Chuẩn hóa các timestamp: `openedAt`, `authorizedAt`, `replacementReceivedAt`, `closedAt`, `cancelledAt` nếu schema được duyệt.
- [ ] Giữ `originalSerialNumber` bất biến sau khi case được tạo.
- [ ] Bắt buộc `replacementSerialNumber` khi chuyển sang `ReplacementReceived`.
- [ ] Kiểm tra serial mới không trùng serial cũ và không trùng asset đang hoạt động qua gateway được inject.
- [ ] Tách ma trận transition khỏi service để test độc lập.
- [ ] Chặn mở case trùng theo rule đã chốt tại mục 3.
- [ ] Chuẩn hóa command result/error code để ViewModel có thể hiển thị lỗi người dùng.
- [ ] Không thêm trạng thái dự phòng ngoài danh sách nghiệp vụ đã duyệt.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/assets/services/RmaWorkflowService.test.ts test/features/assets/services/RmaWorkflowTimeline.test.ts test/features/assets/services/RmaPolicies.test.ts
```

Kỳ vọng: pass các transition hợp lệ, từ chối transition sai, bảo toàn serial lineage và không phát event trùng.

---

### Task 3: Hoàn thiện SharePoint repositories cho RMA

**Mục tiêu:** RMA case và timeline được đọc/ghi bằng SharePoint thật với lookup/person/date payload chính xác.

**Files dự kiến:**

- Modify: `src/features/assets/helpers/AssetRmaMapper.ts`
- Modify: `src/features/assets/repositories/AssetRmaRepository.ts`
- Modify: `src/features/assets/repositories/AssetRmaCommandRepository.ts`
- Create: `src/features/assets/repositories/AssetRmaEventRepository.ts`
- Create: `src/features/assets/config/assetRmaSharePointSchema.ts`
- Modify: `src/features/assets/index.ts`
- Create: `test/features/assets/helpers/AssetRmaMapper.test.ts`
- Create: `test/features/assets/repositories/AssetRmaRepository.test.ts`
- Create: `test/features/assets/repositories/AssetRmaEventRepository.test.ts`
- Modify only if a new list is approved: `.env`
- Modify only if a new list is approved: `.env.staging`

**Các bước:**

- [ ] Ánh xạ field từ schema đã xác minh; không suy ra internal field name từ display name.
- [ ] Đọc lookup bằng `$select=TicketId/Id` và `$expand=TicketId`.
- [ ] Đọc person field bằng thuộc tính con cần thiết và `$expand=Owner`.
- [ ] Khi ghi Owner từ email/UPN, gọi `ensureUser(email)` và ghi `OwnerId` dạng số nguyên.
- [ ] Thêm `getByTicketId`, `getByAssetId`, `getOpenByTicketAndAsset` và query phân trang.
- [ ] Bỏ tải toàn bộ RMA bằng `$top: 4000`; dùng page size nhỏ và `nextLink`.
- [ ] Không dùng toán tử OData `ne` và không đặt `$top >= 5000`.
- [ ] Tạo repository timeline append-only; không cung cấp update/delete event.
- [ ] Thêm `operationKey`/idempotency key được index nếu schema cho phép.
- [ ] Không nuốt lỗi bằng `.catch(() => {})`; trả lỗi lên ViewModel.
- [ ] Nếu thêm env variable, giữ tên đồng bộ giữa `.env` và `.env.staging`; không sửa trực tiếp `src/config/EnvConfig.ts`.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/assets/helpers/AssetRmaMapper.test.ts test/features/assets/repositories/AssetRmaRepository.test.ts test/features/assets/repositories/AssetRmaEventRepository.test.ts
```

Kỳ vọng: lookup/person/date payload đúng, pagination hoạt động và event không thể bị sửa qua repository public API.

---

### Task 4: Tạo RMA command boundary có idempotency và journal

**Mục tiêu:** Một command RMA có thể cập nhật case, timeline và Ticket activity an toàn; lỗi giữa chừng có thể retry mà không nhân đôi dữ liệu.

**Files dự kiến:**

- Create: `src/features/assets/contracts/IAssetRmaGateways.ts`
- Modify: `src/features/assets/services/RmaWorkflowService.ts`
- Create: `src/features/assets/services/RmaTicketIntegrationCoordinator.ts`
- Create: `test/features/assets/services/RmaTicketIntegrationCoordinator.test.ts`
- Modify: `test/features/assets/services/RmaWorkflowService.test.ts`

**Trình tự operation đề xuất:**

1. Ghi journal `Pending` với correlation ID.
2. Kiểm tra idempotency và quyền actor.
3. Tạo/cập nhật RMA case.
4. Append RMA event.
5. Append Ticket activity `RmaUpdated`.
6. Gửi tín hiệu cho SLA connector nếu operation có liên quan.
7. Đánh dấu journal `Completed`.

**Các bước:**

- [ ] Định nghĩa gateway hẹp cho Ticket access, Ticket activity và SLA signal; không để `assets` construct repository của feature khác.
- [ ] Dùng correlation ID ổn định cho một thao tác người dùng.
- [ ] Nếu retry gặp case/event đã tồn tại với cùng operation key, trả kết quả thành công hiện hữu.
- [ ] Nếu downstream lỗi, giữ journal `Pending` và trả mã `RetryRequired`.
- [ ] Ghi audit thất bại khi có thể nhưng không che lỗi gốc.
- [ ] Thêm test lỗi tại từng bước: sau case write, sau timeline write và sau Ticket activity.
- [ ] Chứng minh retry hoàn tất operation mà không tạo duplicate case/event.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/assets/services/RmaTicketIntegrationCoordinator.test.ts test/features/assets/services/RmaWorkflowService.test.ts
```

Kỳ vọng: operation nhất quán theo eventual consistency, có thể reconcile và idempotent.

---

### Task 5: Nối SharePoint RMA runtime production

**Mục tiêu:** Màn hình Ticket và Assets đều sử dụng cùng command boundary SharePoint-backed; mock chỉ còn cho workbench/test.

**Files dự kiến:**

- Create: `src/features/supportRuntime/modules/useSharePointRmaRuntime.ts`
- Modify: `src/features/supportRuntime/useSharePointTssRuntime.ts`
- Modify: `src/features/supportRuntime/modules/useMockPlatformRuntime.ts` nếu cần đồng nhất contract
- Modify: `src/webparts/tss/composition/modules/tktModule.tsx`
- Modify: `src/webparts/tss/composition/modules/mdmModule.tsx`
- Modify: `test/features/supportRuntime/SharePointRmaRuntimeIsolation.test.ts`
- Create: `test/features/supportRuntime/modules/useSharePointRmaRuntime.test.ts`

**Các bước:**

- [ ] Tạo runtime contract chung gồm `list`, `getTimeline`, `open`, `transition`, `retryPending`.
- [ ] Construct SharePoint RMA repositories/service trong runtime, không trong Page/Component.
- [ ] Inject Ticket gateways và actor access hiện có.
- [ ] Thay `platform.operationsRuntime.openRma` mock trên TKT production path.
- [ ] Không thay phần on-call/dashboard mock nếu nằm ngoài phạm vi.
- [ ] Bảo đảm mock runtime và SharePoint runtime cùng contract để composition không rẽ nhánh nghiệp vụ.
- [ ] Thêm test chặn production import `MockAssetRmaRepository`.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportRuntime/SharePointRmaRuntimeIsolation.test.ts test/features/supportRuntime/modules/useSharePointRmaRuntime.test.ts test/features/supportRuntime/TssRuntimeFactory.test.ts
```

Kỳ vọng: SharePoint mode chỉ ghi RMA qua SharePoint adapter; mock mode vẫn hoạt động ở workbench.

---

### Task 6: Hoàn thiện kết nối `Waiting/Vendor → PendingVendor`

**Mục tiêu:** Ticket đang chờ hãng tạo đúng yêu cầu pause SLA; SLA resume khi Ticket quay lại xử lý.

**Files dự kiến:**

- Modify: `src/features/tickets/services/TicketCommandService.ts`
- Modify: `src/features/tickets/services/TicketSlaTransitionCoordinator.ts` nếu journal cần payload mới
- Modify: `src/features/tickets/adapters/sharepointAdapter/SharePointTicketSlaGateway.ts`
- Modify: `src/features/supportSla/models/ISlaControlWorkflow.ts`
- Modify: `src/features/supportSla/services/SlaControlWorkflowService.ts`
- Modify: `test/features/tickets/services/TicketCommandService.test.ts`
- Modify: `test/features/tickets/services/TicketSlaTransitionCoordinator.test.ts`
- Modify: `test/features/tickets/adapters/SharePointTicketSlaGateway.test.ts`
- Modify: `test/features/supportSla/services/SlaControlWorkflowService.test.ts`

**Các bước:**

- [ ] Thêm `Vendor` vào điều kiện tạo `slaStep: pause` trong Ticket command.
- [ ] Map rõ `Vendor → WaitingVendor → PendingVendor` tại gateway/control workflow.
- [ ] Không map `Vendor` sang `ApprovedHold` hoặc `PendingChange`.
- [ ] Giữ quy trình `PendingApproval → Approved/Rejected` hiện tại.
- [ ] Chỉ actor có quyền mới được duyệt pause.
- [ ] Khi Ticket về `InProgress`, gọi resume với cùng cơ chế journal/idempotency.
- [ ] Bù deadline theo business calendar; không cộng phút ngoài giờ làm việc cho calendar BusinessHours.
- [ ] Không thay đổi actual milestone đã ghi trước pause.
- [ ] Thêm test `NotConfigured` để Ticket workflow vẫn chạy khi không có SLA row.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/tickets/services/TicketCommandService.test.ts test/features/tickets/services/TicketSlaTransitionCoordinator.test.ts test/features/tickets/adapters/SharePointTicketSlaGateway.test.ts test/features/supportSla/services/SlaControlWorkflowService.test.ts
```

Kỳ vọng: `Waiting/Vendor` tạo pause request, phê duyệt pause đúng lý do và `InProgress` resume đúng deadline.

---

### Task 7: Thống nhất UI và ViewModel RMA

**Mục tiêu:** Hai entry point Ticket/Assets hiển thị và thao tác cùng một workflow, đủ state và không chứa business rule trong React.

**Files dự kiến:**

- Create: `src/features/assets/viewmodels/useRmaCaseVM.ts`
- Create: `src/features/assets/components/RmaCaseCard.tsx`
- Create or extend: `src/features/assets/components/RmaCasePanel.tsx`
- Modify: `src/features/assets/components/RmaCaseOpenForm.tsx`
- Modify: `src/features/assets/components/RmaReplacementModal.tsx`
- Modify: `src/features/assets/components/RmaSidePanel.tsx`
- Modify: `src/features/supportCatalog/components/AssetManager/useAssetHooks.ts`
- Modify: `src/features/supportCatalog/components/AssetManager/AssetModals.tsx`
- Modify: `src/features/tickets/pages/detailPage/DetailPage.tsx`
- Create: `test/features/assets/viewmodels/useRmaCaseVM.test.tsx`
- Modify: `test/features/assets/components/RmaCasePanel.test.ts`
- Modify: `test/features/tickets/pages/TicketDetailExtension.test.tsx`
- Create: `test/features/assets/components/RmaResponsiveLayout.test.tsx`

**Các bước:**

- [ ] ViewModel chịu trách nhiệm load, retry, open, transition, permission và refresh.
- [ ] UI chỉ render transitions/actions do ViewModel cung cấp.
- [ ] Mở RMA yêu cầu Ticket, thiết bị và serial gốc hợp lệ theo rule đã chốt.
- [ ] Hiển thị mã RMA, Ticket, thiết bị, serial cũ/mới, owner, trạng thái và thời gian đang chờ.
- [ ] Hiển thị loading, error có retry, empty state và submit loading/disabled.
- [ ] Multi-field validation có summary và lỗi cạnh field.
- [ ] Đóng/hủy RMA phải có confirmation.
- [ ] Icon-only action có accessible name; focus keyboard luôn nhìn thấy.
- [ ] Không dùng màu làm tín hiệu trạng thái duy nhất.
- [ ] Mobile `<= 768px`: card/stack layout.
- [ ] Tablet `769–1024px`: grid thu gọn, không tràn ngang.
- [ ] Desktop `>= 1025px`: bảng/side panel đầy đủ.
- [ ] Loại bỏ đường gọi `rmaRepository.create(draft)` trực tiếp khỏi hook UI.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/assets/viewmodels/useRmaCaseVM.test.tsx test/features/assets/components/RmaCasePanel.test.ts test/features/assets/components/RmaResponsiveLayout.test.tsx test/features/tickets/pages/TicketDetailExtension.test.tsx
```

Kỳ vọng: ba breakpoint pass; UI không tự xây transition/RBAC và mọi submit đi qua command boundary.

---

### Task 8: Bổ sung read model theo dõi RMA tại SLA

**Mục tiêu:** Trang SLA theo dõi được tác động RMA tới yêu cầu kỹ thuật mà không sở hữu CRUD RMA.

**Files dự kiến:**

- Modify: `src/features/supportSla/models/ISlaReporting.ts`
- Modify: `src/features/supportSla/services/SlaReportingReadModelService.ts`
- Create: `src/features/supportSla/models/ISlaRmaTracking.ts`
- Create: `src/features/supportSla/services/SlaRmaTrackingService.ts`
- Create: `src/features/supportSla/components/sections/SlaRmaTrackingSection.tsx`
- Modify: `src/features/supportSla/components/sections/index.ts`
- Modify: `src/features/supportSla/pages/SlaManagementPage.tsx`
- Modify: `src/features/supportSla/viewmodels/useSlaAdministrationVM.ts`
- Create: `test/features/supportSla/services/SlaRmaTrackingService.test.ts`
- Modify: `test/features/supportSla/services/SlaReportingReadModelService.test.ts`
- Modify: `test/features/supportSla/pages/SlaManagementPage.responsive.test.ts`

**Read model tối thiểu:**

- Ticket có RMA đang mở.
- RMA đang chờ hãng.
- RMA gần/quá target turnaround.
- SLA pause vì `PendingVendor` đang chờ duyệt.
- Đã `ReplacementReceived` nhưng Ticket chưa về `InProgress`.
- RMA đã đóng nhưng Ticket chưa resolve.
- Link drill-down tới Ticket/RMA tương ứng nếu actor có quyền.

**Các bước:**

- [ ] Tạo contract read-only nhận dữ liệu RMA đã được scope theo quyền.
- [ ] Không cho `supportSla` ghi trực tiếp RMA case.
- [ ] Tính trạng thái cảnh báo bằng service thuần với `asOf` được truyền vào.
- [ ] Tách SLA customer clock và RMA turnaround trong UI/report.
- [ ] Thêm filter theo trạng thái, project, vendor và vùng khi dữ liệu nguồn hỗ trợ.
- [ ] Có loading/error/retry/empty cho section.
- [ ] Kiểm thử mobile/tablet/desktop.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportSla/services/SlaRmaTrackingService.test.ts test/features/supportSla/services/SlaReportingReadModelService.test.ts test/features/supportSla/pages/SlaManagementPage.responsive.test.ts
```

Kỳ vọng: SLA page theo dõi được RMA nhưng không có command CRUD RMA và không trộn hai loại thời gian.

---

### Task 9: Cảnh báo và automation

**Mục tiêu:** RMA/SLA được đánh giá định kỳ ở backend/Power Automate, không phụ thuộc tab trình duyệt.

**Files dự kiến:**

- Modify: `src/features/supportSla/services/SlaMonitoringService.ts`
- Modify or extend: `src/features/supportSla/services/SlaNotificationAutomationService.ts`
- Modify or extend: `src/features/supportSla/services/SlaNotificationOutboxProcessor.ts`
- Create: `test/features/supportSla/services/SlaRmaNotificationAutomation.test.ts`
- Modify: `docs/runbooks/htkt-sla-operations.md`

**Các cảnh báo đề xuất:**

- RMA đạt ngưỡng 50%, 80%, 100% turnaround target.
- RMA không có cập nhật quá khoảng thời gian được cấu hình.
- Pause `PendingVendor` chờ duyệt quá lâu.
- Đã nhận thiết bị thay thế nhưng Ticket chưa resume.
- RMA đóng nhưng Ticket chưa được cập nhật kết quả.

**Các bước:**

- [ ] Mỗi alert có idempotency key gồm RMA case, alert type, threshold và policy revision.
- [ ] Tôn trọng recipient scope/RBAC hiện hữu.
- [ ] Không gửi lại alert nếu cùng threshold đã được ghi nhận.
- [ ] Không dùng browser timer làm nguồn đánh giá chính.
- [ ] Ghi notification outcome và retry state vào outbox/audit.
- [ ] Cập nhật runbook xử lý alert lỗi và reconcile operation Pending.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/features/supportSla/services/SlaRmaNotificationAutomation.test.ts test/features/supportSla/services/SlaNotificationAutomationService.test.ts test/features/supportSla/services/SlaNotificationOutboxProcessor.test.ts
```

Kỳ vọng: alert đúng ngưỡng, không gửi trùng và retry được khi transport lỗi.

---

### Task 10: Migration, reconciliation và UAT

**Mục tiêu:** Dữ liệu RMA hiện hữu được liên kết an toàn và pilot có bằng chứng đối soát.

**Files dự kiến:**

- Create: `scripts/sharepoint/migrate-rma-ticket-sla-links.js`
- Create: `docs/runbooks/rma-ticket-sla-operations.md`
- Create: `docs/superpowers/specs/2026-08-26-rma-ticket-sla-uat.md`
- Create: `test/integration/RmaTicketSlaIntegration.test.ts`

**Các bước:**

- [ ] Script chạy dry-run mặc định, không ghi dữ liệu nếu chưa truyền flag xác nhận rõ ràng.
- [ ] Phân loại dữ liệu cũ: có Ticket hợp lệ, thiếu Ticket, thiếu Asset, serial xung đột, status không hợp lệ.
- [ ] Không tự đoán lookup từ display name khi có nhiều kết quả.
- [ ] Không xóa hay ghi đè event lịch sử.
- [ ] Tạo báo cáo reconciliation trước/sau theo case ID.
- [ ] UAT luồng 1: mở RMA nhưng SLA tiếp tục chạy.
- [ ] UAT luồng 2: `Waiting/Vendor`, gửi và duyệt pause.
- [ ] UAT luồng 3: nhận thiết bị, Ticket về `InProgress`, SLA resume.
- [ ] UAT luồng 4: retry khi RMA lưu thành công nhưng Ticket/SLA event lỗi.
- [ ] UAT luồng 5: quyền không hợp lệ bị chặn ở service/SharePoint, không chỉ ẩn nút.
- [ ] UAT layout mobile, tablet và desktop.
- [ ] Pilot một support project; đối soát RMA, Ticket activity, SLA event và deadline hàng ngày.

**Kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand test/integration/RmaTicketSlaIntegration.test.ts
```

Kỳ vọng: các record được đối soát 1–1, không mất lineage và operation lỗi có thể reconcile.

---

### Task 11: Full verification và bàn giao

**Mục tiêu:** Xác nhận thay đổi không phá Ticket/SLA/Assets hiện hữu và tạo được gói SPFx hợp lệ.

**Các bước:**

- [ ] Chạy toàn bộ focused suites đã liệt kê ở các task.
- [ ] Chạy toàn bộ Jest suite.
- [ ] Chạy TypeScript type-check.
- [ ] Chạy production build/package bằng Node 18.
- [ ] Ghi nhận warning build riêng với failure; không báo pass nếu command có exit code khác 0.
- [ ] Kiểm tra `.env` và `.env.staging` đồng bộ tên biến.
- [ ] Kiểm tra `src/config/EnvConfig.ts` chỉ thay đổi do Gulp sinh, không chỉnh tay.
- [ ] Kiểm tra không có thay đổi ngoài phạm vi, không cập nhật lockfile nếu dependency không đổi.
- [ ] Kiểm tra worktree và liệt kê đầy đủ file thay đổi để người dùng review.
- [ ] Không tự động stage/commit/push.

**Lệnh kiểm chứng:**

```powershell
npx jest --config jest.config.js --runInBand
node node_modules/typescript/bin/tsc --noEmit --pretty false
npm run build
git status --short
git diff --stat
```

## 5. Tiêu chí nghiệm thu tổng thể

- [ ] SharePoint production path không sử dụng RMA mock/local storage.
- [ ] Mọi thao tác RMA từ Ticket và Assets đi qua cùng workflow/command boundary.
- [ ] Mỗi RMA có liên kết Ticket/Asset hợp lệ theo rule đã duyệt.
- [ ] Serial cũ được giữ bất biến; serial mới có lineage đầy đủ.
- [ ] Mỗi RMA transition tạo timeline RMA và Ticket activity đúng một lần.
- [ ] Retry không tạo RMA case, event hoặc notification trùng.
- [ ] `Waiting/Vendor` tạo pause request `PendingVendor`.
- [ ] Mở RMA không tự pause; nhận thay thế không tự resume; đóng RMA không tự resolve Ticket.
- [ ] SLA resume khi Ticket quay lại `InProgress` và deadline được bù đúng calendar.
- [ ] SLA customer clock và RMA/vendor turnaround được báo cáo riêng.
- [ ] UI có loading, error + retry, empty, validation summary và submit feedback.
- [ ] UI đạt mobile, tablet và desktop checkpoints.
- [ ] RBAC được thực thi tại service/gateway và SharePoint boundary.
- [ ] Focused tests, full Jest, TypeScript và SPFx production build đều pass.
- [ ] Runbook mô tả reconcile, cảnh báo và vận hành production.

## 6. Ước lượng

| Nhóm công việc | Ước lượng |
| --- | ---: |
| Chốt nghiệp vụ/schema và baseline | 1–2 ngày |
| Contract, policy và SharePoint persistence | 3–4 ngày |
| Command coordinator và production runtime | 3–4 ngày |
| Kết nối SLA pause/resume | 2–3 ngày |
| UI/ViewModel và responsive | 2–3 ngày |
| Tracking, cảnh báo và reporting | 2–3 ngày |
| Migration, UAT và bàn giao | 2 ngày |
| **Tổng** | **15–21 ngày công** |

Có thể chia hai release:

1. **Release 1 – vận hành cốt lõi:** Tasks 1–7, gồm RMA production, timeline, Ticket integration và pause/resume SLA.
2. **Release 2 – theo dõi nâng cao:** Tasks 8–11, gồm SLA tracking, cảnh báo, migration, UAT và rollout.

## 7. Rủi ro và biện pháp giảm thiểu

| Rủi ro | Mức độ | Giảm thiểu |
| --- | --- | --- |
| Thiếu schema SharePoint chuẩn | Cao | Không viết serializer/payload trước khi xác minh internal fields |
| SharePoint không có transaction đa list | Cao | Journal + idempotency + reconcile command |
| Hai UI tạo RMA theo hai đường khác nhau | Cao | Bắt buộc cùng command boundary/runtime |
| Pause SLA sai khi mở RMA | Cao | Chỉ `Waiting/Vendor` tạo pause request; test policy rõ ràng |
| Trộn SLA khách hàng và turnaround vendor | Trung bình | Hai read model/metric riêng, nhãn rõ ràng |
| Tải toàn bộ list RMA lớn | Trung bình | Query theo lookup/status, index và nextLink pagination |
| Ghi sai lookup/person payload | Cao | Schema verification, `$select/$expand`, `ensureUser` và repository tests |
| Thay đổi dở dang trong worktree | Trung bình | Không ghi đè; kiểm tra diff theo file trước khi sửa |

## 8. Điểm dừng bắt buộc

Không bắt đầu Task 3 hoặc các thay đổi ghi SharePoint cho đến khi:

- schema/internal field names được xác minh;
- quyết định nơi lưu RMA event được duyệt;
- rule pause `PendingVendor` và rule nhiều RMA đang mở được chốt;
- xác định rõ dữ liệu hiện hữu cần migrate/reconcile.

Nếu một trong các điều kiện này chưa có, chỉ được hoàn thành test/contract thuần và phải báo blocker; không tự suy đoán payload production.
