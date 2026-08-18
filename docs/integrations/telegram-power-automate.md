# Telegram Intake qua Power Automate

## Mục tiêu

Power Automate nhận Telegram webhook, điều phối tối đa ba lượt hỏi/xác nhận và ghi trực tiếp vào list `TSS_IntakeRequests`. SPFx chỉ đọc dữ liệu từ SharePoint giống các Intake nhận từ Email; repository không chạy Telegram bot hoặc lưu bot token.

```text
Telegram -> Power Automate -> SharePoint/TSS_IntakeRequests -> Intake Request UI
```

## Khác biệt với Flow Email hiện tại

- Email: TSS gọi `POWER_AUTOMATE_FLOW_URL` để yêu cầu Flow gửi thông báo.
- Telegram: Telegram gọi URL trigger của Flow; Flow dùng SharePoint connection để tạo/cập nhật Intake.
- Không đưa URL webhook Telegram, bot token hoặc connection secret vào SPFx, `.env` hay Git.

## Điều kiện SharePoint

Flow chỉ dùng list hiện có `TSS_IntakeRequests`, không tạo list mới. Trước khi bật Flow, xác minh trực tiếp:

1. Choice `SourceType` có giá trị `Telegram`.
2. Nếu chỉ muốn hiện yêu cầu sau khi khách xác nhận, Choice `Status` có thêm `Draft`; màn hình Intake phải loại `Draft` khỏi danh sách nghiệp vụ.
3. Các internal field name sau tồn tại: `IntakeCode`, `SourceType`, `SourceMessageId`, `ContentHash`, `SenderName`, `SenderEmail`, `Subject`, `BodyOriginal`, `ReceivedAt`, `Status`, `Note`.

Snapshot ngày 2026-08-12 trong `.agent/schema` chưa thể hiện choice `Telegram`, `Draft` hoặc cột `RequestType`. Vì vậy Flow không được map `RequestType`; loại yêu cầu được ghi trong `BodyOriginal`.

## Flow đề xuất

Tên Flow: `TSS - Telegram Intake`

### 1. Trigger

Sử dụng `When an HTTP request is received` với schema trong file `telegram-update-schema.json` cùng thư mục này.

Kiểm tra header `X-Telegram-Bot-Api-Secret-Token` trước khi xử lý. Giá trị đối chiếu phải nằm trong secret/environment variable của Power Platform, không đặt trong repository.

### 2. Chuẩn hóa Telegram update

Lấy các giá trị:

| Giá trị | Expression nguồn |
| --- | --- |
| Chat ID | `message.chat.id` hoặc `callback_query.message.chat.id` |
| User ID | `message.from.id` hoặc `callback_query.from.id` |
| Username | `message.from.username` hoặc `callback_query.from.username` |
| Tên | ghép `first_name` và `last_name` |
| Nội dung | `message.text` |
| Telegram update ID | `update_id` |

Khóa bản nháp: `telegram:<chat-id>:draft`.

### 3. Tìm bản nháp

Dùng SharePoint `Get items`:

```text
List: TSS_IntakeRequests
Filter Query: SourceMessageId eq 'telegram:<chat-id>:draft'
Top Count: 1
```

Không dùng truy vấn không giới hạn.

### 4. Hội thoại tối đa ba lượt

Trạng thái hội thoại được lưu dưới dạng JSON trong `Note` của bản nháp.

1. Lượt 1: nhận nội dung vấn đề; tạo Intake `Draft`, sau đó hỏi gộp họ tên, đơn vị và thông tin liên hệ.
2. Lượt 2: cập nhật thông tin liên hệ; gửi bản tóm tắt cùng nút `Xác nhận`, `Sửa`, `Hủy`.
3. Lượt 3: xác nhận hoặc nhận một lần sửa cuối; nếu sửa thì Flow gửi lại tóm tắt với nút xác nhận, không đặt thêm câu hỏi mở.

JSON trạng thái tối thiểu:

```json
{
  "step": "awaiting_contact",
  "chatId": "123456789",
  "userId": "987654321",
  "requestType": "Incident",
  "contact": "",
  "originalMessage": "Không truy cập được hệ thống",
  "lastUpdateId": 123456
}
```

### 5. Map SharePoint

Khi tạo bản nháp:

| Cột `TSS_IntakeRequests` | Giá trị |
| --- | --- |
| `IntakeCode` | `INT-TG-<ticks>` |
| `SourceType` | `Telegram` |
| `SourceMessageId` | `telegram:<chat-id>:draft` |
| `ContentHash` | `telegram:<update-id>` |
| `SenderName` | tên Telegram và `@username` nếu có |
| `SenderEmail` | rỗng cho đến khi khách cung cấp |
| `Subject` | tiêu đề rút gọn từ nội dung đầu tiên |
| `BodyOriginal` | nội dung nguyên bản và các câu trả lời |
| `ReceivedAt` | thời điểm tin nhắn đầu tiên, ISO 8601 |
| `Status` | `Draft` |
| `Note` | JSON trạng thái hội thoại |

Khi khách xác nhận:

1. Cập nhật `Status = New` để yêu cầu xuất hiện trong hàng đợi Intake.
2. Đổi `SourceMessageId` thành `telegram:<chat-id>:<update-id-xac-nhan>` để giải phóng khóa draft cho yêu cầu tiếp theo.
3. Xóa JSON kỹ thuật khỏi `Note` hoặc thay bằng ghi chú nghiệp vụ.
4. Gửi lại mã `IntakeCode` cho khách qua Telegram `sendMessage`.

## Chống trùng và retry

- Trước mỗi xử lý, tìm `ContentHash = telegram:<update-id>`; nếu đã tồn tại thì trả HTTP 200 và không ghi lần hai.
- Bật concurrency control của trigger ở mức `1` để hai tin nhắn cùng chat không cập nhật chồng nhau.
- Action SharePoint dùng retry policy mặc định; nhánh lỗi ghi vào lịch sử run của Flow, không tạo mock hoặc fallback local.

## Cấu hình ngoài repository

- Telegram bot token: Power Platform connection/environment secret.
- Webhook secret: Power Platform secret/environment variable.
- SharePoint connection: tài khoản dịch vụ CTIN có quyền Contribute trên `TSS_IntakeRequests`.
- Telegram webhook URL: URL do trigger của Flow sinh ra, đăng ký một lần với Telegram.

## Tiêu chí nghiệm thu

1. `npm run serve` chỉ chạy SPFx và không yêu cầu Telegram/Entra client credentials.
2. Một Telegram update được xử lý đúng một lần.
3. Bản nháp không xuất hiện trong hàng đợi Intake.
4. Sau xác nhận, item chuyển sang `New` và hiển thị trên màn hình Intake Request.
5. Bot trả về đúng `IntakeCode` đã lưu trong SharePoint.
6. Repository và SPFx bundle không chứa bot token, webhook secret hoặc SharePoint client secret.
