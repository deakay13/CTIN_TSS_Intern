# Kiểm thử staging bản EmptyFix (30/09/2026) — Bước 2: gửi email thử

Gói kiểm thử: `C:\Users\ASUS\Downloads\TSS-IntakeEmailIngestion-Staging-ToCc-Normalized-EmptyFix.zip`
Flow: **TSS - Intake Email Ingestion - Staging** (site `TestSite`, mailbox trigger `flow.erp@ctin.vn`).

> Trạng thái: hướng dẫn kiểm thử, **chưa có kết quả chạy**. Các kiểm tra offline (17 test) không thay thế bước này.

## 1. Mục tiêu

Run production bị lỗi ở action `Collect Confirmed`:

```
InvalidTemplate ... The template language function 'empty' expects its parameter to be an object,
an array or a string. The provided value is of type 'Integer'.
```

Nguyên nhân: `empty()` được gọi trên `ConfirmedTicketId.Id` (số nguyên). Bản EmptyFix đổi 4 action sang `greater/equals(int(coalesce(<Id>,0)),0)`:

| Action | Nằm ở | Được chạy khi |
| --- | --- | --- |
| `Collect_Confirmed` | vòng lặp `Read_Parents` | Email thuộc conversation đã có Intake |
| `Collect_Matched` | vòng lặp `Read_Parents` | như trên |
| `Flag_Broken_Conversion` | vòng lặp `Read_Parents` | như trên |
| `Check_Intake_Not_Converted` | `Save_Intake_History` | Email được ghi vào Intake (mới hoặc reply) |

Bước 2 phải chứng minh: (a) ca từng lỗi (reply vào Intake đã có Ticket) giờ chạy `Succeeded`, (b) các ca còn lại không bị hỏng do bản vá.

## 2. Điều kiện trước khi gửi email

Hoàn thành **Bước 1** trước: import ZIP với **Update → TSS - Intake Email Ingestion - Staging**, chọn lại Outlook và SharePoint connection, mở Designer → **Flow checker** → **Save** → **Turn on**. Không bật flow nếu Flow checker còn lỗi.

Kiểm tra thêm:

- [ ] **Trigger** (đọc từ ZIP staging): theo dõi thư gửi **To hoặc Cc `flow.erp@ctin.vn`**, thư mục **Inbox**, concurrency 1. Email thử phải đúng điều kiện này. Nếu bạn đã đổi filter trong Designer thì dùng filter hiện tại.
- [ ] **Người gửi** dùng một tài khoản khác `flow.erp@ctin.vn` (ví dụ tài khoản của bạn). Không gửi từ chính mailbox trigger.
- [ ] `TestSite` có đủ list/library: `TSS_IntakeRequests`, `TSS_IntakeMessages`, `TSS_TicketCommunicationThreads`, `TSS_TicketCommunicationMessages`, `TSS_TicketCommunicationArchive`, `TSS_Tickets`. Có thể kiểm tra bằng [check-intake-ticket-reply-readiness-console.js](../../../../../scripts/sharepoint/check-intake-ticket-reply-readiness-console.js) (chỉ đọc; xem script để chọn site).
- [ ] Connection SharePoint trong flow có quyền tạo thư mục và file trong `TSS_TicketCommunicationArchive`, và connection Outlook đọc được thư (dùng cho `Export_Original_Email`). Quyền của tài khoản bạn không chứng minh quyền của connection.
- [ ] Chỉ **một** bản flow có cùng trigger đang bật trên mailbox `flow.erp@ctin.vn`.
- [ ] Ứng dụng TSS trên `TestSite` mở được màn hình **Yêu cầu tiếp nhận** để chuyển Intake thành Ticket (dùng ở Ca 3).

## 3. Quy ước chung

- Đặt subject có mã riêng, ví dụ `TEST-EF-0930-A`. Dùng **một chuỗi email duy nhất** cho Ca 1 → 4 (cùng conversation).
- Subject của **email đầu tiên không được bắt đầu bằng `RE:`, `FW:`, `FWD:`**. Flow coi đó là reply và dừng với `UNMATCHED_REPLY` nếu chưa có Intake.
- Tạo reply bằng nút **Reply** của Outlook trên đúng thư trong chuỗi để giữ cùng `ConversationId`. Không soạn email mới rồi gõ `RE:` bằng tay.
  - Cách gửi reply vào mailbox trigger: từ tài khoản người gửi, mở thư trong **Sent Items**, bấm **Reply** (hoặc Reply All). Thêm lại `flow.erp@ctin.vn` vào To nếu Outlook không tự điền.
