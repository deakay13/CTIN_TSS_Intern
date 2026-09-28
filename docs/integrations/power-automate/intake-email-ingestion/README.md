# TSS - Intake Email Ingestion — hướng dẫn cập nhật Flow

> Bản sửa mới ngày 24/09/2026: [ZIP ứng viên, hành vi và hướng dẫn kiểm thử](releases/README.md). Đã đối chiếu schema production, kiểm tra offline và import package production dạng `Update`; chưa có bằng chứng Flow checker/Save/Turn on hoặc UAT. Package staging chưa import. Phần dưới giữ lại lịch sử thiết kế ngày 17/09.

## Cập nhật thực hiện ngày 24/09/2026

### Phạm vi đã làm

1. Đọc bản export production `TSS-IntakeEmailIngestion_20260924040552.zip` và xác nhận đúng flow **TSS - Intake Email Ingestion**.
2. Kiểm tra logic chống trùng hiện tại:
   - chặn cùng một email chạy lại qua `TSS_IntakeMessages.IdempotencyKey`;
   - nối reply theo `ConversationId` khi có đúng một primary;
   - loại nhánh nối reply nếu Intake cha có trạng thái `Confirmed` hoặc `Routed`;
   - không có nhánh đọc/ghi lịch sử `TSS_Tickets` trong bản export gốc.
3. Tạo script audit chỉ đọc để đối chiếu `TSS_IntakeRequests`, `TSS_IntakeMessages` và `TSS_Tickets`: [`check-email-reply-dedup-console.js`](../../../../scripts/sharepoint/check-email-reply-dedup-console.js).
4. Đọc báo cáo audit production gồm 38 Intake, 34 Ticket và 40 IntakeMessage. Hai conversation đã tạo nhiều Intake:
   - `INT-2026-211`, `213`, `214`, `215` cùng conversation; `211` liên kết Ticket `TSS-202609-0033` (ID 3066);
   - `INT-2026-189`, `190`, `191` cùng conversation; `189` liên kết Ticket `TSS-202609-0024` (ID 3057).
5. Đối chiếu UI và Power Automate run history. Run khoảng 09:00 ngày 24/09 cho thấy:
   - `Set_Matched_Parent_Status = Confirmed`;
   - nhánh `Create Reply Message` bị skip;
   - nhánh False chạy `Create item`, `Update item`, `Create Primary Message`.
6. Tạo script readiness chỉ đọc [`check-intake-ticket-reply-readiness-console.js`](../../../../scripts/sharepoint/check-intake-ticket-reply-readiness-console.js) để kiểm tra lookup Ticket, schema Communication và dữ liệu lịch sử hiện có.
7. Báo cáo readiness xác nhận:
   - mỗi nhóm conversation lỗi chỉ dẫn tới đúng một Ticket;
   - hai Ticket 3057 và 3066 đều `Closed`;
   - hai Ticket chưa có `TSS_TicketCommunicationThreads` hoặc `TSS_TicketCommunicationMessages`;
   - các list Communication và thư viện `TSS_TicketCommunicationArchive` đã tồn tại trên production.
8. Chốt nghiệp vụ với người dùng: reply của Ticket đã đóng chỉ lưu email và attachment vào lịch sử; giữ nguyên trạng thái Ticket, không mở lại, không tạo Intake/Ticket mới, không thêm thông báo hoặc cờ phản hồi sau đóng.
9. Xây bộ tạo package tại [`scripts/power-automate/intake-reply/`](../../../../scripts/power-automate/intake-reply/) và tạo hai ZIP:
   - production: `C:/Users/ASUS/Downloads/TSS-IntakeEmailIngestion-reply-fix-candidate-20260924.zip`;
   - staging: `C:/Users/ASUS/Downloads/TSS-IntakeEmailIngestion-Staging-reply-fix-candidate-20260924.zip`.
