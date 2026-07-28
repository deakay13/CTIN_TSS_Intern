# Kế hoạch triển khai tài liệu ngữ cảnh AI từ SRS TSS v2.0

> **Dành cho agent thực thi:** BẮT BUỘC dùng sub-skill `superpowers:subagent-driven-development` (khuyến nghị) hoặc `superpowers:executing-plans` để triển khai kế hoạch này theo từng task. Các bước sử dụng checkbox (`- [ ]`) để theo dõi.

**Mục tiêu:** Tạo một file Markdown tiếng Việt duy nhất, đầy đủ nhưng đã biên tập, giúp AI hiểu SRS mục tiêu TSS/TMS v2.0 để phát triển và review code.

**Kiến trúc:** Tài liệu được tổ chức theo hướng từ tổng quan đến chi tiết: Ngữ cảnh nhanh → kiến trúc/actor/vòng đời → bảy module → dữ liệu/NFR → truy vết. Mỗi module dùng record có cấu trúc và giữ nguyên mã FR, BR, Flow cùng tham chiếu nguồn.

**Công cụ:** Markdown, PowerShell, ripgrep (`rg`), Git.

## Ràng buộc toàn cục

- Chỉ dùng tám file SRS v2.0 trong `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS` làm nguồn chuẩn.
- Nội dung diễn giải dùng tiếng Việt; giữ nguyên mã định danh và thuật ngữ kỹ thuật tiếng Anh.
- Không đưa hiện trạng source code hoặc tài liệu reverse-engineered cũ vào SRS mục tiêu.
- Loại bỏ metadata Excel, merged-cell mapping, tọa độ ô và dòng trống.
- Không tự tạo yêu cầu nghiệp vụ; mọi nội dung suy ra phải gắn nhãn `Suy ra`.
- Mỗi FR, BR, Flow và Screen Contract phải có tham chiếu nguồn.
- Tài liệu đầu ra duy nhất là `.docs/documents/tss-srs-v2-ai-context.md`.
- Không sửa hoặc stage `.gitignore`, `config/package-solution.json` và `src/webparts/tss/TssWebPart.manifest.json`.

---

## Cấu trúc file

- Tạo: `.docs/documents/tss-srs-v2-ai-context.md`
  - Chứa toàn bộ ngữ cảnh nhanh, kiến trúc, actor/RBAC, vòng đời, yêu cầu module, mô hình dữ liệu, NFR và ma trận truy vết.
- Không tạo script sinh tài liệu hoặc artifact trung gian trong repository; các lệnh kiểm tra chỉ đọc file nguồn và file đầu ra.

### Task 1: Khóa inventory nguồn và tạo bộ khung tài liệu

**Files:**

- Tạo: `.docs/documents/tss-srs-v2-ai-context.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\index.md`
- Đọc: tám file SRS v2.0 trong thư mục nguồn

**Interfaces:**

- Consumes: Tám tài liệu SRS v2.0 và design spec `docs/superpowers/specs/2026-07-28-tss-srs-ai-context-consolidation-design.md`.
- Produces: Bộ khung heading ổn định và bảng inventory được các task sau bổ sung nội dung.

- [ ] **Bước 1: Xác nhận file đầu ra chưa tồn tại hoặc ghi nhận trạng thái hiện có**

Chạy:

```powershell
$target = '.docs\documents\tss-srs-v2-ai-context.md'
Test-Path -LiteralPath $target
git status --short -- $target
```

Kỳ vọng với lần tạo đầu tiên: `False` và không có thay đổi Git cho file đích.

- [ ] **Bước 2: Xác nhận inventory định danh nguồn**

Chạy:

```powershell
$sourceDir = 'C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS'
$modules = @('ADM','MDM','SLA','TKT','INT','FRM','REP')
foreach ($module in $modules) {
  $file = Get-ChildItem -LiteralPath $sourceDir -Filter "*-$module-v2.0.md" | Select-Object -First 1
  $text = Get-Content -Raw -LiteralPath $file.FullName
  $fr = [regex]::Matches($text, "\b$module-FR-\d{2}\b").Value | Sort-Object -Unique
  $br = [regex]::Matches($text, "\b$module-BR-\d{2}\b").Value | Sort-Object -Unique
  $fl = [regex]::Matches($text, "\b$module-FL-\d{2}\b").Value | Sort-Object -Unique
  [pscustomobject]@{ Module = $module; FR = $fr.Count; BR = $br.Count; Flow = $fl.Count }
}
```

