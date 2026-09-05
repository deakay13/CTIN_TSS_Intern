# Thiết kế RMA MVP liên kết Ticket, Device và SLA

**Ngày:** 2026-08-28  
**Cập nhật:** 2026-08-30 — tích hợp TKT Customer & Vendor Communication<br>
**Trạng thái:** Đã duyệt thiết kế trong trao đổi, chờ người dùng rà soát bản spec  
**Phạm vi:** RMA nội bộ CTIN; liên kết Ticket, Device, Project, Vendor, SLA và Vendor Communication; không thay thế hệ thống RMA của vendor

## 1. Bối cảnh

Khách hàng yêu cầu bổ sung quy trình RMA vào CTIN-TSS:

- Ticket hiện hữu có nút RMA để khởi tạo case và liên kết với Ticket.
- Form khởi tạo hiển thị Owner, SR, mã RMA vendor, ngày tạo RMA, ngày nhận thiết bị tốt, SN lỗi, SN mới, ngày lắp đặt khách hàng, ngày nhập kho hàng lỗi và ngày trả Cisco.
- Sau khi khởi tạo, case được quản lý tại một mục RMA riêng.
- Màn hình RMA có thanh trạng thái.
- Với trường hợp vendor đổi thiết bị, ngày trả Cisco là mốc hoàn tất RMA với hãng.
- Serial mới phải được ghi vào dữ liệu Device để tra cứu theo serial mới có thể phân giải đúng Customer và Project.
- Ticket kỹ thuật, RMA và SLA có liên quan nhưng không dùng chung một vòng đời.

Thiết kế này thay thế các điểm còn để ngỏ trong tài liệu phân tích ngày 2026-08-27. Nó là thiết kế triển khai của MVP, không tự sửa SRS hợp nhất.

## 2. Mục tiêu

MVP phải đạt các kết quả sau:

1. Theo dõi RMA nội bộ từ lúc khởi tạo đến khi kết thúc.
2. Hỗ trợ đầy đủ bốn kết quả: vendor sửa thiết bị cũ, vendor đổi thiết bị, vendor từ chối và CTIN hủy.
3. Mỗi RMA luôn truy ngược được Ticket, Customer, Project, thiết bị lỗi, Owner và vendor.
4. Giữ nguyên thông tin thiết bị và serial lỗi ban đầu trên Ticket.
5. Khi có thay thiết bị, tạo Device mới, giữ Device cũ để tra cứu lịch sử và ghi đúng một quan hệ thay thế.
6. Cho phép Ticket kỹ thuật kết thúc khi dịch vụ khách hàng đã khôi phục, không bắt Ticket chờ đến khi RMA hoàn tất.
7. Không tự động pause, resume, resolve, close hoặc cancel Ticket/SLA từ một thay đổi RMA.
8. Mọi thao tác quan trọng có lịch sử nghiệp vụ, actor, thời gian, lý do khi cần và khả năng retry không tạo dữ liệu trùng.
9. Tái sử dụng RBAC và Data Scope hiện có, không tạo một vai trò tổ chức mới chỉ dành cho RMA.
10. Hiển thị liên kết trao đổi với hãng và cho phép tham chiếu email/attachment làm evidence mà không biến email thành lệnh tự động đổi RMA, Ticket hoặc SLA.

## 3. Ngoài phạm vi MVP

- Vendor hoặc Cisco đăng nhập trực tiếp CTIN-TSS.
- Portal vendor, kho vận đầy đủ, tồn kho, vận đơn hoặc đối soát tài chính.
- Đồng bộ hai chiều với API/hệ thống RMA của Cisco hay vendor khác.
- Tự đọc email vendor rồi tự đổi trạng thái RMA.
- SLA riêng có cam kết pháp lý với vendor.
- Tự động thay đổi trạng thái Ticket chỉ vì nhận email hoặc cập nhật RMA.
- Dùng RMA làm kho email, sao chép hội thoại/`.eml`/body/attachment vào `TSS_RMACases` hoặc `TSS_RMAEvents`.
- Cấp quyền Communication chỉ từ `rma.*`, hoặc cấp quyền đổi RMA chỉ từ quyền xem/gửi email.
- Xóa Device cũ khỏi Project.
- Ghi đè DeviceId hoặc SerialNumber ban đầu trên Ticket.
- Tạo một luồng tra cứu SN mới cạnh tranh với contract SN của MDM/Ticket.
- Sửa src/core; module dùng điểm composition hiện có và route hiện có.

## 4. Các quyết định đã chốt

### 4.1. RMA là hồ sơ nội bộ

CTIN-TSS chỉ lưu tham chiếu SR/RMA của vendor, tiến độ, bằng chứng và kết quả. Hệ thống không thay vendor xử lý case.

Vendor không có tài khoản trong MVP. Nhân sự CTIN tiếp nhận email hoặc phản hồi từ vendor, xác minh nội dung rồi cập nhật RMA.

### 4.2. RMA là nghiệp vụ riêng, không phải master data

Người dùng thấy menu RMA riêng, cùng cấp với các khu vực nghiệp vụ chính. RMA sử dụng Customer, Project, Device và Vendor từ MDM nhưng không được đặt toàn bộ quy trình vào màn hình MDM.

Về kỹ thuật, menu RMA trỏ tới /assets?section=rma và RMA Detail dùng /assets?section=rma&rmaId={id}. Cách này giữ src/core chỉ đọc trong khi nhãn điều hướng vẫn là RMA độc lập.

### 4.3. Ticket và RMA có hai vòng đời độc lập

- Ticket theo dõi việc khôi phục và xử lý dịch vụ cho khách hàng.
- RMA theo dõi việc CTIN làm việc với vendor và xử lý thiết bị.
- Ticket có thể Resolve hoặc Close khi dịch vụ đã hoạt động, dù RMA thay thiết bị chưa có ngày trả Cisco.
- Hoàn tất, từ chối hoặc hủy RMA không tự động thay đổi trạng thái Ticket.

Ví dụ: dịch vụ hoạt động lại ngày 11/09 nên Ticket được resolve ngày 11/09. Thiết bị lỗi được trả Cisco ngày 15/09 nên RMA hoàn tất ngày 15/09. SLA Resolution của Ticket dừng theo mốc 11/09, không bị kéo dài thêm bốn ngày chỉ để chờ hoàn tất hồ sơ RMA.

### 4.4. Device cũ vẫn thuộc Project

Khi vendor đổi thiết bị:

- Device cũ tiếp tục nằm trong lookup nhiều giá trị TSS_Projects.DeviceId của cùng Project.
- Device cũ chuyển từ domain status Operating sang Replaced; payload SharePoint hiện tại tương ứng từ Đang hoạt động sang Thay thế.
- Device cũ bị loại khỏi picker thiết bị hoạt động mặc định và khỏi luồng tạo Ticket mới theo SN.
- Device cũ vẫn xuất hiện trong lịch sử tài sản, lịch sử RMA và kết quả tìm kiếm khi người dùng bật bộ lọc lịch sử.
- Device mới là một item TSS_Devices riêng, được thêm vào cùng Project và có status Operating, tương ứng Choice Đang hoạt động.
- Customer của Device mới được phân giải qua Project.CustomerId; không tạo một CustomerId giả trên Device.

### 4.5. Communication và RMA liên kết nhưng độc lập

- TKT Communication sở hữu Customer/Vendor thread, email message, `.eml`, body HTML/text đã sanitize và attachment trong Document Library.
- `TSS_TicketCommunicationThreads.RmaCaseId` là lookup optional từ Vendor thread tới `TSS_RMACases`; không thêm `CommunicationThreadId` vào `TSS_RMACases`.
- Một Vendor thread liên kết tối đa một RMA. Một Ticket có thể có nhiều Vendor thread và nhiều RMA; thread trao đổi kỹ thuật có thể tồn tại trước khi phát sinh RMA.
- Khi đã liên kết, `TSS_RMACases.VendorSrNumber` và `VendorRmaNumber` là source of truth của giá trị đã xác minh. Communication UI không sửa độc lập hai giá trị này.
- Email hãng chỉ tạo message/archive và thông báo trong TKT Communication. Support Engineer/RMA Owner phải đọc, xác minh rồi thực hiện action RMA; nhận email không tự tạo RMA Event hoặc đổi RMA/Ticket/SLA.
- RMA Event chỉ lưu stable evidence reference/descriptor tới Communication message/attachment, không lưu Communication URL. Không lưu binary, raw body hoặc `.eml` trong RMA list; URL chỉ được resolve lại lúc xem sau khi kiểm tra quyền hiện tại.
- Đóng Vendor thread, RMA hoặc Ticket không tự đóng hai đối tượng còn lại.
- Quyền Communication và `rma.*` được đánh giá riêng theo cùng Ticket/Data Scope.