10. Package production đã được người dùng import với lựa chọn **Update → TSS - Intake Email Ingestion**, Outlook connection `ctac@ctin.vn` và SharePoint connection `flow.erp@ctin.vn`. Ảnh danh sách flow xác nhận flow được sửa đổi sau import và đang ở trạng thái tắt tại thời điểm chụp. Chưa có bằng chứng Flow checker/Save/Turn on hoặc UAT sau import.
11. Package staging được dựng từ `TSS-IntakeEmailIngestion-Staging_20260924072437.zip`, giữ Flow ID staging, site `TestSite` và mailbox/Outlook connection `flow.erp@ctin.vn`. Chưa import package staging.

### Nguyên nhân lỗi đã xác nhận

Flow gốc chỉ nối reply khi conversation có đúng một message `IsPrimary=true` và Intake cha chưa `Confirmed`/`Routed`. Sau khi Intake được chuyển thành Ticket, reply có Message ID mới nên vượt qua dedup theo email, bị loại khỏi nhánh nối reply rồi tạo một Intake mới cùng một primary message. Từ đó conversation có nhiều primary, khiến những reply sau tiếp tục không đạt điều kiện “đúng một primary”. Flow vẫn báo `Succeeded` vì các action kỹ thuật đều thành công; sai lệch nằm ở quyết định phân nhánh nghiệp vụ.

### Trạng thái bàn giao

| Hạng mục | Trạng thái |
| --- | --- |
| Xác định nguyên nhân bằng export, dữ liệu và run history | Hoàn tất |
| Audit production read-only | Hoàn tất |
| Quyết định nghiệp vụ Ticket đóng | Đã chốt |
| Package production | Đã tạo, kiểm tra offline, đã import dạng Update |
| Flow checker/Save/Turn on production | Chưa có bằng chứng xác nhận |
| UAT production bằng reply mới | Chưa thực hiện/xác nhận |
| Package staging | Đã tạo và kiểm tra offline |
| Import/UAT staging | Chưa thực hiện/xác nhận |
| Gộp hoặc xóa các Intake trùng đã tồn tại | Ngoài phạm vi, chưa thực hiện |

Chi tiết hành vi, kiểm thử, giới hạn và cách import nằm tại [tài liệu release ngày 24/09/2026](releases/README.md).

Cập nhật: **2026-09-17**. Trạng thái: **đã import và kiểm thử một phần trên `TestSite` với mailbox `flow.erp@ctin.vn`; chưa xác nhận triển khai production**.

Tài liệu này mô tả thay đổi cần áp dụng thủ công (qua Power Automate Designer) cho flow **"TSS - Intake Email Ingestion"** đang chạy thật trên tenant, để khắc phục hiện tượng mỗi email trao đổi qua lại tạo ra một Intake card mới trên màn hình "Yêu cầu tiếp nhận". Không có bước nào ở đây được tự động deploy — cần người có quyền Power Automate mở flow, sửa theo hướng dẫn, lưu draft, rồi mới publish.

## 1. Hiện trạng đã xác nhận (đọc từ export flow thật, `clientLastModifiedTime: 2026-09-15`)

- **Trigger mailbox thực tế là `c_htkt@ctin.vn`** (`When_a_new_email_arrives_(V3)`, tham số `to`), không phải `flow.erp@ctin.vn` như một số tài liệu cũ mô tả. `flow.erp@ctin.vn` trong export chỉ là tên connection SharePoint (service account ghi dữ liệu), không phải mailbox được theo dõi.
- Bước "dedup" hiện tại (`Get_items` trên `TSS_IntakeRequests`) dùng filter cố định `SourceMessageId eq ''` — không nội suy `internetMessageId` thật — và `Create_item`/`Update_item` **không ghi giá trị nào** vào cột `SourceMessageId`. Kết quả: mọi email đến, kể cả reply, đều rơi vào nhánh `Create_item` và tạo Intake mới.
- Flow hiện có 4 action chính: `Get_items` → `If` (length==0) → `Create_item` → `Update_item` (đổi `IntakeCode` thành `INT-{year}-{ID}`) → `Apply_to_each` attachment → `Add_attachment`.

## 2. Thay đổi đề xuất

Thêm một bước match reply **trước** bước dedup hiện tại, dùng list mới `TSS_IntakeMessages` (xem [migration](../../../../.docs/knowledge/sharepoint/INT/email/migrate-int-intake-messages-schema.js) — **phải apply migration này trước**, flow sẽ lỗi nếu list chưa tồn tại).