Kỳ vọng cho từng module ADM, MDM, SLA, TKT, INT, FRM và REP: `FR=10`, `BR=9`, `Flow=5`. Tổng inventory: 70 FR, 63 BR và 35 Flow.

- [ ] **Bước 3: Tạo phần đầu và toàn bộ heading cấp cao**

Dùng `apply_patch` tạo file với:

- Tiêu đề tài liệu, phiên bản, ngày tổng hợp và mục đích.
- `Hướng dẫn đọc dành cho AI`.
- Bảng tám nguồn chuẩn và quy tắc ưu tiên nguồn.
- Mục lục có anchor ổn định.
- Các heading cho Tổng quan, Kiến trúc, Actor/RBAC, Vòng đời, ADM, MDM, SLA, FRM, TKT, INT, REP, Dữ liệu hợp nhất, NFR và Truy vết.
- Bảng inventory ghi rõ 70 FR, 63 BR và 35 Flow.

- [ ] **Bước 4: Kiểm tra bộ khung**

Chạy:

```powershell
$target = '.docs\documents\tss-srs-v2-ai-context.md'
rg -n "^# |^## " $target
rg -n "ADM|MDM|SLA|FRM|TKT|INT|REP|70 FR|63 BR|35 Flow" $target
git diff --check -- $target
```

Kỳ vọng: đủ các heading/module, có số inventory và `git diff --check` không báo lỗi.

- [ ] **Bước 5: Commit bộ khung**

```powershell
git add -- '.docs/documents/tss-srs-v2-ai-context.md'
git commit -m "docs: scaffold AI-ready TSS SRS context"
```

### Task 2: Viết ngữ cảnh nhanh, kiến trúc, actor và vòng đời xuyên suốt

**Files:**

- Sửa: `.docs/documents/tss-srs-v2-ai-context.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\0.20260728-SL_SRS-TSS-v2.0.md`

**Interfaces:**

- Consumes: Bộ khung Task 1 và SRS cấp hệ thống.
- Produces: Ngữ cảnh chung làm nền cho mọi module, gồm glossary, ranh giới hệ thống, RBAC và vòng đời end-to-end.

- [ ] **Bước 1: Điền Ngữ cảnh nhanh và Tổng quan nghiệp vụ**

Tổng hợp có truy vết:

- Bài toán đa kênh Email/Chat/Hotline.
- Mục tiêu chuẩn hóa Ticket, SLA, phân công, Worklog, audit và báo cáo.
- Phạm vi, ngoài phạm vi, business value và success criteria.
- Glossary cho Ticket, Intake, SLA, Worklog, Triage, Resolve, Close, Escalation, Snapshot, Data Scope và Soft Delete.

- [ ] **Bước 2: Điền Kiến trúc và ranh giới hệ thống**

Ghi rõ:

- SPFx React/TypeScript chạy trên SharePoint Page và Teams App.
- SharePoint Lists/Document Libraries lưu dữ liệu nghiệp vụ.
- HRM là source of truth và TSS chỉ đọc.
- Exchange/Graph/Shared Mailbox cung cấp Email Intake.
- Power Automate hoặc Azure Function xử lý background job.
- SPFx không chạy job nền và không tự đọc private Teams chat trong MVP.
- Các thao tác ghi đi qua service layer, kiểm tra RBAC/validation và ghi audit.

- [ ] **Bước 3: Điền Actor, RBAC và Data Scope**

Giữ đủ actor:

- System Admin
- Điều phối HTKT
- Team Lead
- Support Engineer
- PM/Project Owner
- Intake Processor
- Leadership Viewer
- HRM
- M365 Automation

Mô tả chuỗi Permission Action → Permission Set → Assignment → Data Scope; nêu deny-by-default, site-access prerequisite và nguyên tắc không dùng item-level permission đại trà.

- [ ] **Bước 4: Viết vòng đời nghiệp vụ xuyên suốt**

Mô tả theo thứ tự:

1. Tạo Intake hoặc Ticket thủ công.
2. Xác nhận và chuẩn hóa Customer/Project/Device/SLA.
3. Triage và routing.
4. Phân công team, primary assignee và collaborator.
5. Xử lý, Worklog, mốc SLA, pause/resume và escalation.
6. Resolve, Dynamic Form, phê duyệt và Close.
7. Reopen hoặc Cancel theo permission và transition rule.