## 5. Nguồn hiện trạng

Nguồn schema SharePoint ưu tiên là:

.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json

Snapshot được kiểm tra ngày 2026-08-28, complete, không có lỗi đọc, gồm 47 list và 4.628 field.

Các điểm hiện trạng ảnh hưởng trực tiếp đến thiết kế:

- TSS_Devices có `SerialNumberNormalized` kiểu Text, indexed và `unique = true`; RMA vẫn phải dùng contract normalize/check/resolve SN hiện hữu, không tự tạo thuật toán cạnh tranh.
- TSS_Devices.Status dùng Choice tiếng Việt: Đang hoạt động, Thay thế, Trả lại, Ngưng sử dụng.
- TSS_Projects.DeviceId là LookupMulti required tới TSS_Devices.DeviceCode.
- TSS_Vendor là tên list chính xác; không dùng tên suy đoán TSS_Vendors.
- TSS_DeviceReplacements hiện chưa có item và chỉ phù hợp với kết quả replacement.
- TSS_Tickets có DeviceId, SerialNumber snapshot, Status và WaitingReason; WaitingReason đã có giá trị Vendor.
- TSS_TicketActivities đã có IdempotencyKey và PersistenceState Pending/Completed.
- TSS_TicketSLA và TSS_TicketSLAEvents đã tồn tại; RMA không tạo một SLA Ticket thứ hai.
- Audit permission ngày 2026-08-27 có 73 action và 11 Permission Set nhưng chưa có action rma.*.
- Full schema hiện chưa có `TSS_TicketCommunicationThreads`/`TSS_TicketCommunicationMessages`; đây là dependency TO-BE của task TKT Communication. RMA core phải hoạt động độc lập và chỉ bật card tích hợp khi Communication contract/runtime đã được provision.

### 5.1. Baseline implementation AS-IS

Các thành phần có tên RMA trong source là legacy/prototype, không phải implementation của spec này:

- `src/features/assets/models/IAssetRmaCase.ts` chỉ có `Opened`, `VendorAuthorized`, `ReplacementReceived`, `Closed`, `Cancelled`.
- `AssetRmaMapper` ánh xạ vào `TSS_DeviceReplacements`; `OriginalSerialNumber` và `Status` không tồn tại trong list thật nên code fallback thành `N/A` và `Closed`.
- `AssetRmaCommandRepository.create` bắt buộc serial mới, ngày thay thế, Owner và ngày nhận thiết bị; contract này không tạo được Draft, Repair, rejection hoặc cancellation.
- Ticket Detail gọi `platform.operationsRuntime.openRma`, nhưng SharePoint runtime hiện vẫn dùng `useMockOperationsRuntime` và `MockAssetRmaRepository` lưu local storage.
- MDM dựng `AssetRmaRepository` thật và ghi trực tiếp `TSS_DeviceReplacements`. Ticket và MDM hiện là hai nguồn RMA không đồng bộ.
- Chưa có menu/route RMA riêng, `rma.*` Permission Action, status bar hoặc coordinator tạo Device mới/Project membership/lineage theo spec.
- Focused baseline ngày 2026-08-28 có 3 suite pass với 47 test pass và 3 suite legacy RMA không compile: hai fake repository thiếu `getAllCases`, một test tham chiếu `RmaCasePanel` không tồn tại.

Implementation phải coi toàn bộ `src/features/rma`, `TSS_RMACases`, `TSS_RMAEvents`, RBAC `rma.*`, menu/list/detail và state machine bên dưới là **TO-BE cần tạo mới**. Legacy chỉ được dùng làm bằng chứng migration/cutover; không được nối chắp vá thành runtime production.

## 6. Kiến trúc được chọn

### 6.1. Phương án

Tạo hai list mới:

- TSS_RMACases: snapshot và trạng thái hiện tại của mỗi RMA.
- TSS_RMAEvents: timeline nghiệp vụ và operation log phục vụ audit/idempotency.

Giữ TSS_DeviceReplacements làm lịch sử kết quả thay thiết bị. Chỉ nhánh Replacement tạo item tại list này. Repair, VendorRejected và Cancelled không tạo replacement lineage.

Không mở rộng TSS_DeviceReplacements thành bảng RMA chính vì các field NewSerial, ReplacementAt và ReceiveDate đang bắt buộc, nên list này không biểu diễn đúng repair, rejection hoặc cancellation.

### 6.2. Ranh giới feature

Tạo feature RMA độc lập theo luồng:

Page hoặc Component → ViewModel → Service → Repository.

Các business rule thuần phải nằm trong policy có thể unit test:

- RmaStateTransitionPolicy.
- RmaMilestonePolicy.
- RmaDeviceEligibilityPolicy.
- RmaPermissionPolicy.
- RmaCompletionPolicy.

Repository là nơi duy nhất biết list title, internal field name, OData, lookup payload và ETag.

React Component chỉ render dữ liệu, lỗi và action do ViewModel cung cấp. Component không tự tính quyền, không tự đổi trạng thái và không tự khởi tạo Repository.

### 6.3. Contract tích hợp

RMA Service dùng các port được inject tại composition root:

- TicketReadPort: đọc Ticket và snapshot Customer/Project/Device.
- TicketActivityPort: ghi activity tham chiếu RMA bằng idempotency key.
- MdmDeviceReadPort: xác minh Device, Project, vendor và serial.
- MdmReplacementPort: chuẩn hóa SN, kiểm tra trùng, tạo Device mới, cập nhật Project và lịch sử replacement.
- AuthorizationPort: kiểm tra Permission Action và Data Scope.
- EmployeeDirectoryPort: phân giải Owner tới TSS_Employees.
- NotificationOutboxPort: tạo notification intent idempotent bằng hạ tầng notification hiện hữu.
- VendorCommunicationPort: đọc thread/message summary có kiểm tra quyền và phân giải evidence reference; không có method gửi email hoặc mutation Communication.

RMA không import trực tiếp Service hoặc Repository nội bộ của feature Ticket, SLA hay MDM. Adapter được lắp tại src/webparts/tss/composition.

RMA cũng không import trực tiếp TKT Communication Service/Repository. `IRmaVendorCommunicationPort` là read-only boundary được inject tại composition root và chỉ trả projection trung lập. Adapter TKT chịu trách nhiệm query `RmaCaseId`, permission Communication, Data Scope và tạo link an toàn.

RMA không có port ghi SLA. Mọi pause/resume tiếp tục đi qua workflow Ticket/SLA hiện hữu.

## 7. Data Contract mục tiêu

### 7.1. List TSS_RMACases

List bật attachments, version history và index cho các cột được đánh dấu.