Luồng mới:

```
1. Get_items trên TSS_IntakeMessages, filter theo InReplyTo/References của email đến
   (xem §3 — Option A)
2. If (tìm thấy đúng 1 Intake chưa convert)
   → TRUE: Create_item trên TSS_IntakeMessages (append reply vào Intake đó)
            KHÔNG tạo TSS_IntakeRequests mới, KHÔNG đổi Status
   → FALSE: giữ nguyên logic Create_item/Update_item hiện có trên TSS_IntakeRequests,
            SAU ĐÓ thêm Create_item trên TSS_IntakeMessages
            (SequenceNo=1, IsPrimary=true) cho email đầu tiên của Intake mới
3. (không đổi) Apply_to_each attachment → Add_attachment trên TSS_IntakeRequests
```

Đồng thời sửa luôn 2 lỗi ở §1 khi có dịp: filter dedup nội suy đúng `internetMessageId`, và `Create_item`/`Update_item` ghi giá trị thật vào `SourceMessageId`.

## 3. Option A — flow tự truy vấn OData (khuyến nghị cho v1)

Không cần thêm hạ tầng (child flow/Azure Function). Flow tự gọi SharePoint `Get_items` trên `TSS_IntakeMessages`.

**Action mới `Get_Reply_Candidates`** (SharePoint "Get items", đặt trước `Get_items` hiện có):

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "parameters": {
      "dataset": "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
      "table": "TSS_IntakeMessages",
      "$filter": "InternetMessageId eq '@{triggerOutputs()?['body/internetMessageId']}'",
      "$select": "Id,IntakeId/Id,IntakeId/Status,InternetMessageId",
      "$expand": "IntakeId",
      "$top": 5
    },
    "host": { "apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline", "operationId": "GetItems" }
  }
}
```

Nếu cần khớp cả theo `References` (chuỗi nhiều Message-ID cách nhau bởi khoảng trắng), lặp `split(triggerOutputs()?['body/internetMessageId... references header ...'], ' ')` bằng `Apply to each` bọc quanh một `Get_items` tương tự, gộp kết quả — action Office 365 "When a new email arrives" không có sẵn field `references` chuẩn hoá, nên bước này thường cần Graph enrichment nếu triển khai đầy đủ; với v1 có thể tạm bỏ qua fallback `References` và chỉ dùng `InReplyTo` nếu connector cung cấp được.

**Condition sau đó** (`If_Reply_Match_Found`):

```json
{
  "type": "If",
  "expression": {
    "and": [
      { "equals": ["@length(outputs('Get_Reply_Candidates')?['body/value'])", 1] },
      { "not": { "equals": ["@outputs('Get_Reply_Candidates')?['body/value'][0]['IntakeId']['Status']", "Confirmed"] } },
      { "not": { "equals": ["@outputs('Get_Reply_Candidates')?['body/value'][0]['IntakeId']['Status']", "Routed"] } }
    ]
  }
}
```

Nhánh `TRUE` — `Create_Reply_Message` (SharePoint "Create item" trên `TSS_IntakeMessages`):

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "parameters": {
      "dataset": "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
      "table": "TSS_IntakeMessages",
      "item/IntakeIdId": "@outputs('Get_Reply_Candidates')?['body/value'][0]['IntakeId']['Id']",
      "item/InternetMessageId": "@triggerOutputs()?['body/internetMessageId']",
      "item/IdempotencyKey": "@{toLower(trim(triggerOutputs()?['body/internetMessageId']))}",
      "item/SequenceNo": "@add(outputs('Get_Reply_Candidates')?['body/value'][0]['SequenceNo'], 1)",
      "item/IsPrimary": false,
      "item/Subject": "@triggerOutputs()?['body/subject']",
      "item/SenderEmail": "@triggerOutputs()?['body/from']",
      "item/SenderName": "@triggerOutputs()?['body/importance']",
      "item/BodyOriginal": "<p class=\"editor-paragraph\">@{triggerOutputs()?['body/body']}</p>",
      "item/ReceivedAt": "@triggerOutputs()?['body/receivedDateTime']"
    },
    "host": { "apiId": "/providers/Microsoft.PowerApps/apis/shared_sharepointonline", "operationId": "PostItem" }
  }
}
```