- Sau mỗi email, chờ trigger (thường 1–3 phút), rồi mở run mới nhất. Vì concurrency là 1, gửi từng email một, đợi run xong mới gửi tiếp.
- Ghi vào bảng kết quả ở mục 8 sau mỗi ca: giờ gửi, ID Intake/Ticket, link run.

## 4. Cách đọc một run

Vào flow → **28-day run history** → mở run mới nhất.

1. Trạng thái run: `Succeeded`, hoặc `Failed`.
2. Nếu `Failed`, tìm action đỏ bằng cách mở lần lượt các khối lồng nhau (`If Existing Intake Message` → nhánh False → `Read Parents` / `Route To Ticket` …). Bấm vào action đỏ và đọc mục **Error**.
3. Phân biệt hai loại lỗi:
   - **Lỗi kỹ thuật** (`InvalidTemplate`, `ActionFailed`, 4xx/5xx từ SharePoint): cần sửa, ghi lại nguyên văn.
   - **Dừng có chủ đích**: run `Failed` do action `Terminate` với **mã riêng**. Flow cố ý dừng để người đối soát, chưa chắc là bug.
4. Flow đặt `secureData` cho action SharePoint/Outlook/Select/Query, nên **không xem được Inputs/Outputs** của các action này (chỉ thấy lỗi). Muốn biết dữ liệu, xem trực tiếp các list ở mục 6.

Mã dừng có chủ đích (theo bộ sinh; ZIP `ToCc-Normalized` có thể khác nhẹ):

| Mã | Ý nghĩa |
| --- | --- |
| `INVALID_IDENTITY` | Thiếu Message ID, Conversation ID, id hoặc người gửi |
| `ATTACHMENT_POLICY` | File đính kèm ngoài policy (đuôi, > 20 MiB, thiếu nội dung) |
| `INTAKE_MESSAGE_AMBIGUOUS` | Có hơn 1 message trùng `IdempotencyKey` |
| `CONVERSATION_INCOMPLETE` / `THREAD_MAP_INCOMPLETE` | Query bị phân trang, không đủ dữ liệu để kết luận |
| `MISSING_PARENT` | Message của conversation không có Intake cha |
| `VENDOR_THREAD_REQUIRES_REVIEW` | Conversation đang gắn với thread không phải Customer |
| `AMBIGUOUS_ROUTE` | Nhiều Ticket, hoặc Intake đã Confirmed/Routed nhưng thiếu lookup Ticket |
| `UNMATCHED_REPLY` | Subject dạng RE/FW/FWD nhưng không xác định được nơi nhận |
| `INTAKE_CONVERTED_DURING_RUN` | Intake vừa được chuyển Ticket trong lúc flow chạy |
| `SOURCE_AMBIGUOUS`, `THREAD_AMBIGUOUS`, `MESSAGE_AMBIGUOUS`, `MESSAGE_ROUTE_CHANGED` | Dữ liệu trùng hoặc route đổi giữa các lần chạy |
| `UNSAFE_ARCHIVE_PATH`, `ARCHIVE_FOLDER_ACCESS`, `ARCHIVE_FILES_INCOMPLETE`, `ARCHIVE_FAILED` | Lỗi khi tạo/ghi thư mục lưu trữ |
| `ATTACHMENT_LIST_INCOMPLETE` | Danh sách attachment của Intake quá dài |

## 5. Các ca kiểm thử

### Ca 1 — Email mới, conversation chưa tồn tại

**Mục đích:** đường tạo Intake mới; kiểm tra `Check_Intake_Not_Converted` sau bản vá khi Intake chưa có Ticket.

**Thực hiện**
1. Từ tài khoản người gửi, gửi email **To `flow.erp@ctin.vn`**, subject `TEST-EF-0930-A` (không tiền tố RE/FW), nội dung một dòng, không đính kèm.
2. Chờ run mới xuất hiện.

**Kết quả cần thấy**
- Run `Succeeded`.
- `If Existing Intake Message` chạy nhánh **False**. `Read Parents` chạy 0 lượt (chưa có Intake cha). `Route To Ticket` chạy nhánh **False**, `Save Intake History` xanh.
- `TSS_IntakeRequests`: **+1** dòng, `Status = New`, `IntakeCode` dạng `INT-2026-<ID>`.
- `TSS_IntakeMessages`: **+1** dòng, `IsPrimary = true`, `SequenceNo = 1`, cùng `ConversationId` với email.
- Ghi lại **ID Intake** (dùng cho Ca 2, 3).