| Internal name | Kiểu | Required | Index/Unique | Quy tắc |
| --- | --- | --- | --- | --- |
| Title | Text | Có | Indexed, unique | Mã nội bộ dạng RMA-yyyyMMdd-xxxxxxxx; retry dùng lại cùng mã |
| TicketId | Lookup TSS_Tickets | Có | Indexed | Ticket nguồn; ghi qua TicketIdId |
| CustomerId | Lookup TSS_Customers | Có | Indexed | Snapshot scope lúc tạo |
| ProjectId | Lookup TSS_Projects | Có | Indexed | Snapshot scope lúc tạo |
| OldDeviceId | Lookup TSS_Devices | Có | Indexed | Device lỗi; ghi qua OldDeviceIdId |
| OldSerialSnapshot | Text | Có | Indexed | Serial lỗi chuẩn hóa tại lúc tạo; không đổi theo Ticket sau này |
| OwnerId | Lookup TSS_Employees | Có | Indexed | Owner nghiệp vụ; hiển thị TSS_Employees.FullName, fallback Title nếu dữ liệu legacy thiếu FullName |
| VendorId | Lookup TSS_Vendor | Có | Indexed | Prefill từ Device.VendorId, cho phép chọn vendor hợp lệ |
| VendorSrNumber | Text | Không | Indexed | SR do vendor cấp |
| VendorRmaNumber | Text | Không | Indexed | Mã RMA do vendor cấp |
| RmaCreatedAt | DateTime, Date Only | Có | Indexed | Mặc định ngày hiện tại, không được là ngày tương lai |
| SubmittedToVendorAt | DateTime, Date Only | Không | Indexed | Ghi bởi action xác nhận đã gửi vendor |
| VendorProcessingAt | DateTime, Date Only | Không | Indexed | Ghi bởi action xác nhận vendor đang xử lý |
| OutcomeType | Choice | Có | Indexed | Pending, Repair, Replacement |
| Status | Choice | Có | Indexed | Theo state machine tại mục 8 |
| GoodDeviceReceivedAt | DateTime, Date Only | Không | Indexed | Ngày nhận thiết bị đã sửa hoặc thiết bị mới |
| NewSerialCandidate | Text | Không | Indexed | Chỉ nhánh Replacement; chưa là Device canonical trước khi lắp đặt/kiểm tra đạt |
| NewDeviceId | Lookup TSS_Devices | Không | Indexed | Chỉ có sau khi finalize replacement |
| CustomerInstalledAt | DateTime, Date Only | Không | Indexed | Ngày lắp đặt tại khách hàng và xác nhận hoạt động đạt |
| DefectiveDeviceReceivedAt | DateTime, Date Only | Không | Indexed | Ngày nhập kho hàng lỗi; chỉ Replacement |
| DefectiveDeviceReturnedAt | DateTime, Date Only | Không | Indexed | Ngày trả Cisco/vendor; trigger đóng Replacement |
| VendorRejectedAt | DateTime, Date Only | Không | Indexed | Chỉ VendorRejected |
| VendorRejectedReason | Note | Không | Không | Bắt buộc khi VendorRejected |
| CancelledAt | DateTime | Không | Indexed | Chỉ Cancelled |
| CancelledReason | Note | Không | Không | Bắt buộc khi Cancelled |
| ClosedAt | DateTime | Không | Indexed | Chỉ Closed |
| Notes | Note | Không | Không | Ghi chú tổng quát, không thay event history |
| ActiveDeviceKey | Text | Không | Indexed, unique | Khi active: DEVICE:{OldDeviceId}; khi terminal: rỗng |
| OpenOperationKey | Text | Có | Indexed, unique | Chống create trùng |
| ConsistencyState | Choice | Có | Indexed | Consistent, Pending, Failed |
| PendingOperationKey | Text | Không | Indexed | Operation nhiều bước đang chờ retry |
| LastErrorCode | Text | Không | Không | Mã lỗi kỹ thuật an toàn, không lưu secret |

Mỗi Ticket có thể có nhiều RMA. ActiveDeviceKey bảo đảm một Device chỉ có một RMA chưa kết thúc tại cùng thời điểm.

Terminal status gồm Closed, VendorRejected và Cancelled. Khi vào terminal status, ActiveDeviceKey được xóa. Khi reopen, hệ thống phải đặt lại key và kiểm tra unique trước khi cho mở lại.

### 7.2. List TSS_RMAEvents

List bật version history. Nội dung sự kiện đã Completed là append-only.

| Internal name | Kiểu | Required | Index/Unique | Quy tắc |
| --- | --- | --- | --- | --- |
| Title | Text | Có | Indexed | Nhãn dễ đọc gồm RMA code và event type |
| RmaCaseId | Lookup TSS_RMACases | Có | Indexed | RMA liên quan |
| TicketId | Lookup TSS_Tickets | Có | Indexed | Cho phép truy vấn timeline theo Ticket |
| EventType | Text | Có | Indexed | Mã event cố định của domain |
| StatusBefore | Choice | Không | Không | Trạng thái trước action |
| StatusAfter | Choice | Không | Indexed | Trạng thái sau action |
| ActorId | Lookup TSS_Employees | Không | Indexed | Có với actor nội bộ resolve được |
| ActorEmailSnapshot | Text | Có | Indexed | System dùng giá trị system@ctin-tss.local |
| ActorDisplayNameSnapshot | Text | Có | Không | Snapshot hiển thị |
| OccurredAt | DateTime | Có | Indexed | Thời điểm nghiệp vụ |
| Reason | Note | Không | Không | Bắt buộc theo từng action |
| ChangesJson | Note, plain text | Không | Không | Before/after các field thay đổi |
| EvidenceJson | Note, plain text | Không | Không | Metadata attachment RMA-local; với Communication chỉ lưu stable reference/descriptor không có URL; không lưu binary |
| OperationKey | Text | Có | Indexed, unique | Chống chạy sự kiện trùng |
| PersistenceState | Choice | Có | Indexed | Pending, Completed, Failed |
| AttemptCount | Number | Có | Không | Bắt đầu từ 1 |
| LastErrorCode | Text | Không | Không | Mã lỗi retry |

EventType tối thiểu:

- Created.
- Updated.
- SubmittedToVendor.
- VendorProcessingStarted.
- GoodDeviceReceived.
- InstallationVerified.
- ReplacementFinalized.
- DefectiveDeviceReceived.
- DefectiveDeviceReturned.
- Closed.
- VendorRejected.
- Cancelled.
- Reopened.
- OwnerChanged.
- Correction.
- TicketActivityLinked.
- RetryFailed.
- RetryCompleted.

Chỉ PersistenceState, AttemptCount và LastErrorCode được cập nhật trong lúc operation chưa Completed. Sau Completed, correction phải tạo event mới, không sửa event cũ.

### 7.3. TSS_DeviceReplacements

Giữ các field hiện tại:

- OldDeviceId.
- NewSerial.
- ReplacementAt.
- RmaCaseNo.
- TicketId.
- Note.
- ReceiveDate.
- RMACreatedDate.
- DefectReceiveDate.
- DefectReturnDate.
- Owner.

Bổ sung additive:

| Internal name | Kiểu | Required cho row mới | Index/Unique | Quy tắc |
| --- | --- | --- | --- | --- |
| RmaId | Lookup TSS_RMACases | Có | Indexed | Liên kết chính xác tới RMA |
| NewDeviceId | Lookup TSS_Devices | Có | Indexed | Device mới đã tạo |
| ReplacementKey | Text | Có | Indexed, unique | Giá trị RMA:{RmaCaseId} |

Row replacement được tạo khi thiết bị mới đã được lắp đặt và kiểm tra hoạt động đạt. DefectReceiveDate và DefectReturnDate trong row mới không phải nguồn chính của tiến độ RMA; nguồn chính là TSS_RMACases. Không cập nhật hoặc xóa row lineage để che lỗi. Correction tạo audit/event tương ứng.

Mapping row mới:

- ReplacementAt = CustomerInstalledAt.
- ReceiveDate = GoodDeviceReceivedAt.
- RMACreatedDate = RmaCreatedAt định dạng yyyy-MM-dd vì field hiện tại là Text.
- RmaCaseNo = VendorRmaNumber nếu có, nếu chưa có thì dùng Title của RMA.
- NewSerial = serial canonical của NewDeviceId.
- Owner = OwnerId.

### 7.4. Cấu hình environment

Bổ sung đồng bộ vào .env và .env.staging:

- TSS_RMA_CASES_LIST_TITLE=TSS_RMACases
- TSS_RMA_EVENTS_LIST_TITLE=TSS_RMAEvents

Tiếp tục dùng TSS_DEVICE_REPLACEMENTS_LIST_TITLE hiện có.

Không sửa trực tiếp src/config/EnvConfig.ts. File đó phải được Gulp sinh lại từ environment.

### 7.5. Contract tham chiếu Communication

Không bổ sung field Communication vào `TSS_RMACases` hoặc `TSS_RMAEvents`. Quan hệ vật lý chỉ nằm tại `TSS_TicketCommunicationThreads.RmaCaseId`; RMA đọc theo lookup đó.

Projection trung lập:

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

Quy tắc:

- Port không trả raw email body, `.eml` binary hoặc attachment binary.
- `resolveEvidence` chỉ chấp nhận message/attachment thuộc Vendor thread đã liên kết đúng `RmaCaseId` và actor có quyền Communication/Data Scope; không nhận URL tùy ý từ client.
- `EvidenceJson` serialize reference descriptor đã resolve nhưng loại bỏ URL. Khi timeline cần mở evidence, UI gọi lại `listEvidenceCandidates`, khớp theo `referenceKey` và chỉ nhận URL sau khi Communication permission/Data Scope được đánh giá lại. File gốc tiếp tục nằm trong Communication Document Library và giữ immutable/read-only theo contract TKT.
- `Forbidden` không làm lỗi toàn bộ RMA Detail và không lộ subject, recipient, message count hay file URL. `Unavailable` hiển thị lỗi tích hợp có retry nhưng không chặn action RMA không phụ thuộc evidence.

## 8. State machine RMA

### 8.1. Trạng thái

