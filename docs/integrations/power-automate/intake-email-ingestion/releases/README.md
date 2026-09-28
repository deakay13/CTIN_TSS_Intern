# Bản sửa reply ngày 24/09/2026 — ứng viên kiểm thử

Gói: `TSS-IntakeEmailIngestion-reply-fix-candidate-20260924.zip`.

Bản staging: `C:/Users/ASUS/Downloads/TSS-IntakeEmailIngestion-Staging-reply-fix-candidate-20260924.zip`, dựng từ export staging `TSS-IntakeEmailIngestion-Staging_20260924072437.zip`. Giữ Flow ID `3cd4a2a8-c39c-4d42-86bf-36076bae1523`, trigger và connections staging; mọi dataset và đường dẫn archive dùng `TestSite`, mailbox `flow.erp@ctin.vn`. Khi import chọn **Update → TSS - Intake Email Ingestion - Staging**. Đã kiểm tra 17 ca local, chưa xác nhận schema hiện tại/runtime của TestSite. Bản production đã được chuyển vào Downloads theo yêu cầu người dùng.

**Đã kiểm tra local và đối chiếu schema do người dùng xuất từ production. Package production đã được import dạng Update vào flow hiện có; tại ảnh sau import flow đang tắt. Chưa có bằng chứng Flow checker/Save/Turn on hoặc chạy thử thành công. Package staging chưa import. Không coi các kiểm tra offline là bằng chứng runtime.**

## Nhật ký artifact

| Artifact | Mục đích | Trạng thái ngày 24/09/2026 |
| --- | --- | --- |
| `scripts/sharepoint/check-email-reply-dedup-console.js` | Đọc ba list, tìm duplicate Message ID và conversation tách thành nhiều Intake/Ticket | Đã chạy trên production; query hoàn chỉnh, không lỗi |
| `scripts/sharepoint/check-intake-ticket-reply-readiness-console.js` | Xác minh lookup Ticket và readiness của Communication schema | Đã chạy trên production; hai nhóm lỗi đều có đúng một Ticket đích |
| `scripts/power-automate/intake-reply/build_package.py` | Dựng package Update, tự lấy site/mailbox/connection từ export nguồn | Đã dùng cho production và staging |
| `scripts/power-automate/intake-reply/test_package.py` | Kiểm tra expression, routing, trạng thái Ticket đóng, retry archive và retarget staging | 17 kiểm tra local đạt |
| `TSS-IntakeEmailIngestion-reply-fix-candidate-20260924.zip` | Cập nhật flow production | Đã import dạng Update; runtime chưa xác nhận |
| `TSS-IntakeEmailIngestion-Staging-reply-fix-candidate-20260924.zip` | Cập nhật flow staging/TestSite | Đã tạo; chưa import |

Hai ZIP bàn giao nằm trong `C:/Users/ASUS/Downloads/`. File validation JSON của từng lần build nằm ở thư mục release trong repository; hash ghi nhận tại thời điểm build, trước khi ZIP được chuyển sang Downloads.

## Nguồn và quyết định

- Bản gốc: `C:/Users/ASUS/Downloads/TSS-IntakeEmailIngestion_20260924040552.zip`. Không sửa bản gốc.
- Bằng chứng run history: Intake gốc có trạng thái `Confirmed`; `If Reply Match Found` bỏ qua nhánh reply, rồi `Create item` và `Create Primary Message` chạy thành công.
- Báo cáo SharePoint 2026-09-24 06:53:05 UTC: Intake 211 liên kết Ticket 3066; 213/214/215 vẫn `New`, không có lookup Ticket. Nhóm 189/190/191 chỉ liên kết Ticket 3057. Hai Ticket đều `Closed`, chưa có Communication thread/message. Không hardcode các ID này trong flow.
- Quyết định người dùng: Ticket đóng nhận reply thì chỉ lưu lịch sử và attachment; không mở lại, không tạo Intake/Ticket mới, không thêm thông báo/cờ phản hồi sau đóng.

## Hành vi gói mới