Tại mỗi giai đoạn ghi rõ snapshot, audit, notification, permission và entity chính.

- [ ] **Bước 5: Kiểm tra nội dung nền**

Chạy:

```powershell
$target = '.docs\documents\tss-srs-v2-ai-context.md'
rg -n "SPFx|SharePoint Lists|HRM|Power Automate|deny-by-default|Data Scope|Intake.*Ticket|Resolve|Close|Snapshot|Soft Delete" $target
git diff --check -- $target
```

Kỳ vọng: tất cả khái niệm bắt buộc xuất hiện và không có lỗi whitespace.

- [ ] **Bước 6: Commit ngữ cảnh hệ thống**

```powershell
git add -- '.docs/documents/tss-srs-v2-ai-context.md'
git commit -m "docs: add TSS system context and lifecycle"
```

### Task 3: Hợp nhất module ADM và MDM

**Files:**

- Sửa: `.docs/documents/tss-srs-v2-ai-context.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\1.20260728-FL_SRS-ADM-v2.0.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\2.20260728-FL_SRS-MDM-v2.0.md`

**Interfaces:**

- Consumes: Actor/RBAC và glossary từ Task 2.
- Produces: Đặc tả ADM và MDM cho routing, quyền, Customer, Project, Device và Serial Number.

- [ ] **Bước 1: Viết ADM Feature Overview và dependency**

Nêu mục tiêu, actor, phạm vi, ngoài phạm vi, hệ thống liên quan và quan hệ ADM → TKT/MDM/SLA/INT/REP.

- [ ] **Bước 2: Viết đủ ADM requirement records**

Tạo record cho `ADM-FR-01` đến `ADM-FR-10`, giữ actor, yêu cầu, BR/Flow liên quan, dữ liệu, UI, validation, điều kiện nghiệm thu và nguồn.

- [ ] **Bước 3: Viết ADM Business Rules, Flows, Data Contract và Screen Contracts**

Giữ đủ `ADM-BR-01` đến `ADM-BR-09` và `ADM-FL-01` đến `ADM-FL-05`. Bao phủ HRM source of truth, unique employee, single leader, active member, soft delete, routing precedence, deny-by-default, site access và audit.

- [ ] **Bước 4: Viết MDM Feature Overview và dependency**

Nêu quan hệ Customer → Project → Device/Serial Number, liên kết SLA và cách TKT/INT sử dụng master data.

- [ ] **Bước 5: Viết đủ MDM requirement records**

Tạo record cho `MDM-FR-01` đến `MDM-FR-10` với actor, rule, flow, data, UI, validation, acceptance và nguồn.

- [ ] **Bước 6: Viết MDM Business Rules, Flows, Data Contract và Screen Contracts**

Giữ đủ `MDM-BR-01` đến `MDM-BR-09` và `MDM-FL-01` đến `MDM-FL-05`. Bao phủ active reference, project service window, unique Serial Number, replacement history, import preview, inactive/expired và audit.

- [ ] **Bước 7: Kiểm tra coverage ADM/MDM**

Chạy:

```powershell
$target = '.docs\documents\tss-srs-v2-ai-context.md'
foreach ($module in @('ADM','MDM')) {
  $text = Get-Content -Raw -LiteralPath $target
  $fr = [regex]::Matches($text, "\b$module-FR-\d{2}\b").Value | Sort-Object -Unique
  $br = [regex]::Matches($text, "\b$module-BR-\d{2}\b").Value | Sort-Object -Unique
  $fl = [regex]::Matches($text, "\b$module-FL-\d{2}\b").Value | Sort-Object -Unique
  [pscustomobject]@{ Module = $module; FR = $fr.Count; BR = $br.Count; Flow = $fl.Count }
}
git diff --check -- $target
```

Kỳ vọng cho ADM và MDM: `FR=10`, `BR=9`, `Flow=5`.

- [ ] **Bước 8: Commit ADM và MDM**

```powershell
git add -- '.docs/documents/tss-srs-v2-ai-context.md'
git commit -m "docs: consolidate ADM and MDM requirements"
```

### Task 4: Hợp nhất module SLA và FRM

**Files:**