**Dấu hiệu lỗi**
- `UNMATCHED_REPLY`: subject bắt đầu bằng RE/FW/FWD.
- Không có run nào xuất hiện: sai người nhận (không phải To/Cc `flow.erp@ctin.vn`), thư không vào Inbox, hoặc flow đang tắt.

### Ca 2 — Reply khi Intake chưa chuyển Ticket

**Mục đích:** nối reply vào Intake cũ, không tạo Intake mới.

**Thực hiện**
1. Trước khi gửi, ghi số dòng hiện tại của `TSS_IntakeRequests` và `TSS_IntakeMessages`.
2. Reply email Ca 1 (Sent Items → Reply), gửi tới `flow.erp@ctin.vn`, nội dung `reply 1`.

**Kết quả cần thấy**
- Run `Succeeded`. `Read Parents` chạy **1 lượt**: `Read Parent`, `Collect Confirmed`, `Collect Matched` đều xanh; `Collect Confirmed` và `Collect Matched` ở nhánh **False** (0 action) vì chưa có Ticket.
- `TSS_IntakeRequests`: **không tăng**.
- `TSS_IntakeMessages`: **+1** dòng, `IsPrimary = false`, `SequenceNo = 2`, cùng Intake với Ca 1.

**Dấu hiệu lỗi**
- Có Intake mới xuất hiện: conversation không khớp (reply không tạo từ đúng thư).
- `InvalidTemplate` ở `Collect Confirmed`: ZIP chưa phải bản EmptyFix hoặc chưa Save/import đúng flow.

### Ca 3 — Reply sau khi Intake đã chuyển Ticket (ca từng lỗi)

**Mục đích:** ca chính. Đây là ca gây ra lỗi `Collect Confirmed` trên production.

**Chuẩn bị**
1. Trong ứng dụng TSS trên `TestSite`, mở màn hình **Yêu cầu tiếp nhận**, tìm Intake của Ca 1 (`INT-2026-<ID>`) và **xác nhận/chuyển thành Ticket** bằng chức năng có sẵn của ứng dụng. Tên nút có thể khác; dùng đúng chức năng tạo Ticket từ Intake.
2. Kiểm tra trong `TSS_IntakeRequests`: dòng Intake đó có `Status = Confirmed` và cột lookup `ConfirmedTicketId` trỏ tới Ticket. Ghi lại **ID và mã Ticket** (dạng `TSS-YYYYMM-NNNN`).
   - Dự phòng, chỉ trên `TestSite`: nếu app không cho chuyển, có thể tạo Ticket thử rồi sửa tay `Status = Confirmed` **và** `ConfirmedTicketId` trên Intake. Phải đặt cả hai, nếu chỉ đặt một thì flow sẽ dừng với `AMBIGUOUS_ROUTE`. Không làm cách này trên production.
3. Ticket phải **chưa đóng** (trạng thái đang xử lý).
4. Ghi số dòng hiện tại của `TSS_IntakeRequests`, `TSS_IntakeMessages`, `TSS_TicketCommunicationThreads`, `TSS_TicketCommunicationMessages`.

**Thực hiện**
- Reply lại email trong chuỗi (Sent Items → Reply), nội dung `reply 2 sau khi có Ticket`, gửi tới `flow.erp@ctin.vn`.

**Kết quả cần thấy trong run**
- Run **`Succeeded`**.
- `Read Parents` (1 of 1) xanh. `Collect Confirmed` xanh, chạy nhánh **True** (1 action `Add Confirmed Ticket`). `Collect Matched` nhánh False. `Flag Broken Conversion` nhánh False.
- `Check Route` xanh (không có `Needs review`). `Route To Ticket` chạy nhánh **True**: `Use Ticket` → `Ticket History`.
- Trong `Ticket History` mọi action xanh, gồm `Read Ticket`, `Find Customer Thread`, `Create Customer Thread` (lần đầu), `Create Ticket Message`, `Archive Email` (`Check Archive Folder` … `Complete Archive`), `Update Thread History`.
- `Finish Intake Attachments`: nhánh điều kiện False, vì `IntakeId` bằng 0 khi đã đi vào Ticket. Đây là bình thường.