(`item/SenderName` ở trên trỏ nhầm field làm ví dụ khung sườn — thay bằng field tên người gửi thật mà trigger V3 cung cấp, kiểm tra lại trong Designer trước khi lưu.)

Nhánh `FALSE` — giữ nguyên `Get_items`/`If`/`Create_item`/`Update_item` hiện có trên `TSS_IntakeRequests`, sau đó thêm một `Create_item` trên `TSS_IntakeMessages` ngay sau `Update_item`:

```json
{
  "item/IntakeIdId": "@outputs('Update_item')?['body/Id']",
  "item/InternetMessageId": "@triggerOutputs()?['body/internetMessageId']",
  "item/IdempotencyKey": "@{toLower(trim(triggerOutputs()?['body/internetMessageId']))}",
  "item/SequenceNo": 1,
  "item/IsPrimary": true,
  "item/Subject": "@triggerOutputs()?['body/subject']",
  "item/SenderEmail": "@triggerOutputs()?['body/from']",
  "item/BodyOriginal": "<p class=\"editor-paragraph\">@{triggerOutputs()?['body/body']}</p>",
  "item/ReceivedAt": "@triggerOutputs()?['body/receivedDateTime']"
}
```

## 4. Option B — child flow riêng (không bắt buộc cho v1)

Thay vì để flow tự query OData, có thể tách logic match ra một HTTP-triggered child flow bọc lại đúng luật trong [`IntakeReplyMatchPolicy.ts`](../../../../src/features/intakeRequest/email/policies/IntakeReplyMatchPolicy.ts), theo hướng đã mô tả sơ bộ tại [`int-email-classification-child-flow.md`](../../../../.docs/knowledge/sharepoint/INT/email/int-email-classification-child-flow.md). Dễ bảo trì hơn (một chỗ giữ luật match) nhưng cần thêm HTTP trigger + OAuth, và tài liệu child-flow đó tự ghi nhận **chưa có definition/solution import hoặc run ID UAT nào chứng minh hoạt động**. Không bắt buộc cho v1 — chỉ chọn nếu người triển khai đã có sẵn hạ tầng để làm việc này an toàn.

## 5. Thứ tự triển khai bắt buộc

1. Chạy migration [`migrate-int-intake-messages-schema.js`](../../../../.docs/knowledge/sharepoint/INT/email/migrate-int-intake-messages-schema.js) trên site thật (dry-run trước, apply sau khi `plan.conflicts=[]`).
2. Xác minh `verificationPlan.conflicts=[]` bằng audit script đi kèm.
3. Đảm bảo code ứng dụng (repository/UI đọc `TSS_IntakeMessages`) đã được deploy — code này tự bỏ qua an toàn nếu list chưa tồn tại, nên deploy trước bước 1/2 cũng an toàn, nhưng deploy Flow (bước 4) phải sau khi có list.
4. Sửa flow theo §2/§3 trong Designer, lưu draft, test bằng một mailbox thử trước khi publish vào `c_htkt@ctin.vn` thật.
5. Gửi một email mới + một email "Reply" thật vào mailbox thử, xác nhận: email đầu tạo 1 Intake mới với đúng 1 `TSS_IntakeMessages` (`IsPrimary=true`), email reply **không** tạo Intake mới mà chỉ thêm 1 `TSS_IntakeMessages` (`IsPrimary=false`) dưới Intake cũ.

## 6. Việc không thể xác minh từ phiên làm việc này

Các JSON fragment ở §3 là khung tham khảo và có thể cần chỉnh field/token cho khớp với schema output thật của connector Office 365 V3 tại thời điểm áp dụng. Người thực hiện cần kiểm tra từng token trong Designer (dùng "Add dynamic content") thay vì copy nguyên văn JSON mà không xem lại.