| Internal value | Nhãn hiển thị | Terminal |
| --- | --- | --- |
| Draft | Đang tạo | Không |
| SubmittedToVendor | Đã gửi hãng | Không |
| VendorProcessing | Hãng đang xử lý | Không |
| GoodDeviceReceived | Đã nhận thiết bị tốt | Không |
| InstalledAndVerified | Đã lắp đặt và kiểm tra | Không; Repair không dừng ở status này mà đóng trong cùng operation |
| DefectiveDeviceReceived | Đã nhập kho hàng lỗi | Không |
| Closed | Hoàn tất | Có |
| VendorRejected | Vendor từ chối | Có |
| Cancelled | CTIN hủy | Có |

### 8.2. Nguyên tắc chuyển trạng thái

UI không cung cấp dropdown cho phép chọn Status tùy ý.

Người dùng thực hiện action nghiệp vụ. Service kiểm tra trạng thái hiện tại, quyền, Data Scope, dữ liệu bắt buộc, ETag và chronology; sau đó mới ghi milestone và Status trong cùng use case.

Việc chỉ sửa một field văn bản không tự đổi Status. Việc lưu một milestone có completion rule phải đổi Status theo rule, không để Status và ngày mâu thuẫn.

### 8.3. Transition hợp lệ

| Từ | Action | Đến | Điều kiện chính |
| --- | --- | --- | --- |
| Draft | Xác nhận đã gửi vendor | SubmittedToVendor | Vendor hợp lệ; có ít nhất SR hoặc mã RMA vendor |
| Draft | Hủy | Cancelled | Có rma.cancel và lý do |
| SubmittedToVendor | Xác nhận vendor đang xử lý | VendorProcessing | Có bằng chứng hoặc ghi chú phản hồi |
| SubmittedToVendor | Ghi nhận vendor từ chối | VendorRejected | Có lý do và thời điểm |
| SubmittedToVendor | Hủy | Cancelled | Có quyền và lý do |
| VendorProcessing | Ghi nhận nhận thiết bị tốt | GoodDeviceReceived | Chọn Repair/Replacement, có ngày nhận; Replacement có SN mới |
| VendorProcessing | Ghi nhận vendor từ chối | VendorRejected | Có lý do và thời điểm |
| VendorProcessing | Hủy | Cancelled | Có quyền và lý do |
| GoodDeviceReceived | Xác nhận lắp đặt đạt, Repair | Closed | Giữ serial cũ; có ngày lắp đặt; tạo InstallationVerified rồi Closed trong cùng operation |
| GoodDeviceReceived | Xác nhận lắp đặt đạt, Replacement | InstalledAndVerified | Finalize Device mới và replacement lineage thành công |
| InstalledAndVerified | Ghi nhận nhập kho hàng lỗi | DefectiveDeviceReceived | Có ngày nhập kho |
| DefectiveDeviceReceived | Ghi nhận trả Cisco | Closed | Có ngày trả vendor hợp lệ |
| Terminal | Mở lại | Trạng thái được policy cho phép | Có rma.reopen, lý do, target hợp lệ và ActiveDeviceKey chưa bị chiếm |

Không cho nhảy trực tiếp từ Draft tới Closed bằng cách sửa Status.

Form khởi tạo vẫn hiển thị đủ các field khách hàng yêu cầu. Các milestone chưa phát sinh để trống. Nếu dùng để backfill một hồ sơ đã đi qua nhiều bước, người có rma.correct phải chọn chế độ backfill, cung cấp lý do và hệ thống chạy tuần tự các transition hợp lệ; không ghi trực tiếp Status.

### 8.4. Nhánh Repair

Luồng:

Draft → SubmittedToVendor → VendorProcessing → GoodDeviceReceived → Closed.

Thanh trạng thái hiển thị thêm milestone Đã lắp đặt và kiểm tra trước Hoàn tất.

Khi action xác nhận lắp đặt đạt chạy:

1. Xác minh OutcomeType là Repair.
2. Xác minh NewSerialCandidate trống hoặc bằng đúng OldSerialSnapshot; UI yêu cầu để trống.
3. Xác minh CustomerInstalledAt không trước GoodDeviceReceivedAt.
4. Ghi event InstallationVerified.
5. Chuyển RMA sang Closed và ghi ClosedAt.
6. Không tạo Device mới.
7. Không đổi serial hoặc status của Device cũ.
8. Không tạo TSS_DeviceReplacements.
9. Không yêu cầu ngày nhập kho hàng lỗi hoặc ngày trả Cisco.

### 8.5. Nhánh Replacement

Luồng:

Draft → SubmittedToVendor → VendorProcessing → GoodDeviceReceived → InstalledAndVerified → DefectiveDeviceReceived → Closed.

Quy tắc:

- Vendor nói sẽ đổi thiết bị chưa làm thay đổi dữ liệu MDM.
- NewSerialCandidate chỉ là dữ liệu trên RMA trước khi lắp đặt/kiểm tra.
- Khi nhận thiết bị mới, hệ thống chuẩn hóa và cảnh báo trùng nhưng chưa tạo Device canonical.
- Khi lắp đặt và kiểm tra đạt, MDM replacement operation mới tạo Device mới, thêm vào Project, chuyển Device cũ sang Replaced và tạo lineage.
- InstalledAndVerified chưa đóng RMA.
- DefectiveDeviceReturnedAt, tức Ngày trả Cisco, là trigger đóng RMA Replacement.
- Ngày trả Cisco không tự resolve hoặc close Ticket.

### 8.6. Vendor từ chối

VendorRejected yêu cầu:

- Thời điểm phản hồi.
- Lý do.
- Bằng chứng nếu có.

RMA chuyển terminal, ActiveDeviceKey được giải phóng. Ticket không tự đổi trạng thái. Nhân sự CTIN mở Ticket và chọn phương án xử lý tiếp theo.

### 8.7. CTIN hủy

Cancelled yêu cầu permission rma.cancel, xác nhận và lý do. Hủy không xóa dữ liệu, không xóa event và không cancel Ticket.

### 8.8. Mở lại và correction

- VendorRejected hoặc Cancelled mở lại về trạng thái non-terminal cuối cùng trước khi kết thúc.
- Closed Repair chỉ mở lại về GoodDeviceReceived.
- Closed Replacement chỉ mở lại về InstalledAndVerified hoặc DefectiveDeviceReceived, do actor chọn từ danh sách policy cho phép.
- Mở lại không xóa event hoặc lineage.
- Nếu ActiveDeviceKey đã thuộc RMA khác, mở lại bị chặn.
- Sửa Owner, SR, mã RMA hoặc Notes trước terminal dùng rma.update.
- Sửa serial, outcome, milestone đã xác nhận, dữ liệu terminal hoặc scope snapshot dùng rma.correct, bắt buộc reason và before/after event.

## 9. Quy tắc ngày

Các field milestone là ngày nghiệp vụ, hiển thị theo Asia/Ho_Chi_Minh và cấu hình SharePoint Date Only.

Không chấp nhận ngày tương lai.

Các ngày đã có phải tạo thành chuỗi không giảm:

RmaCreatedAt ≤ SubmittedToVendorAt ≤ VendorProcessingAt ≤ GoodDeviceReceivedAt ≤ CustomerInstalledAt.

Với Replacement:

CustomerInstalledAt ≤ DefectiveDeviceReceivedAt ≤ DefectiveDeviceReturnedAt.

Cho phép nhiều mốc cùng một ngày.

Không bắt buộc field ở bước sau khi bước đó chưa phát sinh. Không dùng ngày giả để vượt validation.

Backfill ngày quá khứ được phép theo chronology. Backfill vượt trạng thái hiện tại cần rma.correct và reason.

## 10. Contract Device, SN và Project

### 10.1. Điều kiện mở RMA

RMA chỉ được tạo khi:

- Ticket tồn tại và đang ở Assigned, InProgress, Waiting, Resolved hoặc PendingApproval.
- Ticket có CustomerId và ProjectId.
- Device lỗi thuộc TSS_Projects.DeviceId của đúng Project trên Ticket.
- Device có serial hợp lệ.
- Device chưa có RMA active.
- Actor có rma.create trong Data Scope của Ticket/Project.

Picker SN lỗi liệt kê các Device đang hoạt động, thuộc đúng Project và chưa có RMA active. Nếu Ticket có DeviceId hợp lệ, form preselect Device đó nhưng người dùng vẫn được chọn Device khác trong cùng Project để một Ticket có thể tạo nhiều RMA cho nhiều thiết bị. Việc chọn Device khác không sửa DeviceId/SerialNumber trên Ticket. Nếu Ticket đang OutOfScope, NeedsReview hoặc có Project/Device mismatch theo contract SN hiện hữu, chặn tạo RMA và hướng người dùng sửa scope trước.