**Kết quả cần thấy trong dữ liệu**
- `TSS_IntakeRequests`: **không tăng**. `TSS_IntakeMessages`: **không tăng** (email này vào lịch sử Ticket, không vào Intake).
- `TSS_TicketCommunicationThreads`: có 1 dòng `ThreadKey = TKT-<TicketId>-CUSTOMER`, `Audience = Customer`. Dòng này được **tạo mới** ở lần đầu (+1); các lần sau dùng lại. `HasNewInbound = true` (Ticket chưa đóng), `LastInboundAt` là giờ nhận email.
- `TSS_TicketCommunicationMessages`: **+1** dòng, `Direction = Inbound`, `MessageKey` dạng `INTMAIL-<guid>`, `ArchiveStatus = Succeeded`, `DeliveryStatus = Received`, có link `OriginalEmlUrl` và `BodyContentUrl`.
- Thư viện `TSS_TicketCommunicationArchive` có thư mục `ticket/<TicketCode>/thread/TKT-<TicketId>-CUSTOMER/message/INTMAIL-…/` chứa `original.eml` và `body.html`.
- `TSS_Tickets`: **không bị sửa** (Status, ngày Modified không đổi). Flow này không ghi vào `TSS_Tickets`.

**Dấu hiệu lỗi và cách xử lý**
| Hiện tượng | Gợi ý nguyên nhân |
| --- | --- |
| Vẫn `InvalidTemplate` ở `Collect Confirmed` | Flow chưa nhận bản vá. Mở action trong Designer, kiểm tra biểu thức phải là `greater(int(coalesce(…,0)),0)` |
| Lỗi mới ở action **sau** `Collect Confirmed` | Nhánh `Ticket History` chưa từng chạy thật trên tenant, đây là lần đầu. Ghi lại tên action và nguyên văn lỗi |
| Lỗi 403/404 ở `Check Archive Folder`, `Create Archive Folder`, `Upload …` | Thiếu quyền hoặc sai thư viện/đường dẫn (thư mục phải nằm dưới `TestSite`) |
| Lỗi ở `Export Original Email` | Connection Outlook không đọc/xuất được thư |
| `AMBIGUOUS_ROUTE` | Intake `Confirmed` nhưng thiếu lookup Ticket, hoặc conversation dẫn tới nhiều Ticket |
| Có Intake mới xuất hiện | Route sai, kiểm tra `ConversationId` của email và message đầu tiên |

### Ca 4 — Reply sau khi Ticket đã đóng

**Mục đích:** theo quyết định nghiệp vụ, Ticket đóng chỉ lưu lịch sử, không mở lại, không bật cờ phản hồi mới.

**Chuẩn bị**
1. Đóng Ticket của Ca 3 bằng chức năng có sẵn của ứng dụng (trạng thái `Closed`).
2. Ghi lại giá trị **hiện tại** của `HasNewInbound` trên thread `TKT-<TicketId>-CUSTOMER` (thường là `true` do Ca 3) và ngày Modified của Ticket.

**Thực hiện**
- Reply lại email trong chuỗi, nội dung `reply 3 sau khi đóng`.

**Kết quả cần thấy**
- Run `Succeeded`, đường đi giống Ca 3.
- `Ticket` vẫn `Closed`; ngày Modified của Ticket không đổi.
- `HasNewInbound` **giữ nguyên** giá trị đã ghi (flow không bật cờ mới khi Ticket đã đóng). Chú ý: giá trị không nhất thiết là `false`, vì `true` có thể còn từ Ca 3.
- `LastInboundAt` cập nhật sang giờ email mới.
- `TSS_TicketCommunicationMessages`: **+1** dòng Inbound mới, `ArchiveStatus = Succeeded`.
- Không có Intake mới, không có thông báo gửi ra ngoài.

### Ca 5 — Chạy lại cùng một email (chống trùng)

**Mục đích:** một email không được ghi hai lần.

**Thực hiện** (dùng run **tạo sau khi import bản EmptyFix**, để cùng phiên bản flow)
1. Mở run của Ca 2 (email đã lưu vào Intake) → **Resubmit**. Ghi số dòng trước và sau.
2. Mở run của Ca 3 (email đã lưu vào Ticket) → **Resubmit**. Ghi số dòng trước và sau.

**Kết quả cần thấy**
- Cả hai run `Succeeded`.
- Ca 2: `Find Intake Dedup` thấy 1 dòng, `If Existing Intake Message` chạy nhánh **True**; `TSS_IntakeMessages` **không tăng**.
- Ca 3: không tìm thấy trong `TSS_IntakeMessages`, đi vào `Ticket History`; `Find Ticket Message` thấy message có sẵn nên dùng lại, bỏ qua bước archive vì `ArchiveStatus` đã `Succeeded`. `TSS_TicketCommunicationMessages` **không tăng**.

