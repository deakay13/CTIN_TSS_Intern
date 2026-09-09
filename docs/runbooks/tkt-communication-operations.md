# Runbook vận hành TKT Communication

Cập nhật: **2026-09-08**. Luồng gửi hiện hành là **Send email endpoint - Anyone**. Chi tiết payload và giới hạn nằm trong [hướng dẫn gửi email](../integrations/power-automate/send-email-anyone.md).

## Chọn môi trường

- `pnpm run serve` → `.env` → SharePoint **ho-tro-ky-thuat**.
- `pnpm run serve:staging` → `.env.staging` → SharePoint **TestSite**.
- Cả hai dùng chung `POWER_AUTOMATE_FLOW_URL` của **Send email endpoint - Anyone**; staging vẫn gửi thư thật.
- `TSS_TICKET_COMM_COMMAND_URL` và `TSS_TICKET_COMM_COMMAND_RESOURCE` để trống.
- Sau đổi cấu hình: dừng/chạy lại dev server, Ctrl+F5 trình duyệt. Không sửa trực tiếp `EnvConfig.ts`.

## Dữ liệu và quyền cần có

Schema Communication đã được người vận hành xác nhận migrate/verify ngày 2026-09-03. Permission assignment cho user/team ở hai site được người dùng xác nhận ngày 2026-09-05; đây là các xác nhận lịch sử.

Trước khi thử gửi tại một site, kiểm tra:

- Ticket, thread, Message và archive thuộc đúng site.
- Người dùng có quyền xem/gửi hoặc retry trong phạm vi Ticket.
- Thư viện `TSS_TicketCommunicationArchive` và các list Communication truy cập được.
- `DISABLE_NOTIFICATIONS=false` và shared endpoint có cấu hình.
- Flow chung đang On, connection gửi còn hoạt động; kiểm tra From thực tế trong action gửi.

[Tài liệu schema](../../.docs/knowledge/sharepoint/TKT/communication/README.md) giữ công cụ audit/migration và hướng dẫn tạo thủ công. Việc đổi đường gửi không yêu cầu tạo lại list hoặc import ZIP outbound riêng.

## Thử gửi từ UI

1. Mở Ticket → **Trao đổi email** → chọn audience → mở/chọn thread.
2. Nhập To/CC, tiêu đề và nội dung thử; bắt đầu với email không tệp.
3. Kiểm tra màn hình xác nhận, đặc biệt người nhận, rồi bấm **Xác nhận gửi**.
4. Kiểm tra Message/Activity ở đúng site và run tương ứng của **Send email endpoint - Anyone**.
5. Kiểm tra Inbox/Junk tại tài khoản người nhận. Nhãn `Sent` chỉ xác nhận kết quả tích hợp mà ứng dụng nhận được.
6. Thử tiếp một tệp nhỏ và nhiều To/CC; xác nhận thư nhận đủ nội dung/tệp.
7. Thực hiện riêng trên hai môi trường; ghi site, thời gian, tiêu đề thử, MessageKey và run ID nếu có, tránh chép signed URL hoặc nội dung thật.

## Xử lý sự cố

### Chức năng không khả dụng

Kiểm tra `POWER_AUTOMATE_FLOW_URL` trong đúng file môi trường, HTTP URL đầy đủ, HTTPS, restart serve và tải lại trang. Hai biến command cũ không bật/tắt chức năng gửi hiện tại.

### SharePoint 400/403/404 hoặc archive lỗi

Kiểm tra response của request thất bại, site đích, internal field name, kiểu cột và quyền list/library. GET folder 404 có thể là bước kiểm tra trước khi tạo thư mục; xem POST tạo folder và upload sau đó có thành công không. Khi thiếu body hoặc không đọc được tệp đã archive thành công, adapter dừng gửi.

Attachment archive lỗi không nằm trong payload hiện tại. Xử lý cảnh báo lưu trữ trước khi xác nhận email đã gửi đủ tệp; không xóa lịch sử để thử lại.

### HTTP gửi 401/403 hoặc flow Failed

Kiểm tra app đã nhận shared endpoint mới chưa, flow On và connection/action gửi trong run history. Phân biệt lỗi ở HTTP trigger, SharePoint và Outlook. Không dùng bài test tài khoản minhnv/OAuth để chẩn đoán đường gửi Anyone.

### Timeout, Failed hoặc chưa rõ email đã gửi

Service chung có thể trả Failed khi lỗi mạng dù phía flow đã nhận request. Trước khi retry, kiểm tra run history và hộp thư; không đổi key hoặc tạo email mới chỉ để thử.

**Gửi lại email** dùng MessageKey và IdempotencyKey cũ. Chống trùng phía flow chưa được chứng minh chỉ bằng việc truyền key.

**Kiểm tra kết quả gửi** đọc lại trạng thái trong TSS và không gửi thêm email. Adapter hiện trả NeedsReview, không tự đối soát Graph/provider hoặc sửa trạng thái từ run history.

### Có Sent nhưng không nhận thư

Kiểm tra đúng To/CC, `DISABLE_NOTIFICATIONS=false`, run history, action gửi và Inbox/Junk. From thực tế phụ thuộc connection/action; trường sender trong payload không bảo đảm quyền Send As. Không kết luận đã đến Inbox chỉ từ HTTP 2xx.

## Inbound, profile và RMA

Luồng nhận email Intake, Communication inbound, profile/mailbox readiness và RMA có phạm vi riêng. Xem [mẫu inbound](../../.docs/knowledge/sharepoint/TKT/communication/tkt-communication-inbound-trigger-template.md) và [child ingest](../../.docs/knowledge/sharepoint/TKT/communication/tkt-communication-ingest-child-flow.md).

Adapter gửi hiện tại chưa cung cấp In-Reply-To/References, token thread hay provider ID cho correlation tự động. Email khách dùng lại để mở case mới không được tự gắn Ticket chỉ theo subject/ConversationId; cần quy trình classification/review riêng.

## Dừng thử nghiệm

Giữ Message, archive và Activity để tra cứu. Flow Anyone đang dùng chung cho nhiều chức năng; không tắt flow chung chỉ để dừng thử TKT. Dừng thao tác gửi trong ứng dụng và xử lý nguyên nhân dựa trên run history/site tương ứng.
