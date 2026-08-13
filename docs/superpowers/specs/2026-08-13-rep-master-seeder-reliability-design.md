# REP Master Seeder Reliability Design

## Mục tiêu

Sửa `seed-rep-master.js` để việc tạo hoặc cập nhật dữ liệu QA `REP-MASTER-QA` cho REP Dashboard và SLA Timeline có kết quả xác minh được trên SharePoint. Seeder phải dừng với lỗi chi tiết khi một write không thành công; không được in thông báo hoàn tất giả.

## Phạm vi

- Chỉ sửa `C:\Users\ASUS\Documents\company-project\ctin-tss\.docs\knowledge\sharepoint\REP\seed-data-total-rep\seed-rep-master.js`.
- Giữ dataset hiện hữu: 510 ticket (gồm Acceptance, SLA Timeline và Bulk QA) và SLA cho mọi ticket có `SlaStatus`.
- Không thay đổi mã nguồn SPFx, schema SharePoint, dependency hoặc dữ liệu không có định danh `REP-MASTER-QA`.

## Phương án được chọn

Thay `$batch` tự ghép MIME bằng các REST request trực tiếp tới SharePoint với giới hạn concurrency nhỏ. Đây là lựa chọn ưu tiên tính đúng đắn và khả năng chẩn đoán; thời gian chạy sẽ dài hơn nhưng mỗi lỗi trả về được list, operation, status, payload field và response body tương ứng.

Không tiếp tục dùng `$batch` vì toàn bộ 510 write ticket và 509 write SLA trong lần chạy trước cùng trả `400`, trong khi batch parser chỉ in status line. SharePoint REST hỗ trợ batch, nhưng request MIME cần đúng cấu trúc multipart; thêm chẩn đoán rồi duy trì giao thức tự ghép vẫn khó kiểm chứng hơn các request trực tiếp cho fixture QA. Tham khảo: [Microsoft Learn — Make batch requests with the REST APIs](https://learn.microsoft.com/en-us/sharepoint/dev/sp-add-ins/make-batch-requests-with-the-rest-apis).

## Thiết kế

### Chế độ chạy và an toàn dữ liệu

- `runRepMasterSeeder()` mặc định chạy dry-run: đọc schema tối thiểu, dữ liệu QA hiện có và in số operation `create`/`update`/`skip`; không lấy digest và không ghi hoặc xóa item.
- Chỉ khi gọi `runRepMasterSeeder({ apply: true })` mới thực hiện write.
- Cleanup duplicate tách thành lựa chọn riêng `cleanupDuplicates: true`, yêu cầu confirmation chính xác. Không cleanup mặc định khi seed.
- Nếu cần dọn, dùng `recycle()` thay cho DELETE để item vào SharePoint Recycle Bin.

### Preflight

- Đọc metadata của `TSS_Tickets` và `TSS_TicketSLA`; kiểm tra các internal field required và choice cần dùng.
- Xác nhận lookup ID của Customer, Project, Team, Severity và SLA definition đều là số nguyên dương trước khi lập operation.
- Dừng trước mọi write nếu schema/payload không hợp lệ. Ví dụ: không có `TicketType`, choice không tồn tại, hoặc SLA definition không tìm thấy.

### Ghi dữ liệu

- Xây payload ticket theo contract hiện dùng của `TicketSharePointSerializer`: `TicketCode`, `Subject`, `Description`, `Channel`, `Status`, `ApprovalStatus`, `Priority`, `TicketType`, các lookup `...Id` và snapshot business key bắt buộc.
- Tạo ticket bằng `POST .../items`; update dùng `POST` với `X-HTTP-Method: MERGE` và `IF-MATCH: *`.
- Chạy worker pool concurrency `4`, có khoảng nghỉ nhỏ giữa các nhóm để giảm throttling. Không retry `POST` create mù; nếu request lỗi/timeout, đọc lại theo `TicketCode` để reconcile trước khi kết luận thất bại.
- Chỉ lập TicketSLA sau khi ticket phase đạt 100% success. Payload SLA dùng `TicketIdId`, `SLADefinitionIdId`, `SlaStatus`, các due-date và `PolicyRevisionLabel` khi schema cho phép.
- Bất kỳ write không reconcile được sẽ dừng phase, in `list`, `ticketCode`, HTTP status, response body và một payload đã redacted. Không in `Master data seeding complete`.

### Xác minh và kết quả

- Sau apply, đọc lại ticket có prefix `REP-MASTER-QA` và TicketSLA join qua `TicketIdId` với chính ticket QA đó.
- Báo riêng: expected, created, updated, reused, failed cho Ticket và TicketSLA.
- Bảng trạng thái ticket gồm toàn bộ choice đang seed: `New`, `Assigned`, `InProgress`, `Waiting`, `Resolved`, `Closed`, `Cancelled`.
- Bảng SLA chỉ đếm các SLA thuộc ticket QA; không đếm toàn list.
- Chỉ trả `success: true` khi không có lỗi, tổng ticket QA khớp expected operation, và số SLA khớp số ticket có SLA intent.

## Tiêu chí chấp nhận

1. Dry-run không tạo/sửa/xóa bất kỳ item nào.
2. Apply không thể báo success nếu một write Ticket hoặc TicketSLA thất bại.
3. Một lỗi SharePoint `400` hiển thị response body đủ để biết field/payload bị từ chối.
4. Verification chỉ thống kê item mang prefix `REP-MASTER-QA`, gồm SLA được liên kết tới các ticket đó.
5. Cleanup không chạy nếu không có cả `cleanupDuplicates: true` lẫn confirmation hợp lệ.
6. Script qua `node --check` và test unit cho pure helper (lập operation, tổng hợp response, verification scope) nếu các helper được tách để test.

## Rủi ro và giới hạn

- Seed khoảng 1.000 write có thể mất vài phút; đây là đánh đổi có chủ đích để truy vết lỗi đáng tin cậy.
- Dữ liệu QA có thể tạo một phần nếu SharePoint dừng giữa chừng; lần chạy sau phải upsert theo `TicketCode` và read-back trước khi tạo SLA.
- Các field required/choice của tenant vẫn là nguồn sự thật, nên preflight phải chạy mỗi lần apply.
