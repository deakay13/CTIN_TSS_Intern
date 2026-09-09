---
title: "Gửi email TKT qua Send email endpoint - Anyone"
tags: [tss, tkt, email, power-automate]
last_updated: 2026-09-08
status: active
---

# Gửi email TKT qua Send email endpoint - Anyone

Đây là hướng dẫn hiện hành cho phần **Trao đổi email** trên Ticket, theo quyết định của người dùng ngày 2026-09-08. Ứng dụng dùng flow có sẵn **Send email endpoint - Anyone** qua `POWER_AUTOMATE_FLOW_URL`.

## Luồng xử lý

1. Người dùng mở Ticket → **Trao đổi email** → chọn **Khách hàng** hoặc **Hãng**, rồi mở/chọn luồng trao đổi.
2. Nhập người nhận, CC, tiêu đề, nội dung và tệp đính kèm; kiểm tra màn hình xác nhận rồi bấm **Xác nhận gửi**.
3. Service TSS kiểm tra quyền trên Ticket, trạng thái luồng và recipient/profile; tạo Message, lưu body/attachment vào SharePoint và tạo Notification Log.
4. `PowerAutomateTicketCommunicationTransport` tải lại Message, kiểm tra khóa định danh và đọc body cùng các tệp đã lưu thành công trong archive của đúng site/Ticket/thread/message.
5. Adapter chuyển dữ liệu sang `IEmailNotificationPayload` rồi gọi `PowerAutomateEmailService.sendEmail()`.
6. Service gửi HTTP POST JSON đến **Send email endpoint - Anyone**. Flow sử dụng connection và action gửi email đã cấu hình trong Power Automate.
7. TSS ghi trạng thái Message, cập nhật luồng và Activity summary theo kết quả trả về.

Quyền TSS/SharePoint vẫn được kiểm tra trong ứng dụng. Endpoint Anyone không xác minh tài khoản TSS bằng OAuth; ai có URL hợp lệ và payload phù hợp có thể gọi flow trực tiếp. Không sao chép signed URL vào tài liệu hoặc log chia sẻ.

## Hai môi trường

- **ho-tro-ky-thuat:** `pnpm run serve` đọc `.env`; `TSS_TARGET_SITE_URL=https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`.
- **TestSite:** `pnpm run serve:staging` đọc `.env.staging`; `TSS_TARGET_SITE_URL=https://ctinhn.sharepoint.com/sites/TestSite`.
- Hai file hiện cùng trỏ `POWER_AUTOMATE_FLOW_URL` đến **Send email endpoint - Anyone**, cùng dùng `TSS_DATA_SOURCE=sharepoint` và `DISABLE_NOTIFICATIONS=false`.
- Message, thread, Notification Log và archive theo site đích của môi trường. Adapter gửi nội dung đã tải cho flow chung; việc dùng chung flow không chuyển dữ liệu Ticket của TestSite sang ho-tro-ky-thuat.
- Staging vẫn có thể gửi email thật qua cùng flow. Kiểm tra người nhận ở màn hình xác nhận.

## Cấu hình

Dùng HTTP URL hiện có của **Send email endpoint - Anyone** cho `POWER_AUTOMATE_FLOW_URL` ở cả hai file môi trường. Giữ URL đầy đủ trong cấu hình cục bộ, không dán URL có chữ ký vào tài liệu này.

Các biến còn lại:

```dotenv
TSS_DATA_SOURCE=sharepoint
DISABLE_NOTIFICATIONS=false
TSS_TICKET_COMM_THREADS_LIST_TITLE=TSS_TicketCommunicationThreads
TSS_TICKET_COMM_MESSAGES_LIST_TITLE=TSS_TicketCommunicationMessages
TSS_VENDOR_COMM_PROFILES_LIST_TITLE=TSS_VendorCommunicationProfiles
TSS_TICKET_COMM_ARCHIVE_LIBRARY_TITLE=TSS_TicketCommunicationArchive
TSS_CUSTOMER_COMM_MAILBOX=flow.erp@ctin.vn
TSS_TICKET_COMM_COMMAND_URL=
TSS_TICKET_COMM_COMMAND_RESOURCE=
```

Hai biến `TSS_TICKET_COMM_COMMAND_*` để trống và không tham gia quyết định bật chức năng gửi hiện tại. Không cần dựng gateway, tạo OAuth Test/Pilot hoặc import solution ZIP outbound riêng.

Sau khi sửa cấu hình, dừng và chạy lại đúng lệnh serve rồi Ctrl+F5 trình duyệt. Gulp sinh lại `src/config/EnvConfig.ts`; không sửa trực tiếp file sinh tự động.