### 10.2. Ticket giữ SN lỗi ban đầu

RMA không cập nhật các field sau trên TSS_Tickets:

- DeviceId.
- DeviceCode.
- SerialNumber.
- DeviceSnapshotJson.

Ticket luôn phản ánh thiết bị gây ra yêu cầu ban đầu. Thiết bị thay thế được hiển thị bằng quan hệ RMA/NewDeviceId/TSS_DeviceReplacements.

### 10.3. Tạo Device mới

Khi finalize Replacement:

1. Chuẩn hóa NewSerialCandidate bằng contract SN chung của MDM.
2. Kiểm tra serial không trùng theo resolver/repository MDM hiện hành.
3. Tạo DeviceCode xác định được từ RMA, dạng RMA-{RmaCaseId}; retry phải tìm và tái sử dụng Device này.
4. Tạo Device mới với:
   - SerialNumberNormalized = serial đã chuẩn hóa.
   - DeviceName = DeviceName của Device cũ.
   - PartNumber = PartNumber của Device cũ.
   - InstallationLocation = InstallationLocation của Device cũ.
   - VendorId = VendorId của RMA.
   - Status = Đang hoạt động.
   - SupportStartAt và SupportEndAt không tự sao chép; để trống nếu vendor không cung cấp chính sách mới.
5. Thêm ID Device mới vào TSS_Projects.DeviceId mà không xóa ID Device cũ.
6. Chuyển Device cũ sang Choice Thay thế.
7. Tạo đúng một TSS_DeviceReplacements theo ReplacementKey.
8. Ghi NewDeviceId vào RMA.

Sau bước này, tra cứu bằng SN mới phải trả Device mới, Project hiện tại và Customer của Project để tự điền luồng Ticket. Tra cứu SN hoạt động mặc định không trả Device cũ có status Thay thế.

### 10.4. Ranh giới với task mapping SN

RMA không tự xây normalize, duplicate resolver hoặc logic SN → Device → Project → Customer riêng.

RMA gọi contract MDM dùng chung. Thay đổi về cách Ticket xử lý OutOfScope, NeedsReview hoặc sửa scope sau khi tạo Ticket thuộc task mapping SN.

Nếu scope Ticket được sửa sau khi RMA đã tạo, RMA không âm thầm đổi CustomerId, ProjectId hoặc OldDeviceId. Correction cần quyền, lý do và event.

## 11. Tích hợp Ticket và SLA

### 11.1. Waiting Vendor

Mở hoặc gửi RMA không tự chuyển Ticket sang Waiting.

Khi CTIN thực sự không thể tiếp tục, người dùng thực hiện transition trên Ticket:

- Status = Waiting.
- WaitingReason = Vendor.

RMA Detail chỉ hiển thị trạng thái Ticket/SLA và liên kết mở Ticket. RMA Service không gọi trực tiếp Ticket status mutation.

### 11.2. Pause SLA

WaitingReason Vendor không tự pause SLA.

Policy/gateway hiện hành chỉ nhận pause reason `Customer` hoặc `ApprovedHold`; reason `Vendor` trả về mà không tạo pause request. Vì vậy trong phạm vi MVP này, Ticket `Waiting/Vendor` vẫn tiếp tục tính SLA.

Nếu BA phê duyệt cho phép pause Vendor trong tương lai, phải tạo change riêng cho Ticket/SLA policy, action/approval, event và test. RMA không có port ghi SLA và không được tự gửi pause request để vượt policy hiện hành.

Khi CTIN có công việc tiếp theo, người dùng chuyển Ticket về InProgress. SLA đang pause được resume bằng workflow SLA hiện hữu và deadline được cộng bù theo Business Calendar.

Vendor chỉ xác nhận đã nhận case nhưng CTIN vẫn chưa làm được gì thì Ticket tiếp tục Waiting. Vendor yêu cầu thêm log hoặc kiểm tra thì Ticket về InProgress khi kỹ thuật thực sự bắt đầu làm. Sau khi gửi đủ thông tin và tiếp tục chờ, Ticket có thể quay lại Waiting bằng một transition mới.

### 11.3. Ticket Activity

Các event RMA quan trọng tạo TSS_TicketActivities với:

- ActivityType = Worklog, là Choice hiện hữu dùng cho cập nhật công việc; Content bắt đầu bằng [RMA] để phân biệt.
- Content mô tả RMA code, action, status và serial liên quan.
- OccurredAt lấy từ RMA event.
- IdempotencyKey = RMA:{RmaCaseId}:{OperationKey}:TICKET.
- LinksJson chứa RmaCaseId và đường dẫn mở RMA.
- PersistenceState theo contract hiện hữu.

Không thêm Choice ActivityType mới trong MVP.

### 11.4. Vendor Communication

Luồng inbound:

```text
Power Automate/Graph -> TKT Communication message/archive
                    -> thông báo người phụ trách
                    -> người dùng xác minh
                    -> RMA action/service/policy
                    -> RMA Event + optional Ticket Activity
```

- RMA không subscribe email để tự mutation và không có method xử lý raw message.
- Trạng thái `Có phản hồi mới` là presentation state của Communication, không phải RMA status.
- Chỉ action RMA được actor gửi sau khi review mới thay đổi `TSS_RMACases`/`TSS_RMAEvents`.
- Việc Ticket cần về `InProgress` hoặc tiếp tục `Waiting` vẫn là action Ticket riêng theo mục 11.1/11.2.

## 12. Lịch sử và audit

Sử dụng hai lớp:

1. SharePoint Version History là lớp kiểm toán kỹ thuật dự phòng trên TSS_RMACases và TSS_RMAEvents.
2. TSS_RMAEvents là lịch sử nghiệp vụ chính được UI hiển thị và dùng để truy vấn/báo cáo.

Version History không thay TSS_RMAEvents vì nó không biểu diễn ổn định event type, reason, operation key, trạng thái trước/sau và liên kết Ticket.

Mọi thay đổi quan trọng ghi:

- Actor.
- Thời gian.
- Action.
- Status trước/sau.
- Before/after các field bị đổi.
- Reason khi bắt buộc.
- OperationKey.
- Bằng chứng hoặc link nếu có.

Với evidence từ Communication, `EvidenceJson` chỉ giữ descriptor không có URL đã được `IRmaVendorCommunicationPort.resolveEvidence` xác minh. Không copy `.eml`, body hoặc attachment binary vào RMA Event; URL được resolve lại lúc xem theo permission hiện tại và không sửa event Completed khi file Communication thay đổi trạng thái archive.

## 13. RBAC

### 13.1. Permission Action mới

- rma.read.
- rma.create.
- rma.update.
- rma.transition.
- rma.assign.
- rma.cancel.
- rma.reopen.
- rma.correct.

Service deny by default. Có quyền SharePoint Site không thay thế permission ứng dụng. UI ẩn/disable action không thay kiểm tra tại Service.

### 13.2. Mapping vào Permission Set hiện có

| Permission Set | RMA action |
| --- | --- |
| TKT_SUPPORT_ENGINEER | read, create, update, transition |
| TKT_TEAM_LEAD | toàn bộ tám action |
| TKT_DISPATCHER | read, assign |
| MDM_Support_Engineer | read |
| MDM_PROJECT_OWNER | read theo Project scope |
| REP_LEADERSHIP_VIEWER | read |
| ADM_SYS_ADMIN | toàn bộ tám action để quản trị/sự cố |

ADM_COORDINATOR không nhận quyền RMA mặc định. Nếu một nhân sự Điều phối cần vận hành RMA, gán thêm Permission Set TKT_DISPATCHER thay vì mở rộng quyền ADM.

MDM_Support_Engineer tiếp tục dùng mdm.device.manage và mdm.serial.replace để xử lý lỗi dữ liệu Device/SN; rma.read chỉ cho phép xem hồ sơ liên quan.

### 13.3. Người tham gia thực tế

RMA bình thường chỉ cần Support Engineer/Owner.

Team Lead chỉ tham gia khi:

- Hủy.
- Mở lại.
- Correction dữ liệu đã xác nhận.
- Đổi Owner nếu chính sách yêu cầu.
- Phê duyệt pause SLA bằng quyền SLA riêng.

Người quản lý dữ liệu chỉ tham gia khi serial trùng, Project/Device sai hoặc cần correction MDM.

System Admin quản lý permission/configuration và xử lý sự cố đặc biệt; không phải actor thường xuyên và không bypass Data Scope/business rule.

Vendor không có quyền đăng nhập.