### Ca bổ sung (tùy chọn)

**Ca 6 — Reply có file đính kèm** (làm với Ticket đang xử lý, hoặc tạo chuỗi mới rồi lặp Ca 1–3): đính kèm 1 file `.pdf` nhỏ.
- Vào Ticket: thư mục archive có thêm `attachment-0.pdf`; `AttachmentsJson` của message chứa tên gốc, `archiveStatus = Succeeded`.
- Vào Intake: `TSS_IntakeRequests` có thêm attachment `IM-<MessageId>-0.pdf`.
- File có đuôi ngoài danh sách cho phép (pdf, txt, log, csv, png, jpg, jpeg, doc, docx, xls, xlsx, zip) hoặc lớn hơn 20 MiB sẽ làm run dừng với `ATTACHMENT_POLICY`. Đây là hành vi đúng.

**Ca 7 — Ticket đang xử lý nhận thư mới:** Ca 3 đã bao gồm. Xác nhận thêm `HasNewInbound = true` và Ticket không đổi trạng thái.

## 6. Nơi kiểm tra dữ liệu

| List / library (TestSite) | Cột cần xem |
| --- | --- |
| `TSS_IntakeRequests` | `IntakeCode`, `Status`, `ConfirmedTicketId`, `MatchedTicketId`, `SourceMessageId` |
| `TSS_IntakeMessages` | `IntakeId`, `IsPrimary`, `SequenceNo`, `ConversationId`, `IdempotencyKey` |
| `TSS_TicketCommunicationThreads` | `ThreadKey`, `Audience`, `TicketId`, `HasNewInbound`, `LastInboundAt` |
| `TSS_TicketCommunicationMessages` | `MessageKey`, `Direction`, `ThreadId`, `TicketId`, `ArchiveStatus`, `OriginalEmlUrl`, `AttachmentsJson` |
| `TSS_TicketCommunicationArchive` | thư mục `ticket/<TicketCode>/thread/<ThreadKey>/message/<MessageKey>/` |
| `TSS_Tickets` | `Status`, ngày Modified (không được thay đổi bởi flow) |

Đối chiếu tổng thể (chỉ đọc): chạy [check-email-reply-dedup-console.js](../../../../../scripts/sharepoint/check-email-reply-dedup-console.js) trong console của trang SharePoint `TestSite` để tìm conversation bị tách thành nhiều Intake/Ticket và Message ID trùng.

## 7. Tiêu chí đạt để chuyển sang production

- [ ] Flow checker không lỗi, Save/Turn on thành công.
- [ ] Ca 1, 2, 3, 4, 5 đều đạt đúng kết quả nêu trên.
- [ ] Không còn `InvalidTemplate` trong bất kỳ run nào.
- [ ] Mọi run `Failed` (nếu có) đều được giải thích: hoặc là dừng có chủ đích với mã rõ ràng, hoặc là lỗi đã ghi lại và xử lý.
- [ ] `TSS_Tickets` không bị flow ghi trong các ca trên.

Chỉ sau khi đạt mới import `Production-ToCc-Normalized-EmptyFix.zip` (Update) và làm lại Ca 3 bằng một email reply thật vào Intake đã có Ticket.

## 8. Bảng ghi kết quả

| Ca | Giờ gửi | Subject | ID Intake / Ticket | Link run | Kết quả | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| 1 |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |
| 3 |  |  |  |  |  |  |
| 4 |  |  |  |  |  |  |
| 5a (Intake) |  |  |  |  |  |  |
| 5b (Ticket) |  |  |  |  |  |  |

## 9. Giới hạn của tài liệu này

- Kết quả mong đợi suy ra từ mã trong `scripts/power-automate/intake-reply/` và từ ZIP staging. ZIP `ToCc-Normalized` có sửa thêm phần To/Cc so với bộ sinh, nên tên action To/Cc có thể khác (`Filter_Source_To/Cc`, `Select_Source_To/Cc`).
- Tên nút và màn hình trong ứng dụng TSS (chuyển Intake thành Ticket, đóng Ticket) chưa được xác minh trong tài liệu này. Dùng chức năng tương ứng đang có trên `TestSite`.
- Thời gian trigger nhận thư phụ thuộc Outlook; con số 1–3 phút chỉ là ước lượng.