1. Giữ nguyên trigger Outlook V3, folder, bộ lọc To/CC và concurrency 1 của bản export. Giữ nguyên connection references và Flow ID; manifest đề xuất Update.
2. Tìm email đã lưu bằng IdempotencyKey. Nếu đã có trong Intake, chỉ đối soát/bổ sung attachment còn thiếu, không chuyển lịch sử cũ sang Ticket.
3. Tìm các Intake của conversation qua `TSS_IntakeMessages`; đọc lookup `ConfirmedTicketId` và `MatchedTicketId` của từng Intake. Không yêu cầu chỉ có một primary nữa.
4. Một Ticket duy nhất: lưu vào Customer thread của Ticket. Nhiều Intake có thể cùng dẫn tới một Ticket; không chọn đơn đầu tiên hoặc đoán từ tiêu đề.
5. Không có Ticket, một Intake hợp lệ: nối lịch sử vào Intake. Không có cả Intake lẫn Ticket: tạo Intake mới, trừ thư mang tiền tố reply/forward chưa xác định được nơi nhận thì cần đối soát.
6. Liên kết mâu thuẫn, lookup thiếu sau chuyển đổi, mapping Vendor hoặc query chưa đọc đủ: kết thúc Failed với mã riêng để đối soát. Không tạo Intake mới để thay thế việc đối soát.
7. Ticket history: tạo/reuse `TKT-<ID>-CUSTOMER`, reserve MessageKey/IdempotencyKey, lưu original.eml, body đã escape HTML và attachment vào `TSS_TicketCommunicationArchive/ticket/<TicketCode>/thread/<ThreadKey>/message/<MessageKey>/`.
8. Chỉ chuyển ArchiveStatus sang Succeeded sau khi các file hoàn tất. Lỗi archive được ghi Failed; resubmit tiếp tục bản ghi cũ và bỏ qua file đã tồn tại theo tên ổn định. Lỗi ETag của thread làm run thất bại để retry, không ghi đè bằng wildcard.
9. Không POST/PATCH `TSS_Tickets`, không thay workflow/SLA. Ticket đóng giữ cờ HasNewInbound hiện có. Ticket chưa đóng nhận thư mới thì đặt HasNewInbound=true; không gửi email thông báo riêng trong gói này.

Mailbox của Outlook connection trong manifest gốc là `ctac@ctin.vn`; To/CC filter là `c_htkt@ctin.vn;ctac@ctin.vn`. Đây là các vai trò khác nhau. Export EML dùng chính Outlook connection của trigger. Customer thread SenderMailbox giữ `flow.erp@ctin.vn` theo cấu hình gửi TKT hiện hành; nó không thay đổi mailbox trigger và gói này không có action gửi email.

## Import và kiểm thử

1. Giữ ZIP gốc để rollback. Không chạy đồng thời hai bản flow có cùng trigger.
2. Trước khi thay production, nên import vào môi trường kiểm thử với trigger tắt; cấu hình site/mailbox kiểm thử ở tất cả action phù hợp. Gói bàn giao đang cố định site production như yêu cầu.
3. Khi import cập nhật production: chọn **Update** và đúng flow `TSS - Intake Email Ingestion`; chọn lại Outlook/SharePoint connections tương ứng. Để các run đang chạy hoàn tất trước khi thay phiên bản.
4. Mở Designer, chạy Flow checker và Save. Nếu connector yêu cầu chọn lại library ở `Create Archive Folder`, dùng `TSS_TicketCommunicationArchive`. Không bật flow nếu còn lỗi validation.
5. Chạy ma trận sau bằng email mới có nội dung thử nghiệm; resubmit một run cũ đã lưu thành Intake không phải cách kiểm tra chuyển reply mới vào Ticket.