Quyền `rma.read` không tự cấp `ticket.communication.view`; quyền `ticket.communication.view` hoặc `ticket.communication.vendor.send` không tự cấp `rma.update`/`rma.transition`. RMA Detail chỉ gọi Communication port sau khi RMA access đã hợp lệ; adapter tiếp tục đánh giá quyền Communication và Data Scope trước khi trả summary/link/evidence.

### 13.4. Lưu ý từ audit hiện trạng

Audit ngày 2026-08-27 có failCount bằng 0 nhưng warningCount là 96. Hiện có 17 Assignment dùng ADM_SYS_ADMIN và chỉ một Assignment MDM_Support_Engineer; nhiều Permission Set nghiệp vụ chưa có Assignment active.

Trước UAT/go-live phải:

- Migration action rma.* và mapping idempotent.
- Rà soát Assignment thực tế.
- Không yêu cầu người dùng nghiệp vụ giữ ADM_SYS_ADMIN chỉ để xử lý RMA.
- Chạy lại audit permission và xử lý duplicate Assignment.

## 14. UI và UX

### 14.1. Nút RMA trên Ticket

Ticket Detail có nút Tạo RMA khi ViewModel xác định actor có rma.create.

Nếu actor có quyền nhưng Ticket thiếu điều kiện, nút hiển thị disabled kèm lý do cụ thể. Nếu actor không có quyền, không hiển thị action.

Bấm nút mở Panel Fluent UI v8.

Nhóm Liên kết nguồn, chỉ đọc:

- Ticket code.
- Customer.
- Project.

Nhóm Khởi tạo:

- Owner, required; prefill PrimaryAssignee nếu phân giải được TSS_Employees, nếu không dùng current employee.
- Vendor, required; prefill từ Device.
- SR, optional khi lưu nháp.
- Mã RMA vendor, optional khi lưu nháp.
- Ngày tạo RMA, required, mặc định hôm nay.
- SN lỗi, required, chọn từ Device đúng Project.

Nhóm Mốc có thể đã phát sinh:

- Kết quả xử lý: Chưa xác định, Sửa thiết bị cũ hoặc Đổi thiết bị.
- Ngày nhận thiết bị tốt.
- SN mới.
- Ngày lắp đặt khách hàng.
- Ngày nhập kho hàng lỗi.
- Ngày trả Cisco.

Mốc tương lai để trống. Nếu người dùng nhập dữ liệu backfill vượt Draft, hệ thống yêu cầu rma.correct, reason và chạy transition tuần tự; không ghi Status trực tiếp.

Form có visible label, local validation, validation summary, disabled/loading submit và giữ nguyên dữ liệu khi lưu lỗi.

### 14.2. Menu RMA riêng

Sidebar hiển thị mục RMA độc lập. Không đặt chức năng này thành một tab khó tìm bên trong MDM.

Về composition, dùng route hiện có /assets với query section=rma để không sửa src/core.

Menu chỉ hiển thị khi actor có rma.read.

### 14.3. Danh sách RMA

Tìm kiếm:

- Mã RMA nội bộ.
- SR.
- Mã RMA vendor.
- Ticket code.
- SN lỗi.
- SN mới.

Bộ lọc:

- Status.
- OutcomeType.
- Owner.
- Vendor.
- Customer.
- Project.
- Ngày tạo.
- Ngày cập nhật.

Cột desktop tối thiểu:

- Mã RMA.
- SR/mã vendor.
- Ticket.
- Customer/Project.
- Owner.
- SN lỗi.
- SN mới.
- Kết quả.
- Status.
- Bước tiếp theo.
- Số ngày đang mở.
- Modified.

Không query không giới hạn. Dùng page size nhỏ hơn 5.000 và nextLink. Tránh OData ne.

### 14.4. RMA Detail

Các khu vực:

1. Header: RMA code, status text/badge, Owner, action hợp lệ.
2. Thanh trạng thái.
3. Thông tin vendor: Vendor, SR, vendor RMA number.
4. Ticket/SLA card: Ticket status, WaitingReason, SLA state/deadline, link mở Ticket.
5. Thiết bị: Device/SN lỗi, kết quả, NewSerialCandidate, NewDevice link.
6. Milestone dates.
7. Notes và evidence.
8. Timeline TSS_RMAEvents.
9. Consistency/retry alert khi operation Pending hoặc Failed.
10. Card `Trao đổi với hãng`: loading, error/retry, empty hoặc permission state; khi được phép hiển thị trạng thái thread, thời điểm inbound/outbound gần nhất, dấu hiệu phản hồi mới và link mở đúng Vendor thread.

Action được ViewModel cung cấp theo permission và state; Component không tự ghép action.

Card Communication không render raw `.eml` hoặc HTML chưa sanitize. SR/mã RMA hiển thị từ `TSS_RMACases`, không lấy một bản editable khác từ thread. Dialog action RMA có thể mở picker evidence chỉ khi port trả candidate hợp lệ; lưu action vẫn qua RMA Service/Policy.

### 14.5. Thanh trạng thái

Nhánh chưa xác định kết quả:

Đang tạo → Đã gửi hãng → Hãng đang xử lý → Chờ xác định sửa/đổi.

Nhánh Repair:

Đang tạo → Đã gửi hãng → Hãng đang xử lý → Đã nhận thiết bị sửa → Đã lắp đặt/kiểm tra → Hoàn tất.

Nhánh Replacement:

Đang tạo → Đã gửi hãng → Hãng đang xử lý → Đã nhận thiết bị mới → Đã lắp đặt/kiểm tra → Đã nhập kho hàng lỗi → Hoàn tất.

Mỗi bước hiển thị:

- Nhãn.
- Icon.
- Trạng thái completed/current/pending.
- Ngày nếu đã có.

Không dùng màu làm tín hiệu duy nhất. VendorRejected và Cancelled hiển thị nhánh kết thúc riêng cùng reason, không tô như đã hoàn thành toàn bộ milestone.

### 14.6. Liên kết tại MDM

Device Detail chỉ hiển thị lịch sử RMA/replacement và link sang RMA Detail. Không đặt thao tác vận hành đầy đủ vào MDM.

Device picker mặc định chỉ hiển thị Đang hoạt động. Bộ lọc lịch sử cho phép xem Thay thế.

### 14.7. Responsive

- Mobile, nhỏ hơn hoặc bằng 768px: danh sách dạng card, form một cột, action không tràn, status bar dọc hoặc cuộn ngang có label.
- Tablet, 769px đến 1024px: bảng rút gọn, detail chia nhóm một hoặc hai cột.
- Desktop, từ 1025px: DetailsList đầy đủ và detail nhiều cột.

Checkpoint test tối thiểu: 375px, 768px, 1024px và 1440px.

Mọi data screen có loading, error với retry, empty state. Consequential action có confirm. Icon-only action có accessible name. Focus bàn phím luôn nhìn thấy.

## 15. Thông báo

MVP tạo notification nội bộ cho các sự kiện:

- Created hoặc OwnerChanged: gửi Owner hiện tại; OwnerChanged đồng thời thông báo Owner cũ.
- GoodDeviceReceived: gửi Owner để tiếp tục xử lý/lắp đặt.
- VendorRejected: gửi Owner và các Team Lead hợp lệ trong Data Scope.
- Operation Failed: gửi Owner và người thực hiện để retry.

Không tự gửi email cho vendor từ RMA MVP.

Thông báo có email hãng mới do TKT Communication tạo. RMA không enqueue notification thứ hai cho cùng inbound message và không coi notification đó là bằng chứng action đã xảy ra.

Notification chỉ được enqueue sau khi dữ liệu nghiệp vụ bắt buộc của action đã lưu thành công. Notification dùng idempotency key:

RMA:{RmaCaseId}:{OperationKey}:NOTIFY:{RecipientKey}.

Lỗi notification không rollback RMA, Device hoặc Ticket Activity. Outbox giữ trạng thái retry; retry không được tạo notification trùng.

Không triển khai cảnh báo RMA quá hạn theo lịch trong MVP này vì chưa có ngưỡng thời gian/vendor SLA được phê duyệt.

## 16. Idempotency, consistency và concurrency

### 16.1. Create RMA

Client tạo OpenOperationKey trước khi gửi. Repository tạo TSS_RMACases với OpenOperationKey unique và ActiveDeviceKey unique.

Nếu request retry:

- Tìm theo OpenOperationKey.
- Nếu đã có case, trả case đó.
- Không tạo case hoặc event Created thứ hai.

Nếu hai người cùng mở RMA cho một Device, unique ActiveDeviceKey cho phép chỉ một case active thành công. Người còn lại nhận lỗi nghiệp vụ có link tới RMA đang tồn tại.