- Sửa: `.docs/documents/tss-srs-v2-ai-context.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\3.20260728-FL_SRS-SLA-v2.0.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\6.20260728-FL_SRS-FRM-v2.0.md`

**Interfaces:**

- Consumes: Customer/Project từ MDM, permission từ ADM và vòng đời toàn hệ thống.
- Produces: Đặc tả SLA policy/calendar/deadline/event và Dynamic Form/Email Template theo version.

- [ ] **Bước 1: Viết đầy đủ module SLA**

Bao gồm:

- `SLA-FR-01` đến `SLA-FR-10`
- `SLA-BR-01` đến `SLA-BR-09`
- `SLA-FL-01` đến `SLA-FL-05`
- SLA Definition, Business Calendar, version/publish, policy selection, snapshot deadline, status, pause/resume, warning/escalation và recalculation.
- Data Contract và Screen Contract có nguồn.

- [ ] **Bước 2: Viết đầy đủ module FRM**

Bao gồm:

- `FRM-FR-01` đến `FRM-FR-10`
- `FRM-BR-01` đến `FRM-BR-09`
- `FRM-FL-01` đến `FRM-FL-05`
- Form Template, field types, runtime resolution, ResponseJson/ResponseSummary, versioning, Email Template, whitelist variable, preview, publish/archive và chống HTML/script nguy hiểm.
- Data Contract và Screen Contract có nguồn.

- [ ] **Bước 3: Mô tả rõ tích hợp SLA/FRM với TKT**

Liên kết:

- TKT tạo deadline snapshot từ SLA.
- Worklog/status cập nhật SLA Event.
- Resolve/Close/Escalate chọn Dynamic Form theo Action và Scope.
- Response lịch sử giữ TemplateCode/Version.
- Notification sử dụng template đã publish.

- [ ] **Bước 4: Kiểm tra coverage SLA/FRM**

Chạy lệnh coverage như Task 3 với `@('SLA','FRM')`.

Kỳ vọng cho SLA và FRM: `FR=10`, `BR=9`, `Flow=5`.

- [ ] **Bước 5: Commit SLA và FRM**

```powershell
git add -- '.docs/documents/tss-srs-v2-ai-context.md'
git commit -m "docs: consolidate SLA and form requirements"
```

### Task 5: Hợp nhất module TKT và INT

**Files:**

- Sửa: `.docs/documents/tss-srs-v2-ai-context.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\4.20260728-FL_SRS-TKT-v2.0.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\5.20260728-FL_SRS-INT-v2.0.md`

**Interfaces:**

- Consumes: ADM routing/RBAC, MDM master data, SLA calculation và FRM runtime resolution.
- Produces: Đặc tả vòng đời Ticket trung tâm và Intake-to-Ticket mapping.

- [ ] **Bước 1: Viết đầy đủ module TKT**

Bao gồm:

- `TKT-FR-01` đến `TKT-FR-10`
- `TKT-BR-01` đến `TKT-BR-09`
- `TKT-FL-01` đến `TKT-FL-05`
- TicketCode, snapshot, triage, assignment/reassignment, state transition, Worklog, SLA milestones, Resolve/Close, approval, escalation, reopen, cancel và search/queue.
- Data Contract và Screen Contract có nguồn.

- [ ] **Bước 2: Chuẩn hóa state machine Ticket**

Ghi rõ trạng thái New, Triage, Assigned, In Progress, Waiting, Resolved, Pending Approval, Closed và Cancelled; actor/action hợp lệ, điều kiện trước, side effect, audit và notification.

- [ ] **Bước 3: Viết đầy đủ module INT**

Bao gồm:

- `INT-FR-01` đến `INT-FR-10`
- `INT-BR-01` đến `INT-BR-09`
- `INT-FL-01` đến `INT-FL-05`
- Shared Mailbox Intake, Chat/Hotline form, Intake Queue, master-data suggestion, confirm/reject/duplicate, idempotency, attachment, acknowledgement, retry và integration log.
- Data Contract và Screen Contract có nguồn.

- [ ] **Bước 4: Mô tả mapping Intake → Ticket**

Chỉ rõ:

- Field nguồn và field đích.
- Dữ liệu bắt buộc phải bổ sung.
- Chỉ gửi acknowledgement sau khi Ticket được tạo thành công.
- Dùng SourceMessageId/InternetMessageId và content hash để chống trùng.
- Chuyển attachment link và lưu liên kết Intake/Ticket.