| Ca kiểm thử | Kết quả cần thấy |
| --- | --- |
| Email mới, conversation chưa tồn tại | Một Intake, một primary message |
| Reply trước chuyển Ticket | Intake không tăng; thêm message IsPrimary=false |
| Reply vào nhóm 211/213/214/215 | Không thêm Intake; một inbound message của Ticket 3066 |
| Reply sau đóng | Ticket vẫn Closed; không bật HasNewInbound mới; không gửi thông báo |
| Reply Ticket đang xử lý | Lưu history và đặt HasNewInbound=true; không đổi Ticket status |
| Chạy lại cùng email | Không thêm message; phục hồi attachment/archive thiếu nếu có |
| Hai Ticket trong cùng conversation | Failed / AMBIGUOUS_ROUTE; không ghi vào Ticket bất kỳ |
| Lỗi lưu file rồi resubmit | Dùng cùng MessageKey; không ghi lại file đã có; đủ file mới Succeeded |
| Hai attachment trùng tên | Hai file vật lý theo ordinal, giữ tên gốc trong metadata Ticket |

## Giới hạn cần biết

- Đây là cập nhật logic flow, không gộp/xóa/backfill các Intake 190/191/213/214/215 đã tồn tại.
- Queue đối soát trong bản này là **Failed runs có mã lỗi**, chưa có màn hình hàng chờ mới.
- Không dựng thêm dispatcher thông báo cho Ticket đang xử lý; hiện chỉ đặt cờ thư mới của thread. Nếu cần thông báo người phụ trách ngoài cờ này, cần triển khai riêng.
- Matching dựa vào conversation đã được Intake lưu và lookup Ticket hoặc mapping Customer thread có sẵn; không bổ sung Graph enrichment/InReplyTo/References. Reply/forward chưa match sẽ dừng để đối soát, không tự tạo yêu cầu mới.
- Query conversation tối đa 500 message, mapping tối đa 100 thread; nếu có nextLink thì dừng với mã INCOMPLETE thay vì đưa ra kết luận từ trang đầu. Đây là giới hạn của bản ứng viên, không phải quét toàn bộ dữ liệu lớn.
- Attachment áp dụng policy hiện có: tối đa 20 MiB/file; pdf/txt/log/csv/png/jpg/jpeg/doc/docx/xls/xlsx/zip. File ngoài policy hoặc thiếu bytes làm run cần đối soát; không âm thầm bỏ file. Attachment Intake dùng tên IM-<MessageId>-<ordinal>.<extension> để tránh trùng.
- Body HTML được escape toàn bộ để không thực thi markup/ảnh từ xa. File EML giữ bản gốc; preview có thể hiện markup nếu trigger không cung cấp bodyPreview. Gói không thay UI.
- SenderMailbox của Customer thread mới cần phù hợp cấu hình gửi của ứng dụng. Quyền account chạy script audit không chứng minh quyền của Flow connection; phải test export EML, create folder/file và REST write bằng connection thực tế.
- Không giả định một email được lưu trong Ticket là đã gửi thông báo ra ngoài. Gói không có action Send email, Delete hay thay đổi schema.

## Build và kiểm chứng

Tại repository root:

```powershell
python scripts/power-automate/intake-reply/test_package.py
python scripts/power-automate/intake-reply/build_package.py --source "C:\Users\ASUS\Downloads\TSS-IntakeEmailIngestion_20260924040552.zip" --output "docs/integrations/power-automate/intake-email-ingestion/releases/TSS-IntakeEmailIngestion-reply-fix-candidate-20260924.zip"
```

Kiểm tra offline: phân tích cú pháp expression, dependency/action references, mô phỏng routing từ fixture nhiều Intake, guard thiếu dữ liệu, payload cờ thư mới khi Closed/replay, cơ chế retry archive. Đối chiếu payload POST/PATCH với schema trong báo cáo người dùng: tất cả cột ghi và cột bắt buộc phù hợp. ZIP chỉ thay `definition.json` và root `manifest.json`; SHA-256 nằm trong file `.validation.json` đi kèm.

Nguồn Microsoft dùng khi xây dựng: [SharePoint connector](https://learn.microsoft.com/en-us/connectors/sharepointonline/), [Outlook Export email V2](https://learn.microsoft.com/en-us/connectors/office365/#export-email-v2), [SharePoint HTTP action](https://learn.microsoft.com/sharepoint/dev/business-apps/power-automate/guidance/working-with-send-sp-http-request), [WDL action/control schema](https://learn.microsoft.com/en-us/azure/logic-apps/logic-apps-workflow-actions-triggers).