### 16.2. Optimistic concurrency

Mọi update dùng ETag/If-Match của bản ghi đã đọc.

Nếu ETag stale:

- Không ghi đè.
- Trả lỗi concurrent update.
- UI giữ draft và yêu cầu tải dữ liệu mới trước khi thử lại.

Service luôn đọc lại state và permission ngay trước mutation quan trọng.

### 16.3. Finalize Replacement

SharePoint REST không có transaction nhiều list, nên use case dùng operation log idempotent:

1. Tạo hoặc lấy TSS_RMAEvents có OperationKey unique, state Pending.
2. Đọc lại RMA, Ticket, Project, old Device và ETag.
3. Kiểm tra permission, state, chronology, Project membership và SN.
4. Tìm DeviceCode RMA-{RmaCaseId}; nếu retry và Device đúng đã tồn tại thì tái sử dụng.
5. Nếu chưa có, tạo Device mới qua MdmReplacementPort.
6. Bảo đảm Device mới có trong Project.DeviceId; append nếu thiếu, không xóa old Device.
7. Tạo TSS_DeviceReplacements theo ReplacementKey; nếu đã có đúng dữ liệu thì tái sử dụng.
8. Chuyển old Device sang Thay thế.
9. Cập nhật RMA.NewDeviceId, Status InstalledAndVerified và ConsistencyState Consistent.
10. Hoàn tất RMA event.
11. Ghi Ticket Activity idempotent.

Không báo thành công trước bước 10. Ticket Activity có thể được retry bằng cùng operation key; UI phải hiển thị cảnh báo nếu activity link chưa Completed nhưng không được chạy lại device mutation.

Nếu lỗi:

- Case có ConsistencyState Failed.
- Event giữ Failed, AttemptCount và LastErrorCode.
- Retry chạy lại cùng OperationKey và bỏ qua bước đã hoàn thành đúng.
- Không rollback bằng cách xóa Device hoặc lineage đã tạo.

### 16.4. Hoàn tất RMA

Repair:

- InstallationVerified và Closed thuộc cùng operation.
- Retry không tạo hai event đóng.

Replacement:

- DefectiveDeviceReturnedAt và Closed thuộc cùng operation.
- Chỉ đóng khi NewDeviceId, lineage và các milestone bắt buộc tồn tại.
- Nếu xóa/sửa ngày trả Cisco sau Closed, phải dùng rma.correct; không tự mở lại âm thầm.

## 17. Error contract

Service trả mã lỗi nghiệp vụ ổn định để ViewModel ánh xạ thông báo tiếng Việt:

- RMA_PERMISSION_DENIED.
- RMA_OUT_OF_SCOPE.
- RMA_TICKET_TERMINAL.
- RMA_TICKET_SCOPE_INCOMPLETE.
- RMA_DEVICE_PROJECT_MISMATCH.
- RMA_ACTIVE_CASE_EXISTS.
- RMA_INVALID_TRANSITION.
- RMA_REQUIRED_FIELD_MISSING.
- RMA_INVALID_DATE_ORDER.
- RMA_FUTURE_DATE_NOT_ALLOWED.
- RMA_REPAIR_NEW_SERIAL_NOT_ALLOWED.
- RMA_REPLACEMENT_NEW_SERIAL_REQUIRED.
- RMA_NEW_SERIAL_DUPLICATE.
- RMA_CONCURRENT_UPDATE.
- RMA_REOPEN_DEVICE_BUSY.
- RMA_OPERATION_PENDING.
- RMA_OPERATION_FAILED.
- RMA_COMMUNICATION_UNAVAILABLE.
- RMA_COMMUNICATION_PERMISSION_DENIED.
- RMA_COMMUNICATION_REFERENCE_INVALID.

UI không hiển thị raw SharePoint response, token, request digest hoặc stack trace. Log kỹ thuật được giới hạn và không chứa secret.

## 18. Query và SharePoint contract

- Lookup/User đọc bằng select thuộc tính con và expand lookup.
- Lookup ghi qua InternalNameId với numeric ID.
- OwnerId là Lookup TSS_Employees, không phải Person; không gọi ensureUser để ghi OwnerId.
- Nếu một field User/Person được thêm trong implementation, phải ensureUser từ email trước khi ghi FieldNameId.
- Query danh sách dùng index Status, ProjectId, OwnerId, TicketId, OldDeviceId, NewSerialCandidate và các mốc ngày.
- Pagination đi theo nextLink.
- Không dùng top lớn hơn hoặc bằng 5.000.
- Không dùng OData ne trên list lớn.
- Mapper chịu trách nhiệm map Choice tiếng Việt của Device sang domain Operating/Replaced.

## 19. Kiểm thử

### 19.1. Unit test policy

- Mỗi transition hợp lệ và không hợp lệ.
- Completion Repair sau lắp đặt/kiểm tra.
- Completion Replacement chỉ sau ngày trả Cisco.
- Date chronology, cùng ngày, ngày tương lai và backfill.
- Repair không chấp nhận SN mới.
- Replacement bắt buộc SN mới.
- Một Device một RMA active.
- Reopen target và ActiveDeviceKey conflict.
- Mapping Permission Action/Data Scope.
- Status bar model cho Pending, Repair, Replacement, Rejected và Cancelled.
- Email inbound không phải transition trigger và không tạo RMA Event nếu chưa có action người dùng.

### 19.2. Repository test

- Đúng list title và internal field.
- select/expand lookup child cho Ticket, Project, Device, Owner, Vendor.
- Lookup payload dùng FieldNameId.
- Choice mapping domain/SharePoint.
- Date-only serialization không lệch ngày theo Asia/Ho_Chi_Minh.
- Pagination nextLink.
- ETag/If-Match conflict.
- Unique key conflict được map sang lỗi nghiệp vụ.

### 19.3. Service/integration test

- Create idempotent theo OpenOperationKey.
- Hai request đồng thời cùng Device chỉ tạo một active RMA.
- Repair không tạo Device/lineage.
- Replacement tạo một Device mới, giữ old Device trong Project và append new Device.
- Replacement chuyển old Device sang Thay thế.
- Retry sau mỗi điểm lỗi không tạo trùng Device, Project link, lineage, event hoặc Ticket Activity.
- Notification intent dùng key ổn định và retry không gửi trùng.
- VendorRejected/Cancelled không đổi Ticket.
- RMA status update không gọi SLA mutation.
- Ticket giữ DeviceId/SerialNumber ban đầu.
- SN mới resolve đúng Device → Project → Customer.
- Communication adapter chỉ đọc thread theo `RmaCaseId`, deny-by-default, không lộ metadata khi thiếu quyền và không có method mutation.
- Evidence reference chỉ resolve khi message/attachment thuộc linked Vendor thread và actor có quyền; URL tùy ý hoặc reference khác RMA bị từ chối.

### 19.4. ViewModel/UI test

- Nút RMA theo permission và eligibility.
- Prefill Ticket/Customer/Project/Device/Owner/Vendor.
- Loading, error/retry, empty.
- Validation tại field và summary.
- Submit disabled/loading.
- Action chỉ xuất hiện theo state/permission.
- Search/filter list.
- Status bar đủ label/icon/date.
- Keyboard, focus và accessible name.
- Layout 375, 768, 1024 và 1440px.
- Communication card có loading, retryable error, empty, forbidden và available state; forbidden không lộ subject/recipient/file URL.

### 19.5. Regression test

- Ticket SN mapping hiện hữu không bị thay thế.
- Ticket WaitingReason Vendor vẫn không tự pause SLA.
- Ticket Resolve/Close không phụ thuộc ngày trả Cisco.
- Existing MDM Assets page và Device lookup tiếp tục hoạt động.
- Existing TSS_DeviceReplacements reader tương thích với field additive.
- Mock runtime không được dùng nhầm trong SharePoint production composition.

## 20. Tiêu chí nghiệm thu

### AC-01 — Tạo RMA

Given Ticket hợp lệ, Project có Device lỗi và actor có rma.create, when bấm Tạo RMA và lưu, then tạo đúng một TSS_RMACases và event Created liên kết đúng Ticket/Customer/Project/Device.

### AC-02 — Chống trùng

Given Device đã có RMA active, when tạo RMA khác cho cùng Device, then hệ thống chặn và chỉ ra RMA hiện hữu.

### AC-03 — Nhiều thiết bị

Given Ticket liên quan hai Device khác nhau, when tạo RMA cho từng Device, then Ticket có hai RMA hợp lệ.