Kết quả kiểm thử ngày 2026-09-17 chỉ xác nhận trên `TestSite` rằng email reply có thể được append thành item mới trong `TSS_IntakeMessages` sau khi sửa `ConversationId` thành cột không unique. Kết quả này chưa xác nhận production mailbox, toàn bộ nhánh recovery, attachment, đồng thời hoặc reconciliation.

## 7. `BodyOriginal` dài khi nhận email reply và việc cần làm sau

### 7.1. Hiện tượng và nguyên nhân

Trigger Office 365 Outlook `When a new email arrives (V3)` trả `body/body` dưới dạng HTML hoàn chỉnh. Với email reply, payload thường chứa cả:

- phần người dùng vừa nhập;
- thông tin trích dẫn như `Từ`, `Đã gửi`, `Đến`, `Cc`, `Chủ đề`;
- toàn bộ email cũ trong cùng chuỗi;
- CSS và các thẻ HTML do Outlook sinh ra.

Flow hiện ghi nguyên `triggerOutputs()?['body/body']` vào `TSS_IntakeMessages.BodyOriginal`. Vì vậy một reply chỉ có một dòng vẫn tạo ra `BodyOriginal` rất dài, và các reply sau có thể tiếp tục tích lũy toàn bộ lịch sử phía dưới. Đây là hành vi dự kiến của payload Outlook, không phải SharePoint tự nối thêm dữ liệu.

### 7.2. Quyết định lưu trữ

- Giữ `BodyOriginal` là bản HTML nguyên gốc phục vụ audit, đối soát và xử lý lại.
- Không ghi đè `BodyOriginal` bằng nội dung đã cắt vì sẽ làm mất bằng chứng nguồn.
- Khi triển khai tiếp, thêm một cột riêng như `BodyLatest` hoặc `BodyClean` để lưu phần nội dung mới của riêng message hiện tại.
- UI lịch sử email nên ưu tiên hiển thị `BodyLatest`; chỉ mở `BodyOriginal` khi người dùng cần xem bản gốc.

### 7.3. Phương án v1 cho Outlook Web

Với HTML quan sát được từ Outlook Web, phần trích dẫn cũ thường bắt đầu tại:

```html
<div id="divRplyFwdMsg"
```

Phương án v1 trong Power Automate:

1. Lấy `triggerOutputs()?['body/body']`.
2. Nếu có marker `divRplyFwdMsg`, lấy phần HTML đứng trước marker; nếu không có marker thì dùng toàn bộ body.
3. Chạy action **Html to text** trên phần vừa tách.
4. `trim(...)` kết quả và ghi vào `BodyLatest`.
5. Vẫn ghi toàn bộ HTML ban đầu vào `BodyOriginal`.

Marker trên chỉ là heuristic theo Outlook Web, không phải chuẩn email dùng chung. Cần test thêm với Outlook Desktop, mobile, ngôn ngữ khác, forward, chữ ký, disclaimer và email do hệ thống gửi. Không tách bằng các chuỗi hiển thị như `From:`/`Từ:` nếu chưa có fallback vì chúng phụ thuộc ngôn ngữ và client.

Nếu cần độ chính xác cao giữa nhiều mail client, đánh giá Microsoft Graph `uniqueBody` tại integration boundary thay vì mở rộng heuristic trong Flow.

### 7.4. Checklist triển khai sau

1. Bổ sung cột `BodyLatest` dạng Multiple lines of text vào migration và audit của `TSS_IntakeMessages` trên cả `TestSite` và production.
2. Cập nhật các action `Create_Primary_Message`, `Create_Reply_Message` và `Recover_Primary_Message` để ghi cả `BodyOriginal` và `BodyLatest`.
3. Cập nhật model/mapper/repository/UI đọc `BodyLatest`, có fallback về `BodyOriginal` cho dữ liệu cũ.
4. Test email đầu, reply nhiều cấp, reply có chữ ký, reply có attachment, Outlook Web/Desktop/mobile và email không có marker.
5. Xác nhận `ConversationId` **không unique**; nhiều message trong cùng chuỗi bắt buộc dùng chung giá trị này. Chỉ `IdempotencyKey` cần unique.
