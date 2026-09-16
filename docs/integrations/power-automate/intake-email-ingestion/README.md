# TSS - Intake Email Ingestion — đề xuất cập nhật Flow

Cập nhật: **2026-09-16**. Trạng thái: **đề xuất, chưa import/chạy trên tenant**.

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

Không có quyền truy cập tenant/Power Automate thật trong phiên làm việc tạo ra tài liệu này — mọi JSON fragment ở §3 là **đề xuất chưa test trong Designer thật**, có thể cần chỉnh field/token cho khớp với schema output thật của connector Office 365 V3 tại thời điểm áp dụng. Người thực hiện cần tự kiểm tra từng token trong Designer (dùng "Add dynamic content") thay vì copy nguyên văn JSON này vào flow mà không xem lại.