### AC-04 — Repair

Given vendor trả đúng thiết bị/serial cũ, when nhận thiết bị, lắp đặt và xác nhận hoạt động đạt, then RMA Closed; không có Device mới và không có TSS_DeviceReplacements.

### AC-05 — Replacement trước lắp đặt

Given vendor mới xác nhận sẽ đổi hoặc CTIN mới nhập NewSerialCandidate, then chưa tạo Device canonical, chưa đổi old Device và chưa sửa Ticket.

### AC-06 — Replacement sau lắp đặt

Given thiết bị mới đã nhận và kiểm tra SN không trùng, when xác nhận lắp đặt hoạt động đạt, then tạo một Device mới Operating, thêm vào cùng Project, giữ old Device trong Project ở Replaced và tạo một lineage.

### AC-07 — Tra cứu SN mới

Given AC-06 hoàn tất, when tìm theo SN mới, then resolver trả Device mới và tự phân giải đúng Project/Customer.

### AC-08 — Đóng Replacement

Given Replacement đã lắp đặt và hàng lỗi đã nhập kho, when nhập ngày trả Cisco hợp lệ, then RMA Closed. Ticket không tự đổi trạng thái.

### AC-09 — Hai vòng đời

Given dịch vụ khách hàng đã khôi phục nhưng RMA Replacement chưa trả Cisco, when Ticket được resolve/close, then Ticket và SLA ghi nhận mốc của Ticket; RMA vẫn active.

### AC-10 — Waiting/SLA

Given Ticket phải chờ vendor, when actor chuyển Ticket sang Waiting/Vendor theo policy hiện hành, then SLA tiếp tục chạy và RMA không gọi pause/resume. Chỉ thay đổi kết quả này khi có change Ticket/SLA riêng được BA phê duyệt.

### AC-11 — Vendor từ chối

Given vendor từ chối, when actor nhập reason và evidence, then RMA VendorRejected, ActiveDeviceKey được giải phóng và Ticket không tự đóng.

### AC-12 — CTIN hủy

Given actor có rma.cancel, when xác nhận hủy với reason, then RMA Cancelled, lịch sử còn nguyên và Ticket không bị cancel.

### AC-13 — Audit

Given một action quan trọng thành công, when mở timeline, then thấy actor, time, event type, status before/after, reason nếu cần và changes.

### AC-14 — Retry

Given finalize Replacement lỗi sau khi tạo Device mới, when retry cùng OperationKey, then tái sử dụng Device đó và không tạo dữ liệu/notification trùng.

### AC-15 — Concurrent update

Given hai người mở cùng một version RMA, when người thứ nhất lưu trước, then người thứ hai nhận conflict và không ghi đè.

### AC-16 — Phân quyền

Given Support Engineer đúng scope, then xử lý được luồng bình thường. Team Lead/Admin không bắt buộc tham gia nếu không có pause approval, cancel, reopen, correction hoặc lỗi dữ liệu.

### AC-17 — Menu

Given actor có rma.read, when mở sidebar, then thấy menu RMA riêng và truy cập danh sách. MDM chỉ hiển thị liên kết lịch sử RMA tại Device.

### AC-18 — Responsive/accessibility

Given mỗi breakpoint bắt buộc, when dùng danh sách/form/detail/status bar bằng chuột và bàn phím, then nội dung không mất, action không tràn, focus rõ và status không chỉ dựa vào màu.

### AC-19 — Liên kết Vendor thread

Given Vendor thread có `RmaCaseId` đúng và actor có `rma.read` cùng permission Communication trong Data Scope, when mở RMA Detail, then card Hãng hiển thị summary và link đúng thread; `TSS_RMACases` không có lookup ngược và RMA core không import TKT implementation.

### AC-20 — Email không tự đổi nghiệp vụ

Given email hãng mới được lưu vào Vendor thread, when chưa có actor xác minh/thực hiện action RMA, then RMA status, RMA Events, Ticket status và SLA không thay đổi. Khi actor thực hiện action hợp lệ, mutation mới đi qua RMA Service/Policy và audit hiện hữu.

### AC-21 — Evidence và phân quyền

Given actor chọn email/attachment làm evidence, when reference thuộc đúng linked thread và actor có quyền, then `EvidenceJson` lưu descriptor không chứa file URL còn `.eml`/body/binary ở Communication library; URL chỉ được resolve khi xem và permission vẫn hợp lệ. Reference sai RMA hoặc thiếu permission bị từ chối mà không lộ metadata; RMA action không phụ thuộc evidence vẫn hoạt động khi Communication unavailable nếu policy không bắt buộc evidence.

## 21. Triển khai theo phase

Implementation plan phải chia thành các phase có thể kiểm thử độc lập:

1. Schema và environment contract.
2. Domain model, policy, RBAC action catalog.
3. SharePoint repositories và mapper.
4. RMA Service, idempotency và event history.
5. Ticket Detail launcher/form khởi tạo.
6. Menu, RMA List, RMA Detail và status bar.
7. Repair flow.
8. Replacement/MDM integration.
9. Ticket activity và SLA read-only integration.
10. Permission migration/audit, regression, responsive và accessibility.
11. TKT Communication read port, RMA Detail card, evidence reference, permission isolation và email-no-mutation regression; chỉ bật sau khi Communication contract/runtime đã được provision.

Mỗi phase phải có focused test. Apply schema hoặc permission lên SharePoint là thao tác vận hành riêng, dry-run trước và không tự chạy trong task code nếu người dùng chưa yêu cầu.

## 22. Rủi ro và biện pháp

### 22.1. Serial đã có unique constraint nhưng vẫn phải dùng contract MDM

Snapshot hiện hành xác nhận `TSS_Devices.SerialNumberNormalized` là indexed và unique. RMA vẫn phải gọi contract MDM hiện hữu để normalize, kiểm tra trùng, tạo Device bằng operation/device code xác định và xác minh SN → Device → Project → Customer. Không sửa constraint hoặc fork thuật toán mapping SN trong task này.

### 22.2. SharePoint không có transaction nhiều list

Dùng OperationKey, event Pending/Failed/Completed, deterministic key và retry từng bước. Không rollback bằng xóa dữ liệu đã tạo.

### 22.3. Worktree đang có thay đổi không liên quan

Implementation phải tránh ghi đè thay đổi hiện có, đặc biệt các file MDM/Assets đang sửa hoặc conflict. Chỉ sửa file đúng scope sau khi đọc trạng thái thực tế.

### 22.4. Code RMA cũ đang tồn tại một phần

Existing assets RMA model/repository/UI chỉ hỗ trợ state model hẹp. Đã xác minh production SharePoint composition vẫn dùng mock runtime cho Ticket RMA, còn MDM dùng repository thật trên `TSS_DeviceReplacements`. Implementation plan phải cut over cả hai consumer về một RMA runtime duy nhất và sửa baseline test legacy; không để hai nguồn dữ liệu cùng hoạt động.

### 22.5. Permission Assignment hiện trạng quá rộng

Không dùng ADM_SYS_ADMIN như workaround. Trước UAT phải gán Permission Set nghiệp vụ và chạy lại audit.

### 22.6. TKT Communication là dependency TO-BE

Không provision `TSS_TicketCommunicationThreads` hoặc Document Library Communication trong RMA schema migration. RMA core hoạt động khi integration chưa bật; deployment chỉ bật card sau khi TKT Communication schema migration/runtime và permission đã sẵn sàng. Không tạo RMA-local conversation store làm fallback.

### 22.7. Evidence link và archive có vòng đời riêng

`.eml`, body và attachment do Communication sở hữu, có thể có trạng thái archive/retry riêng. RMA lưu stable reference đã xác minh và hiển thị unavailable khi file chưa sẵn sàng; không sửa/xóa RMA Event Completed để đồng bộ trạng thái file, không copy binary để che lỗi link.

## 23. Nguồn tham chiếu

- .docs/documents/tss-srs-v2-ai-context.md.
- .docs/analysis/2026-08-27-rma-ticket-sla-mvp-analysis.md.
- .docs/analysis/2026-08-28-int-email-intake-and-tkt-communication-analysis.md.
- .docs/analysis/2026-08-27-ticket-serial-first-and-scope-correction-analysis.md.
- .docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json.
- .docs/knowledge/sharepoint/ADM/permission/tss-permission-audit-20260827170627Z.json.
- Tài liệu khách hàng C:\Users\ASUS\Downloads\RMA Task.docx.
- Ảnh bảng field RMA và các quyết định được người dùng phê duyệt trong trao đổi ngày 2026-08-27 đến 2026-08-28.