- [ ] **Bước 5: Kiểm tra coverage TKT/INT**

Chạy lệnh coverage như Task 3 với `@('TKT','INT')`.

Kỳ vọng cho TKT và INT: `FR=10`, `BR=9`, `Flow=5`.

- [ ] **Bước 6: Commit TKT và INT**

```powershell
git add -- '.docs/documents/tss-srs-v2-ai-context.md'
git commit -m "docs: consolidate ticket and intake requirements"
```

### Task 6: Hợp nhất REP, mô hình dữ liệu và yêu cầu phi chức năng

**Files:**

- Sửa: `.docs/documents/tss-srs-v2-ai-context.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\7.20260728-FL_SRS-REP-v2.0.md`
- Đọc: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS\0.20260728-SL_SRS-TSS-v2.0.md`
- Đọc: Data Definition của bảy Feature Level SRS

**Interfaces:**

- Consumes: Entity, event và scope của tất cả module trước.
- Produces: REP, data model hợp nhất và toàn bộ NFR/cross-cutting constraints.

- [ ] **Bước 1: Viết đầy đủ module REP**

Bao gồm:

- `REP-FR-01` đến `REP-FR-10`
- `REP-BR-01` đến `REP-BR-09`
- `REP-FL-01` đến `REP-FL-05`
- KPI, filter, drill-down, SLA Risk/Overdue, workload, Customer/Project report, SLA timeline, export, Saved View và query optimization.
- Data Contract và Screen Contract có nguồn.

- [ ] **Bước 2: Hợp nhất mô hình dữ liệu**

Tạo catalog theo entity/list, gồm:

- Owner module
- Mục đích
- Khóa và quan hệ
- Required/Unique/Indexed
- Snapshot/append-only/soft-delete behavior
- Module đọc và module ghi
- Tham chiếu FR/BR

Không sao chép một field ở nhiều bảng; dùng liên kết nội bộ khi field được nhiều module sử dụng.

- [ ] **Bước 3: Viết yêu cầu phi chức năng**

Giữ đầy đủ các nhóm:

- Performance
- Security
- Data Consistency & Integrity
- Usability
- Reliability & Availability
- Integration
- Logging & Monitoring
- Maintainability & Extensibility

Giữ các giá trị định lượng như tải danh sách trong `≤ 5 giây`, tối thiểu `50 người dùng đồng thời`, dashboard mặc định `30 ngày`, indexed query và pagination.

- [ ] **Bước 4: Kiểm tra REP và NFR**

Chạy:

```powershell
$target = '.docs\documents\tss-srs-v2-ai-context.md'
$text = Get-Content -Raw -LiteralPath $target
$fr = [regex]::Matches($text, '\bREP-FR-\d{2}\b').Value | Sort-Object -Unique
$br = [regex]::Matches($text, '\bREP-BR-\d{2}\b').Value | Sort-Object -Unique
$fl = [regex]::Matches($text, '\bREP-FL-\d{2}\b').Value | Sort-Object -Unique
[pscustomobject]@{ FR = $fr.Count; BR = $br.Count; Flow = $fl.Count }
rg -n "≤ 5 giây|50 người dùng|30 ngày|indexed|pagination|Audit|Soft Delete" $target
git diff --check -- $target
```

Kỳ vọng: REP có `FR=10`, `BR=9`, `Flow=5`; các ràng buộc NFR định lượng đều xuất hiện.

- [ ] **Bước 5: Commit REP, dữ liệu và NFR**

```powershell
git add -- '.docs/documents/tss-srs-v2-ai-context.md'
git commit -m "docs: add reports data model and nonfunctional requirements"
```

### Task 7: Tạo truy vết và chạy kiểm tra cuối

**Files:**

- Sửa: `.docs/documents/tss-srs-v2-ai-context.md`
- Kiểm tra: tám file SRS nguồn

**Interfaces:**

- Consumes: Tất cả phần nội dung từ Task 1–6.
- Produces: Tài liệu hoàn chỉnh, có truy vết và kết quả QA xác nhận độ bao phủ.

- [ ] **Bước 1: Tạo ma trận truy vết**

Mỗi dòng gồm:

- Requirement ID
- Business Rule liên quan
- Business Flow liên quan
- Entity/List
- Screen Contract
- Task Type hoặc task mapping từ nguồn
- Source file

Nếu nguồn không xác định quan hệ, để ô trống có chủ đích; không suy diễn.

- [ ] **Bước 2: Tạo bản đồ phụ thuộc module và bản đồ nguồn**

Ghi rõ luồng ADM/MDM/SLA/FRM → TKT, INT → TKT và TKT/SLA/Worklog → REP. Mỗi module liên kết về section chi tiết và file nguồn.

- [ ] **Bước 3: Ghi kết quả xung đột và tham chiếu chưa phân giải**

Nếu không phát hiện trường hợp nào sau đối chiếu, ghi rõ:

- Không phát hiện xung đột nguồn trong phạm vi kiểm tra.
- Không phát hiện tham chiếu chưa phân giải trong phạm vi kiểm tra.

Không để section rỗng.

- [ ] **Bước 4: So sánh coverage toàn bộ module**

Chạy:

```powershell
$sourceDir = 'C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS'
$target = '.docs\documents\tss-srs-v2-ai-context.md'
$targetText = Get-Content -Raw -LiteralPath $target
$modules = @('ADM','MDM','SLA','TKT','INT','FRM','REP')
$result = foreach ($module in $modules) {
  $sourceFile = Get-ChildItem -LiteralPath $sourceDir -Filter "*-$module-v2.0.md" | Select-Object -First 1
  $sourceText = Get-Content -Raw -LiteralPath $sourceFile.FullName
  foreach ($kind in @('FR','BR','FL')) {
    $pattern = "\b$module-$kind-\d{2}\b"
    $sourceIds = [regex]::Matches($sourceText, $pattern).Value | Sort-Object -Unique
    $targetIds = [regex]::Matches($targetText, $pattern).Value | Sort-Object -Unique
    [pscustomobject]@{
      Module = $module
      Kind = $kind
      Source = $sourceIds.Count
      Target = $targetIds.Count
      Missing = (($sourceIds | Where-Object { $_ -notin $targetIds }) -join ', ')
    }
  }
}
$result | Format-Table -AutoSize
if ($result | Where-Object { $_.Source -ne $_.Target -or $_.Missing }) { exit 1 }
```

Kỳ vọng: mọi dòng có `Source=Target`, cột `Missing` rỗng và exit code 0.

- [ ] **Bước 5: Kiểm tra nguồn, nội dung nhiễu và chất lượng Markdown**

Chạy:

```powershell
$target = '.docs\documents\tss-srs-v2-ai-context.md'
rg -n "Nguồn:" $target
rg -n "Merged Cells|Sheet Metadata|Excel dimension|Source row|Rendered non-empty cells" $target
if ($LASTEXITCODE -eq 0) { throw 'Phát hiện metadata chuyển đổi Excel trong tài liệu đích.' }
git diff --check -- $target
```

Kỳ vọng: có nhiều tham chiếu `Nguồn:`, không có metadata chuyển đổi Excel và không có lỗi whitespace.

- [ ] **Bước 6: Kiểm tra file chỉ dùng tiếng Việt cho phần diễn giải**

Đọc các heading và đoạn mở đầu, xác nhận không còn đoạn diễn giải tiếng Anh ngoài thuật ngữ kỹ thuật, tên sản phẩm, identifier, code hoặc trích dẫn nguồn.

- [ ] **Bước 7: Đọc thử theo hai đường**

1. Đọc từ Ngữ cảnh nhanh đến vòng đời để xác nhận AI có thể hiểu hệ thống mà chưa cần phần module.
2. Tra trực tiếp `TKT-FR-08`, `SLA-FR-06`, `ADM-BR-07`, `INT-FL-05`, một entity và một Screen Contract để xác nhận anchor, nguồn và liên kết liên quan đầy đủ.

- [ ] **Bước 8: Kiểm tra chỉ file đích được stage**

Chạy:

```powershell
git status --short
git diff --cached --name-only
```

Kỳ vọng trước khi stage: ba file người dùng sửa vẫn ở trạng thái unstaged. Sau khi stage file đích, `git diff --cached --name-only` chỉ in `.docs/documents/tss-srs-v2-ai-context.md`.

- [ ] **Bước 9: Commit tài liệu hoàn chỉnh**

```powershell
git add -- '.docs/documents/tss-srs-v2-ai-context.md'
git commit -m "docs: finalize AI-ready TSS SRS context"
```