Runtime live trả `Unavailable` nếu `POWER_AUTOMATE_FLOW_URL` thiếu hoặc không phải HTTPS URL hợp lệ. `DISABLE_NOTIFICATIONS=true` khiến service bỏ qua HTTP nhưng trả thành công; không dùng chế độ đó để chứng minh gửi thư thật.

## Payload gửi đến flow chung

Payload HTTP là dữ liệu email, không phải command envelope v1 của Ticket Communication:

- `receiver: { email, name }`: danh sách To trong chuỗi email, phân cách bằng dấu chấm phẩy.
- `cc: [{ email, name }]`: các địa chỉ CC đã lưu trên Message.
- `sender: { email, name }`: thông tin sender từ Message; địa chỉ From thực tế phụ thuộc action và connection của flow.
- `subject`, `emailContent`: tiêu đề và HTML đã lưu trong archive.
- `attachments: [{ fileName, fileContent }]`: tên tệp và nội dung base64.
- Metadata: `idempotencyKey`, `ticketId`, `ticketCode`, `action`, `target`, `channel`; `notificationLogId` chỉ được gửi khi Message đã có giá trị này.

Adapter chỉ lấy attachment có `archiveStatus=Succeeded`. Nếu tệp thuộc nhóm này thiếu URL hoặc không tải được thì dừng gửi. Tệp đã có trạng thái archive lỗi không nằm trong payload; cần xử lý cảnh báo lưu trữ trước khi nghiệm thu email có đủ tệp.

## Trạng thái, gửi lại và giới hạn

- Service chung trả `true` cho HTTP thành công và `false` cho HTTP lỗi/lỗi mạng; adapter ánh xạ thành `Sent` hoặc `Failed`. TSS chưa đọc kết quả gửi chi tiết trong response body của flow.
- Nhãn `Sent` là kết quả tích hợp phía ứng dụng, chưa chứng minh thư đã đến Inbox. Kiểm tra action gửi trong run history và hộp thư người nhận khi UAT.
- **Gửi lại email** dùng MessageKey và IdempotencyKey cũ. Chống gửi trùng bên ngoài phụ thuộc flow chung có xử lý `idempotencyKey`; không suy ra bảo đảm chỉ gửi một lần từ test local.
- **Kiểm tra kết quả gửi** không gửi thêm email. Adapter trả `NeedsReview` cho `ReconcileOutbound`; service đọc lại trạng thái đã lưu. Chưa có đối soát Graph/provider tự động trong đường gửi hiện tại. Với timeout hoặc kết quả chưa rõ, kiểm tra run history và hộp thư trước khi gửi lại.
- Adapter hiện chưa truyền `Reply-To`, `In-Reply-To`, `References` hoặc lấy Graph/InternetMessageId, MIME `.eml` từ flow chung. Việc email phản hồi tự gắn đúng Ticket cần được triển khai/kiểm thử riêng.
- Đổi transport gửi không xác nhận hoàn tất luồng nhận email, classification Intake, listener mailbox hay quyền gửi thay cho mọi Vendor mailbox.

## Kiểm thử vận hành

1. Xác nhận đúng site, flow và người nhận thử nghiệm; dùng một tiêu đề dễ nhận diện.
2. Gửi một email không tệp rồi kiểm tra Message/Activity tại site đó, run history của **Send email endpoint - Anyone** và Inbox/Junk của người nhận.
3. Kiểm tra riêng To nhiều địa chỉ, CC và một tệp nhỏ có nội dung đã biết.
4. Lặp lại trên môi trường còn lại, xác nhận lịch sử/archive vẫn nằm ở đúng site.
5. Với email Failed, xác minh lần trước chưa gửi trước khi thử **Gửi lại email**.

Ảnh người dùng cung cấp cho thấy flow chung đã có nhiều run Succeeded. Kiểm tra local ở lần sửa source trước gồm 26 suite/128 test pass và TypeScript pass; đó không phải bằng chứng gửi TKT thành công trên cả hai site. Lần cập nhật tài liệu này không thực hiện gửi email hoặc chạy lại test code.

## Nguồn và tài liệu liên quan

- [Adapter gửi TKT](../../../src/webparts/tss/composition/ticketCommunication/PowerAutomateTicketCommunicationTransport.ts).
- [Composition runtime](../../../src/webparts/tss/composition/ticketCommunication/createTicketCommunicationRuntime.ts).
- [Service email dùng chung và interface payload](../../../src/core/services/PowerAutomateEmailService.ts).
- [Service đối soát trạng thái lưu trên TSS](../../../src/features/ticketCommunication/services/TicketCommunicationReconciliationService.ts).
- [Runbook vận hành](../../runbooks/tkt-communication-operations.md).
- [Schema Communication](../../../.docs/knowledge/sharepoint/TKT/communication/README.md).
- [SRS TKT](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt): baseline nghiệp vụ; tài liệu này ghi quyết định tích hợp và hành vi source hiện tại.

