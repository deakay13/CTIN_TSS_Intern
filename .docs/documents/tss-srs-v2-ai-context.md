# CTIN Ticket Support System (TSS/TMS) — SRS v2.0 hợp nhất cho AI

**Phiên bản tài liệu:** 2.0

**Ngày tổng hợp:** 2026-07-28

**Mục đích:** Nguồn ngữ cảnh chuẩn cho AI hỗ trợ phát triển và review code theo yêu cầu mục tiêu của TSS/TMS.

<a id="ai-reading-guide"></a>

## 0. Hướng dẫn đọc dành cho AI

Tài liệu này là bản hợp nhất đã biên tập từ tám SRS v2.0. Nội dung nghiệp vụ gốc nằm trong các workbook Excel; các file Markdown cùng tên là bản trích xuất trung gian tối ưu cho việc đọc và truy vết bằng AI. Khi phân tích hoặc sinh code:

1. Xem phần Ngữ cảnh nhanh, Kiến trúc, Actor/RBAC và Vòng đời là nền chung.
2. Tra cứu hành vi chi tiết theo mã `FR`, ràng buộc theo mã `BR` và kịch bản theo mã `FL`.
3. Không suy ra rằng source code hiện tại đã triển khai đầy đủ tài liệu này.
4. `MUST` là yêu cầu bắt buộc; `SHOULD` là khuyến nghị mạnh; `MAY` là tùy chọn được phép.
5. Nội dung gắn nhãn `Suy ra` là điều kiện nghiệm thu được tổng hợp từ requirement/rule/flow, không phải yêu cầu mới.
6. SRS cấp hệ thống chi phối phạm vi, kiến trúc, interface và NFR; SRS cấp feature chi phối hành vi chi tiết trong module.
7. Khi workbook Excel và bản Markdown trích xuất mâu thuẫn, workbook Excel được ưu tiên; không tự chọn âm thầm nếu các SRS nghiệp vụ mâu thuẫn với nhau, hãy kiểm tra mục Xung đột nguồn.

### 0.1. Nguồn chuẩn

Nguồn nội dung chuẩn (canonical source):
`C:\Users\ASUS\Documents\company-project\check-xlsx\data\raw\TSS`

Bản trích xuất trung gian dành cho AI:
`C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS`

| Mức | Mã | Workbook Excel chuẩn | Bản Markdown dùng để truy vết | Phạm vi |
| --- | --- | --- | --- | --- |
| System | TSS | `0.20260728-SL_SRS-TSS-v2.0.xlsx` | `0.20260728-SL_SRS-TSS-v2.0.md` | Phạm vi, kiến trúc, actor, interface, NFR |
| Feature | ADM | `1.20260728-FL_SRS-ADM-v2.0.xlsx` | `1.20260728-FL_SRS-ADM-v2.0.md` | Quản trị, nhóm hỗ trợ, routing, RBAC |
| Feature | MDM | `2.20260728-FL_SRS-MDM-v2.0.xlsx` | `2.20260728-FL_SRS-MDM-v2.0.md` | Customer, Project, Device, Serial Number |
| Feature | SLA | `3.20260728-FL_SRS-SLA-v2.0.xlsx` | `3.20260728-FL_SRS-SLA-v2.0.md` | SLA Definition, calendar, deadline, event |
| Feature | TKT | `4.20260728-FL_SRS-TKT-v2.0.xlsx` | `4.20260728-FL_SRS-TKT-v2.0.md` | Vòng đời Ticket và Worklog |
| Feature | INT | `5.20260728-FL_SRS-INT-v2.0.xlsx` | `5.20260728-FL_SRS-INT-v2.0.md` | Email/Chat/Hotline Intake |
| Feature | FRM | `6.20260728-FL_SRS-FRM-v2.0.xlsx` | `6.20260728-FL_SRS-FRM-v2.0.md` | Dynamic Form và notification template |
| Feature | REP | `7.20260728-FL_SRS-REP-v2.0.xlsx` | `7.20260728-FL_SRS-REP-v2.0.md` | Dashboard, KPI, báo cáo và export |

Các nhãn `Nguồn` trong tài liệu này dùng tên file Markdown để định vị đoạn văn bản nhanh; mỗi file ánh xạ 1:1 tới workbook Excel cùng tên cơ sở trong bảng trên. Metadata chuyển đổi Excel, merged-cell mapping, tọa độ ô và dòng trống không phải nội dung nghiệp vụ chuẩn. Bỏ qua mọi file khóa tạm có tiền tố `~$`.

Đối chiếu ngày 2026-07-28 đã đọc trực tiếp cả tám workbook: SRS hệ thống có 8 worksheet; mỗi SRS feature có 9 worksheet. Bảy module feature đều có đủ 10 mã `FR`, 9 mã `BR` và 5 mã `FL`; toàn bộ 70 `FR`, 63 `BR` và 35 `FL` khớp với inventory và ma trận truy vết của tài liệu hợp nhất.

### 0.2. Inventory yêu cầu

| Module | Functional Requirements | Business Rules | Business Flows |
| --- | ---: | ---: | ---: |
| ADM | 10 | 9 | 5 |
| MDM | 10 | 9 | 5 |
| SLA | 10 | 9 | 5 |
| FRM | 10 | 9 | 5 |
| TKT | 10 | 9 | 5 |
| INT | 10 | 9 | 5 |
| REP | 10 | 9 | 5 |
| **Tổng** | **70 FR** | **63 BR** | **35 Flow** |

### 0.3. Mục lục

- [1. Ngữ cảnh nhanh](#quick-context)
- [2. Tổng quan nghiệp vụ](#business-overview)
- [3. Kiến trúc và ranh giới hệ thống](#system-architecture)
- [4. Actor, RBAC và Data Scope](#actors-rbac)
- [5. Vòng đời nghiệp vụ xuyên suốt](#end-to-end-lifecycle)
- [6. ADM — Quản trị và RBAC](#module-adm)
- [7. MDM — Customer, Project và Device](#module-mdm)
- [8. SLA — Quản lý cam kết dịch vụ](#module-sla)
- [9. FRM — Dynamic Form và Template](#module-frm)
- [10. TKT — Vòng đời Ticket](#module-tkt)
- [11. INT — Email, Chat và Hotline Intake](#module-int)
- [12. REP — Dashboard và Báo cáo](#module-rep)
- [13. Mô hình dữ liệu hợp nhất](#unified-data-model)
- [14. Yêu cầu phi chức năng](#non-functional-requirements)
- [15. Truy vết và bản đồ nguồn](#traceability)

<a id="quick-context"></a>

## 1. Ngữ cảnh nhanh

TSS/TMS là hệ thống quản lý yêu cầu hỗ trợ kỹ thuật của khách hàng theo dự án hoặc hợp đồng dịch vụ. Ứng dụng phục vụ Trung tâm Triển khai (TTTK), được triển khai bằng SPFx trên SharePoint Online và có thể sử dụng trong Microsoft Teams.

Hệ thống gom yêu cầu từ Email, Chat, Hotline và thao tác thủ công vào một quy trình thống nhất. Một yêu cầu chỉ trở thành Ticket chính thức sau khi dữ liệu Customer, Project, Device/Serial Number, Severity và SLA được xác nhận theo quyền. Ticket sau đó được triage, routing, phân công, xử lý, ghi Worklog, theo dõi SLA, resolve, phê duyệt và close.

Các nguyên tắc không được phá vỡ khi triển khai:

- HRM là nguồn chuẩn của dữ liệu nhân sự; TSS chỉ đọc và lưu snapshot/phân bổ nội bộ.
- Mọi action và query phải được kiểm soát bằng RBAC kết hợp Data Scope.
- Ticket phải giữ snapshot Customer/Project/SLA/Device tại thời điểm tạo.
- Không dùng item-level SharePoint permission đại trà cho Ticket trong MVP.
- SPFx không thực hiện background job; Email Intake, scheduled SLA và notification nền dùng Power Automate, Graph hoặc Azure Function.
- Dữ liệu đã được Ticket tham chiếu không bị xóa vật lý; dùng inactive, expired, archived hoặc soft delete.
- Mọi thay đổi quan trọng phải có audit với actor, thời điểm, action, entity và before/after phù hợp.
- Query dữ liệu lớn phải dùng indexed columns, select tối thiểu và pagination; không full scan.

**Nguồn:** `0.20260728-SL_SRS-TSS-v2.0.md`

<a id="business-overview"></a>

## 2. Tổng quan nghiệp vụ

### 2.1. Bài toán

- Yêu cầu hỗ trợ đến từ nhiều kênh và đang được theo dõi phân tán.
- Người tiếp nhận khó xác định đúng Customer, Project, Device/Serial Number và SLA.
- Phân công, tiến độ, cảnh báo SLA và lịch sử xử lý chưa được quản lý tập trung.
- Báo cáo Ticket, SLA và workload tốn công tổng hợp, thiếu audit nhất quán.

### 2.2. Mục tiêu

- Chuẩn hóa vòng đời Ticket từ tiếp nhận đến đóng case.
- Đồng bộ/tra cứu nhân sự TTTK từ HRM, phân bổ vào Support Team và kiểm soát bằng RBAC.
- Quản lý tập trung Customer, Project, Device, Serial Number và SLA.
- Đưa Email/Chat/Hotline vào Intake Queue; chỉ tạo Ticket sau bước xác nhận.
- Cung cấp dashboard, báo cáo và audit cho hoạt động hỗ trợ kỹ thuật ba miền.

### 2.3. Giá trị nghiệp vụ

- Giảm bỏ sót yêu cầu và rút ngắn thời gian xác định Project/SLA/người xử lý.
- Tăng kiểm soát cam kết SLA, escalation và chất lượng đóng Ticket.
- Giảm phụ thuộc vào cá nhân nhờ Team Queue, Worklog và dữ liệu dùng chung.
- Tạo nền dữ liệu cho báo cáo tự động, Power BI và ứng dụng AI trong giai đoạn sau.

### 2.4. Tiêu chí thành công

- 100% yêu cầu hỗ trợ hợp lệ được quản lý bằng Ticket có mã duy nhất.
- 100% Ticket có người hoặc nhóm phụ trách, trạng thái và lịch sử thao tác rõ ràng.
- 100% Ticket thuộc Project có SLA được lưu deadline snapshot và SLA status.
- 100% Ticket Closed có Resolution Summary và Dynamic Closure Form bắt buộc.
- Dashboard vận hành tải theo bộ lọc mặc định trong tối đa 5 giây khi dữ liệu đã được index và phân trang.

### 2.5. Phạm vi

Trong phạm vi:

- SPFx React/TypeScript trên SharePoint Site riêng và Teams App.
- SharePoint Lists/Document Libraries làm kho dữ liệu nghiệp vụ.
- Quản trị nhân sự TTTK, Support Team, routing scope và RBAC.
- Customer, Project, SLA, Device/Serial Number và lịch sử thay thế cơ bản.
- Ticket thủ công; Email/Chat/Hotline Intake có bước xác nhận.
- Vòng đời Ticket, Worklog, SLA pause/resume, warning và escalation.
- Dynamic Form, Email Template theo version.
- Dashboard, báo cáo, export, audit và integration log theo quyền.

Ngoài phạm vi:

- Quản lý kho, nhập/xuất vật tư, tài chính, hợp đồng hoặc toàn bộ nghiệp vụ triển khai dự án.
- Cập nhật ngược HRM.
- Tự động đọc toàn bộ private Teams chat.
- Chạy job nền bên trong SPFx.
- Thay thế hệ thống Ticket/RMA của hãng; TSS chỉ lưu case reference và lịch sử liên quan.
- Item-level SharePoint permission cho từng Ticket trong MVP.

### 2.6. Thuật ngữ cốt lõi

| Thuật ngữ | Ý nghĩa chuẩn trong TSS/TMS |
| --- | --- |
| Ticket | Bản ghi chính thức của một yêu cầu hỗ trợ, có mã duy nhất, trạng thái, assignment, SLA và lịch sử. |
| Intake | Yêu cầu thô từ Email, Chat hoặc Hotline, phải được review trước khi chuyển thành Ticket. |
| Triage | Bước xác nhận master data, phân loại Ticket, Severity, service eligibility và routing. |
| SLA | Cam kết thời gian phản hồi, onsite, workaround và resolution theo policy/calendar. |
| Worklog | Bản ghi hoạt động xử lý gồm thời điểm, loại, nội dung, thời lượng, attachment/link và actor. |
| Resolve | Xác nhận đã có kết quả xử lý; có thể chuyển sang bước phê duyệt trước khi Close. |
| Close | Kết thúc vòng đời Ticket sau khi đủ Resolution Summary và Dynamic Form bắt buộc. |
| Escalation | Nâng mức xử lý L1/L2/L3/Lãnh đạo theo quyền, lý do và SLA/event. |
| Snapshot | Bản sao dữ liệu tham chiếu tại thời điểm nghiệp vụ để bảo toàn lịch sử khi master data thay đổi. |
| Data Scope | Phạm vi dữ liệu một permission được áp dụng: All, Region, Team, Project, Customer, Own, Assigned hoặc Participating. |
| Soft Delete | Ngừng hiệu lực/ẩn bản ghi thay vì xóa vật lý để giữ lịch sử và tham chiếu. |
| Source of Truth | Hệ thống sở hữu dữ liệu chuẩn; HRM sở hữu dữ liệu nhân sự, TSS sở hữu dữ liệu Ticket/SLA/cấu hình nội bộ. |

**Nguồn:** `0.20260728-SL_SRS-TSS-v2.0.md`

<a id="system-architecture"></a>

## 3. Kiến trúc và ranh giới hệ thống

### 3.1. Thành phần

| Thành phần | Trách nhiệm | Không chịu trách nhiệm |
| --- | --- | --- |
| SPFx React/TypeScript | UI, điều hướng, validation tương tác, gọi service layer, hiển thị theo quyền | Scheduled/background processing |
| TSS SharePoint Site | WebPart, Lists, Document Libraries, cấu hình, dữ liệu nghiệp vụ và audit | Dữ liệu nhân sự gốc của HRM |
| HRM SharePoint Site | Employee/profile/department/status của nhân sự TTTK | Assignment và RBAC nội bộ TSS |
| Microsoft Teams | Container cho Teams App/Tab và form Chat/Hotline Intake được người dùng submit | Tự đọc private chat trong MVP |
| Exchange/Graph | Shared Mailbox, message metadata, attachment và kênh gửi email | Quyết định nghiệp vụ Confirm/Reject |
| Power Automate/Azure Function | Đọc mailbox, scheduled SLA, notification, export/report nền khi cần | UI tương tác của người dùng |

### 3.2. Quyền sở hữu và giao tiếp dữ liệu

| Hệ thống | Dữ liệu | Hướng | Cách truy cập |
| --- | --- | --- | --- |
| HRM | Employee, email/UPN, department, position, employment status | HRM → TSS | SharePoint Lists, read-only, indexed query |
| TSS | Ticket, SLA, master data, form, report, audit | CRUD nội bộ | PnPjs/SPHttpClient qua service layer |
| Exchange | Email Intake, attachment, email gửi ra | Hai chiều có kiểm soát | Graph/Power Automate |
| Teams | App context, Teams Tab, Chat/Hotline Intake | Người dùng ↔ TSS | SPFx/Teams context |
| Power Automate | Scheduled warning/escalation, notification, background job | Service ↔ TSS | Service account, batch query |

### 3.3. Đường ghi dữ liệu chuẩn

Mọi thao tác ghi MUST đi theo chuỗi:

1. UI thu thập input và giữ dữ liệu khi lỗi tạm thời.
2. Service layer xác thực Microsoft 365 identity, Permission Action và Data Scope.
3. Business service kiểm tra business rules, trạng thái và tham chiếu active.
4. Repository/service dữ liệu ghi SharePoint List hoặc Document Library.
5. Ghi AuditLogs/TicketEvents/IntegrationLogs tương ứng.
6. Notification được gửi sau khi dữ liệu nghiệp vụ đã lưu thành công; lỗi notification không rollback Ticket.

Khi một nghiệp vụ ghi nhiều list, triển khai phải có idempotency hoặc compensation để tránh trạng thái một phần.

### 3.4. Xử lý nền và tích hợp

- Email Intake, scheduled SLA warning/escalation và background report không chạy trong SPFx.
- Scheduled SLA job query theo `NextSlaActionAt` đã index và xử lý theo batch.
- Mỗi integration có timeout, correlation ID, retry count và lỗi rút gọn.
- Flow nền phải idempotent; một MessageId hoặc notification intent không được tạo kết quả trùng.
- HRM không khả dụng tạm thời không được làm mất snapshot hoặc tự động deactivate nhân sự nếu chưa có xác nhận.

**Nguồn:** `0.20260728-SL_SRS-TSS-v2.0.md`

<a id="actors-rbac"></a>

## 4. Actor, RBAC và Data Scope

### 4.1. Actor

| Actor | Loại | Trách nhiệm chính |
| --- | --- | --- |
| System Admin | Human | Quản trị Permission Action/Set, assignment, template và cấu hình hệ thống. |
| Điều phối HTKT | Human | Tra cứu/sync HRM, phân bổ nhân sự, tạo Support Team, routing scope và điều phối Ticket. |
| Team Lead | Human | Triage, assign/reassign, theo dõi SLA, phê duyệt kết quả và escalation. |
| Support Engineer | Human | Tạo/nhận Ticket, cập nhật Worklog, mốc xử lý, resolve và close theo quyền. |
| PM/Project Owner | Human | Quản lý Customer/Project/Device và xem báo cáo trong phạm vi được giao. |
| Intake Processor | Human | Review Email/Chat/Hotline Intake, Confirm, Reject hoặc đánh dấu Duplicate. |
| Leadership Viewer | Human | Xem dashboard và báo cáo tổng hợp theo Data Scope. |
| HRM | System | Cung cấp dữ liệu nhân sự TTTK và trạng thái làm việc. |
| M365 Automation | System | Power Automate/Graph thực hiện Intake, notification và scheduled SLA job. |

### 4.2. Mô hình quyền

RBAC cấp ứng dụng được tính theo:

`Permission Action → Permission Set → Assignment → Data Scope`

- Permission Action biểu diễn một thao tác cụ thể, ví dụ `ticket.assign`.
- Permission Set nhóm nhiều action thành cấu hình có version.
- Assignment gán Permission Set cho User, M365 Group hoặc Support Team.
- Data Scope giới hạn bản ghi mà permission được áp dụng.
- SharePoint Site permission là điều kiện truy cập cơ bản nhưng không thay thế RBAC.
- Không có Permission Action phù hợp thì action MUST bị từ chối.
- Query phải lọc theo Data Scope trước khi trả dữ liệu cho UI.
- Không dùng item-level permission đại trà để mô phỏng Data Scope.

### 4.3. Data Scope

| Scope | Ý nghĩa |
| --- | --- |
| All | Toàn bộ dữ liệu TSS được permission cho phép. |
| Region | Dữ liệu thuộc một hoặc nhiều miền/khu vực. |
| Support Team | Dữ liệu thuộc Support Team được gán. |
| Project | Dữ liệu của Project cụ thể. |
| Customer | Dữ liệu của Customer cụ thể. |
| Own | Bản ghi do người dùng tạo hoặc sở hữu theo định nghĩa action. |
| Assigned | Ticket mà người dùng là Primary Assignee. |
| Participating | Ticket mà người dùng là assignee, collaborator hoặc có Worklog tham gia. |

### 4.4. Ma trận hành động cốt lõi

| Actor | Action tiêu biểu | Object | Scope |
| --- | --- | --- | --- |
| System Admin | Configure/Publish | System, RBAC, Template | All |
| Điều phối HTKT | Sync/View | HRM Employees | TTTK |
| Điều phối HTKT | Configure/Assign | Support Team, Routing, Ticket | Region/Team/Project |
| Team Lead | View/Assign/Reassign | Team Queue, Ticket | Team/Region/Project |
| Support Engineer | Create/Update/Resolve/Escalate | Ticket, Worklog | Authorized/Assigned/Participating |
| Intake Processor | Confirm/Reject/Duplicate | Intake | Authorized Queue |
| PM/Project Owner | CRUD | Customer, Project, Device | Assigned Project |
| Leadership Viewer | View | Dashboard/Report | Data Scope |
| System | Calculate/Notify | SLA, Ticket, Intake | Entity đang xử lý |
| Người dùng được cấp quyền | View/Search | Ticket | Data Scope |

**Nguồn:** `0.20260728-SL_SRS-TSS-v2.0.md`

<a id="end-to-end-lifecycle"></a>

## 5. Vòng đời nghiệp vụ xuyên suốt

### 5.1. Luồng chính

| Giai đoạn | Actor/Service | Xử lý chính | Dữ liệu và side effect bắt buộc |
| --- | --- | --- | --- |
| 1. Tiếp nhận | System, Intake Processor, Support Engineer | Tạo Intake từ Email/Chat/Hotline hoặc tạo Ticket thủ công | Intake giữ source metadata/attachment; chưa gửi acknowledgement trước khi convert |
| 2. Xác nhận | Intake Processor | Review, gợi ý và xác nhận Customer/Project/Serial; Reject hoặc Duplicate khi cần | Confirm dùng flow tạo Ticket chuẩn; lưu liên kết Intake ↔ Ticket |
| 3. Tạo Ticket | System | Sinh TicketCode, validate reference, lưu snapshot | Snapshot Customer/Project/SLA/Device; khởi tạo TicketEvents và SLA deadline |
| 4. Triage | Điều phối HTKT, Team Lead | Xác nhận service, type, technology, Severity, Priority và routing | Đề xuất Support Team theo ADM scope/priority; ghi audit |
| 5. Phân công | Điều phối HTKT, Team Lead | Assign/reassign Team, Primary Assignee, Collaborator | Ghi lịch sử assignment; notification sau khi lưu thành công |
| 6. Xử lý | Support Engineer, Team Lead | Cập nhật status, Worklog, attachment/link và mốc thực tế | First Response/Onsite/Workaround/Resolved cập nhật SLA Event |
| 7. Chờ/Pause | Support Engineer, Team Lead | Waiting Customer hoặc Approved Hold theo quyền | Pause interval có start/end/reason; deadline được cộng bù khi resume |
| 8. Escalation | Support Engineer, Team Lead, System | Nâng L1/L2/L3/Lãnh đạo do nghiệp vụ hoặc SLA | Lý do, level, actor, notification intent và audit không được trùng |
| 9. Resolve | Support Engineer | Nhập Resolution Summary và hoàn thành Dynamic Form | Lưu Form Response theo TemplateCode/Version; có thể chuyển Pending Approval |
| 10. Phê duyệt | Team Lead | Approve hoặc Reject kết quả | Reject quay lại trạng thái xử lý hợp lệ và ghi lý do |
| 11. Close | Support Engineer hoặc Team Lead theo quyền | Chốt Ticket khi đủ bằng chứng | ClosedAt/ClosedBy, SLA outcome, Resolution Summary, closure form và audit |
| 12. Reopen/Cancel | Team Lead hoặc actor được cấp quyền | Reopen hoặc Cancel theo transition rule | Bắt buộc lý do, permission, event, SLA handling và notification |

### 5.2. Quy tắc xuyên suốt

- TicketCode là duy nhất.
- Ticket không được tạo từ Intake nếu thiếu dữ liệu bắt buộc sau bước Confirm.
- Assignment và transition chỉ hợp lệ khi actor có Permission Action và Data Scope.
- Status không được cập nhật bằng thao tác CRUD tự do; phải đi qua workflow service.
- Worklog và TicketEvents là lịch sử hoạt động, không bị sửa để che giấu sự kiện đã xảy ra.
- SLA Definition thay đổi không tự đổi deadline snapshot của Ticket hiện hữu.
- Close bị chặn nếu thiếu Resolution Summary hoặc Dynamic Form required.
- Notification thất bại được retry/log nhưng không rollback dữ liệu Ticket đã ghi.
- Dashboard và báo cáo chỉ đọc dữ liệu sau khi áp Data Scope.

**Nguồn:** `0.20260728-SL_SRS-TSS-v2.0.md`; chi tiết được làm rõ trong các module ADM, MDM, SLA, FRM, TKT, INT và REP.

<a id="module-adm"></a>

## 6. ADM — Quản trị và RBAC

### 6.1. Mục tiêu và phụ thuộc

ADM đồng bộ/tra cứu nhân sự TTTK từ HRM, quản lý phân bổ TSS, Support Team, routing scope và quyền cấp ứng dụng. ADM cung cấp authorization và routing cho TKT/INT, đồng thời giới hạn dữ liệu MDM/SLA/FRM/REP.

- Actor chính: System Admin, Điều phối HTKT, Team Lead.
- Hệ thống liên quan: HRM SharePoint Site, TSS SharePoint Site, Microsoft Entra ID/M365 Groups.
- Ngoài phạm vi: cập nhật HRM, thay thế SharePoint site permission, item-level permission cho từng Ticket.

**Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

### 6.2. Functional Requirements

#### ADM-FR-01 — Tra cứu nhân sự TTTK từ HRM

- **Yêu cầu:** Đọc danh sách nhân sự TTTK theo mã nhân sự/email, đơn vị, chức danh và trạng thái làm việc.
- **Actor:** Điều phối HTKT.
- **Validation:** HRM chỉ đọc; query phải dùng cột index và không làm thay đổi nguồn.
- **Liên quan:** ADM-BR-01, ADM-BR-02, ADM-FL-01; `TSS_Employees`.
- **Nghiệm thu — Suy ra:** Kết quả hiển thị đúng filter, lỗi HRM cho phép retry và không thay đổi dữ liệu TSS.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-02 — Phân bổ nhân sự vào TSS

- **Yêu cầu:** Đồng bộ nhân sự được chọn vào TSS và cho phép activate/deactivate phân bổ hỗ trợ mà không cập nhật ngược HRM.
- **Actor:** Điều phối HTKT.
- **Validation:** EmployeeKey/UPN phải duy nhất; không tự deactivate khi lỗi sync.
- **Liên quan:** ADM-BR-01, ADM-BR-02, ADM-BR-05, ADM-FL-01; `TSS_Employees`.
- **Nghiệm thu — Suy ra:** Upsert snapshot thành công theo từng nhân sự, trả kết quả success/error và ghi audit.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-03 — Quản lý Support Team

- **Yêu cầu:** Tạo, cập nhật và ngừng hoạt động Support Team với mã, tên, khu vực và mô tả phạm vi.
- **Actor:** Điều phối HTKT.
- **Validation:** TeamCode duy nhất; team đã phát sinh Ticket chỉ được deactivate.
- **Liên quan:** ADM-BR-03, ADM-BR-05, ADM-FL-02; `TSS_SupportTeams`.
- **Nghiệm thu — Suy ra:** Team active xuất hiện trong routing; team inactive không nhận scope mới nhưng không làm đổi Ticket đang mở.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-04 — Quản lý thành viên Support Team

- **Yêu cầu:** Mỗi Support Team có đúng một Primary Leader, các Member và Backup; chỉ dùng nhân sự active.
- **Actor:** Điều phối HTKT.
- **Validation:** Không trùng thành viên; Leader phải active và được phân bổ TSS.
- **Liên quan:** ADM-BR-03, ADM-BR-04, ADM-FL-02; `TSS_TeamMembers`.
- **Nghiệm thu — Suy ra:** Hệ thống chặn lưu khi thiếu/nhiều Leader hoặc có thành viên không hợp lệ.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-05 — Cấu hình routing scope

- **Yêu cầu:** Cấu hình phạm vi nhận Ticket theo Technology, Project, Customer, Region, SLA, Severity hoặc Default.
- **Actor:** Điều phối HTKT.
- **Validation:** Scope value phải active, thời gian hiệu lực hợp lệ và không trùng cùng team/thời gian.
- **Liên quan:** ADM-BR-06, ADM-FL-03; `TSS_TeamScopes`.
- **Nghiệm thu — Suy ra:** Preview routing được làm mới sau khi lưu và hiển thị rõ scope xung đột.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-06 — Đề xuất Support Team

- **Yêu cầu:** Đánh giá routing scope theo priority và đề xuất Support Team phù hợp khi triage Ticket.
- **Actor:** System, Team Lead.
- **Validation:** Thứ tự mặc định Project > Customer > Technology > Region > SLA/Severity > Default, trừ khi có Priority cấu hình.
- **Liên quan:** ADM-BR-06, ADM-FL-03; TKT-FR-03.
- **Nghiệm thu — Suy ra:** Cùng input và cùng cấu hình active phải cho kết quả routing xác định được và giải thích được.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-07 — Quản lý Permission Action và Permission Set

- **Yêu cầu:** Quản lý Permission Action, Permission Set và assignment cho User, M365 Group hoặc Support Team.
- **Actor:** System Admin.
- **Validation:** PermissionSetCode duy nhất; principal tồn tại, có site access và Data Scope hợp lệ; không được làm mất admin cuối cùng.
- **Liên quan:** ADM-BR-07, ADM-BR-08, ADM-FL-04; `TSS_PermissionActions`, `TSS_PermissionSets`, `TSS_PermissionAssignments`.
- **Nghiệm thu — Suy ra:** Publish tăng version, cập nhật quyền hiệu lực cho lần tải tiếp theo và ghi audit.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-08 — Đánh giá Data Scope

- **Yêu cầu:** Áp dụng các scope All, Region, Team, Project, Customer, Own, Assigned và Participating.
- **Actor:** System.
- **Validation:** Action bị deny khi không có assignment phù hợp hoặc entity nằm ngoài scope.
- **Liên quan:** ADM-BR-07, ADM-BR-08; mọi query/action nghiệp vụ.
- **Nghiệm thu — Suy ra:** Service layer và query layer cho cùng kết quả quyền trên cùng principal/entity.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-09 — Preview quyền hiệu lực

- **Yêu cầu:** Xem trước Allowed/Denied của người dùng và giải thích quyền đến từ assignment nào.
- **Actor:** System Admin, Điều phối HTKT.
- **Validation:** Người xem cần `adm.permission.view`; assignment có scope lỗi phải được cảnh báo và bỏ qua.
- **Liên quan:** ADM-BR-07, ADM-BR-08, ADM-FL-05.
- **Nghiệm thu — Suy ra:** Preview không thay đổi dữ liệu và hiển thị nguồn quyền trực tiếp/group/team.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-FR-10 — Audit quản trị

- **Yêu cầu:** Ghi audit cho sync nhân sự, thay đổi team, routing scope và RBAC.
- **Actor:** System.
- **Validation:** Audit lưu actor, time, action, entity và before/after ở mức cần thiết.
- **Liên quan:** ADM-BR-09; `TSS_AuditLogs`.
- **Nghiệm thu — Suy ra:** Mỗi thay đổi cấu hình quan trọng truy được người thực hiện và giá trị trước/sau.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

### 6.3. Business Rules

| ID | Tên | Quy tắc |
| --- | --- | --- |
| ADM-BR-01 | HRM Source of Truth | Họ tên, email, đơn vị, chức danh và trạng thái làm việc lấy từ HRM; TSS chỉ lưu snapshot và trạng thái phân bổ. |
| ADM-BR-02 | Unique Employee | Mỗi nhân sự chỉ có một bản ghi active theo HRM Employee ID hoặc UPN. |
| ADM-BR-03 | Single Primary Leader | Mỗi Support Team active phải có đúng một Primary Leader. |
| ADM-BR-04 | Active Member Only | Chỉ nhân sự HRM active và được phân bổ TSS mới được thêm vào team active. |
| ADM-BR-05 | No Physical Delete | Employee, team và assignment đã phát sinh Ticket chỉ được deactivate/soft delete. |
| ADM-BR-06 | Routing Precedence | Mặc định Project > Customer > Technology > Region > SLA/Severity > Default; có thể cấu hình Priority. |
| ADM-BR-07 | Permission Deny by Default | Không có Permission Action phù hợp thì action bị từ chối. |
| ADM-BR-08 | Site Access Prerequisite | RBAC cấp ứng dụng chỉ có hiệu lực sau khi principal có quyền truy cập TSS Site. |
| ADM-BR-09 | Administration Audit | Thay đổi team, scope và permission phải ghi before/after ở mức cần thiết. |

**Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

### 6.4. Business Flows

| ID | Actor | Trigger và luồng chính | Ngoại lệ/Kết quả |
| --- | --- | --- | --- |
| ADM-FL-01 | Điều phối HTKT | Chọn đơn vị/trạng thái → xem diff HRM → chọn nhân sự → confirm upsert snapshot | HRM lỗi: retry, không đổi dữ liệu; trùng ID/UPN: bỏ dòng lỗi; HRM không bị thay đổi |
| ADM-FL-02 | Điều phối HTKT | Nhập team → chọn Leader/Member/Backup → confirm → tạo team/membership | TeamCode trùng hoặc Leader lỗi: chặn lưu; kết quả là team active hợp lệ |
| ADM-FL-03 | Điều phối HTKT | Chọn ScopeType → ScopeValue/Priority/effective dates → lưu → refresh preview | Scope value inactive hoặc trùng: chặn lưu/hiển thị bản ghi; scope hợp lệ dùng khi triage |
| ADM-FL-04 | System Admin | Tạo Permission Set → chọn action → chọn principal/scope → publish | Principal/site access lỗi hoặc mất admin cuối: chặn publish; publish tăng version |
| ADM-FL-05 | System Admin, Điều phối HTKT | Nhập UPN → chọn entity mẫu → evaluate action/scope → hiển thị Allowed/Denied và nguồn | User không tồn tại hoặc scope lỗi: cảnh báo; không thay đổi dữ liệu |

**Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

### 6.5. Data Contract

| List.Field | Type | Required | Unique | Indexed | Ý nghĩa |
| --- | --- | --- | --- | --- | --- |
| `TSS_Employees.EmployeeKey` | Text | Yes | Yes | Yes | HRM Employee ID hoặc UPN chuẩn hóa |
| `TSS_Employees.FullName` | Text | Yes | No | Yes | Họ tên snapshot từ HRM |
| `TSS_Employees.Email` | Text | Yes | Yes | Yes | UPN/email nhận diện principal |
| `TSS_Employees.DepartmentCode` | Text | Yes | No | Yes | Mã đơn vị từ HRM |
| `TSS_Employees.Region` | Choice | No | No | Yes | Bắc/Trung/Nam/Toàn quốc |
| `TSS_Employees.IsTssActive` | Yes/No | Yes | No | Yes | Trạng thái phân bổ TSS |
| `TSS_SupportTeams.TeamCode` | Text | Yes | Yes | Yes | Mã Support Team |
| `TSS_SupportTeams.TeamName` | Text | Yes | No | Yes | Tên hiển thị |
| `TSS_SupportTeams.Region` | Choice | No | No | Yes | Khu vực chính |
| `TSS_SupportTeams.IsActive` | Yes/No | Yes | No | Yes | Trạng thái team |
| `TSS_TeamMembers.TeamId` | Lookup | Yes | No | Yes | Tham chiếu team |
| `TSS_TeamMembers.EmployeeId` | Lookup/User | Yes | No | Yes | Thành viên TSS |
| `TSS_TeamMembers.MemberRole` | Choice | Yes | No | Yes | Leader/Member/Backup |
| `TSS_TeamScopes.ScopeType` | Choice | Yes | No | Yes | Project/Customer/Technology/Region/SLA/Severity/Default |
| `TSS_TeamScopes.ScopeValueKey` | Text | No | No | Yes | Khóa master data |
| `TSS_TeamScopes.Priority` | Number | Yes | No | Yes | Số nhỏ ưu tiên cao |
| `TSS_PermissionActions.ActionCode` | Text | Yes | Yes | Yes | Mã action, ví dụ `ticket.assign` |
| `TSS_PermissionSets.PermissionSetCode` | Text | Yes | Yes | Yes | Mã nhóm quyền |
| `TSS_PermissionAssignments.PrincipalKey` | Text | Yes | No | Yes | User/M365 Group/Support Team |
| `TSS_PermissionAssignments.DataScopeJson` | Multiple lines | Yes | No | No | Cấu hình phạm vi dữ liệu |

**Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

### 6.6. Screen Contracts

#### ADM-SC-01 — Danh sách nhân sự và Support Team

- **Route:** `TSS > Admin > Nhân sự / Nhóm hỗ trợ`.
- **Actor:** Điều phối HTKT; quyền xem tương ứng.
- **UI:** Search, danh sách TeamCode/TeamName, Leader, số thành viên và action mở; tab Nhân sự TSS, Nhóm hỗ trợ, Phạm vi điều phối, Permission Sets, Preview quyền.
- **Responsive:** Desktop dùng sidebar/bảng; mobile dùng danh sách thu gọn và điều hướng từng tab.
- **Trạng thái lỗi:** Lỗi tải một khu vực cho phép retry, không làm hỏng toàn trang.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-SC-02 — Tạo/chỉnh sửa Support Team

- **Actor:** Điều phối HTKT.
- **Input:** TeamCode, TeamName, Region, description, Primary Leader, Member, Backup và scope preview.
- **Action:** Lưu hoặc Hủy; Lưu kiểm tra unique code, active member và đúng một Leader.
- **Kết quả:** Team/membership được ghi cùng audit; lỗi giữ dữ liệu form.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

#### ADM-SC-03 — Ngừng Support Team

- **Actor:** Điều phối HTKT có permission.
- **UI:** Confirm dialog trên desktop/mobile, nêu rõ Ticket đang mở không đổi và scope mới ngừng áp dụng.
- **Action:** Hủy hoặc Ngừng nhóm; không xóa vật lý.
- **Nguồn:** `1.20260728-FL_SRS-ADM-v2.0.md`

<a id="module-mdm"></a>

## 7. MDM — Customer, Project và Device

### 7.1. Mục tiêu và phụ thuộc

MDM quản lý dữ liệu nền Customer → Project → Device/Serial Number. Project tham chiếu SLA và Support Team; TKT/INT dùng MDM để xác định service eligibility, routing, snapshot và báo cáo.

- Actor chính: PM/Project Owner, Điều phối HTKT, Support Engineer, Intake Processor.
- Ngoài phạm vi: kho vật tư, tài chính/hợp đồng đầy đủ và hệ thống RMA của hãng.

**Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

### 7.2. Functional Requirements

#### MDM-FR-01 — Tra cứu Customer

- **Yêu cầu:** Xem, tìm kiếm và lọc Customer theo tên, mã, Region, Service Group và status.
- **Actor:** PM, Điều phối HTKT, Team Lead.
- **Validation:** Query theo Data Scope và indexed fields.
- **Liên quan:** MDM-BR-01; `TSS_Customers`.
- **Nghiệm thu — Suy ra:** Filter trả đúng Customer được phép và hỗ trợ pagination.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-02 — Quản lý Customer

- **Yêu cầu:** Tạo/cập nhật Customer với thông tin cơ bản và phân loại Warranty/Post-project hoặc Support Package.
- **Actor:** PM, Điều phối HTKT.
- **Validation:** CustomerCode duy nhất, bắt buộc code/name và không tái sử dụng code inactive.
- **Liên quan:** MDM-BR-01, MDM-FL-01; `TSS_Customers`.
- **Nghiệm thu — Suy ra:** Customer active hợp lệ được chọn khi tạo Project; lỗi SharePoint giữ dữ liệu form.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-03 — Quản lý Project

- **Yêu cầu:** Tạo/cập nhật Project với code, name, Customer, Region, service period, SLA, Support Team và status.
- **Actor:** PM, Điều phối HTKT.
- **Validation:** ProjectCode duy nhất; service dates hợp lệ; reference active.
- **Liên quan:** MDM-BR-02, MDM-BR-03, MDM-BR-04, MDM-FL-02; `TSS_Projects`.
- **Nghiệm thu — Suy ra:** Draft chỉ chuyển Active khi đủ Customer/SLA hợp lệ; Project active được chọn khi tạo Ticket.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-04 — Chặn Project có reference không hợp lệ

- **Yêu cầu:** Không kích hoạt Project nếu Customer hoặc SLA tham chiếu không active/published.
- **Actor:** System.
- **Validation:** Kiểm tra reference tại thời điểm activate, không chỉ tại thời điểm mở form.
- **Liên quan:** MDM-BR-04, MDM-FL-02.
- **Nghiệm thu — Suy ra:** Hệ thống chỉ rõ reference lỗi; service hết hạn chỉ được override bởi actor có quyền.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-05 — Quản lý Device

- **Yêu cầu:** Quản lý Device theo Project với name, code, type, technology, vendor, part number, Serial Number, location và service period.
- **Actor:** PM, Support Engineer.
- **Validation:** Device thuộc đúng một Project; Serial Number được chuẩn hóa trước khi kiểm tra unique.
- **Liên quan:** MDM-BR-05, MDM-BR-06, MDM-FL-03; `TSS_Devices`.
- **Nghiệm thu — Suy ra:** Device hợp lệ xuất hiện khi tạo/triage Ticket trong đúng Project.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-06 — Tra cứu theo Serial Number

- **Yêu cầu:** Tìm Device theo Serial Number và hiển thị Customer, Project, SLA và service status.
- **Actor:** Support Engineer, Intake Processor.
- **Validation:** Tìm trên `SerialNumberNormalized` đã index; kết quả legacy trùng phải yêu cầu chọn thủ công.
- **Liên quan:** MDM-BR-05, MDM-BR-06, MDM-FL-04; TKT-FR-03, INT-FR-04.
- **Nghiệm thu — Suy ra:** Chọn kết quả gắn reference và snapshot đúng; không tìm thấy cho phép tiếp tục không Device khi Project cho phép.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-07 — Unique Serial và lịch sử thay thế

- **Yêu cầu:** Serial Number active không trùng trong tenant và lưu lịch sử Old SN/New SN.
- **Actor:** System, Support Engineer.
- **Validation:** New SN duy nhất; Old SN active; liên kết Ticket/RMA khi quy trình yêu cầu.
- **Liên quan:** MDM-BR-05, MDM-BR-07, MDM-FL-05; `TSS_DeviceReplacements`.
- **Nghiệm thu — Suy ra:** Old SN chuyển Replaced, New SN kế thừa Customer/Project và tra cứu được lịch sử.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-08 — Import master data

- **Yêu cầu:** Import Customer/Project/Device từ Excel mẫu với preview lỗi và kết quả từng dòng.
- **Actor:** PM, Điều phối HTKT.
- **Validation:** Giới hạn số dòng, validate unique/reference/date; lỗi một dòng không chặn dòng hợp lệ.
- **Liên quan:** MDM-BR-09; danh sách Customer/Project/Device.
- **Nghiệm thu — Suy ra:** Preview không ghi dữ liệu; confirm trả success/error cho từng dòng.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-09 — Không xóa vật lý master data

- **Yêu cầu:** Master data đã được Ticket tham chiếu chỉ chuyển inactive/expired.
- **Actor:** System.
- **Validation:** Repository/service chặn physical delete khi có reference.
- **Liên quan:** MDM-BR-08; Customer/Project/Device và Ticket snapshot.
- **Nghiệm thu — Suy ra:** Ticket lịch sử vẫn hiển thị snapshot sau khi master data inactive.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-FR-10 — Audit master data

- **Yêu cầu:** Ghi audit khi thay đổi Customer, Project, Device và lịch sử thay thế.
- **Actor:** System.
- **Validation:** Audit có actor/time/action/entity và before/after phù hợp.
- **Liên quan:** `TSS_AuditLogs`, `TSS_DeviceReplacements`.
- **Nghiệm thu — Suy ra:** Có thể truy vết người thay đổi Project/SN và giá trị trước/sau.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

### 7.3. Business Rules

| ID | Tên | Quy tắc |
| --- | --- | --- |
| MDM-BR-01 | Customer Code Unique | CustomerCode duy nhất và không tái sử dụng sau khi inactive. |
| MDM-BR-02 | Project Code Unique | ProjectCode duy nhất trong TSS. |
| MDM-BR-03 | Valid Service Period | ServiceEndDate phải lớn hơn hoặc bằng ServiceStartDate. |
| MDM-BR-04 | Active References | Project active phải tham chiếu Customer active và SLA published/active. |
| MDM-BR-05 | Serial Unique | Serial Number chuẩn hóa active không được trùng. |
| MDM-BR-06 | Project Ownership | Device thuộc đúng một Project; Ticket có thể không chọn Device nếu Project không có danh sách thiết bị. |
| MDM-BR-07 | Replacement Link | Old SN chuyển Replaced; New SN kế thừa Project/Customer và liên kết Ticket/RMA nếu có. |
| MDM-BR-08 | Soft Delete | Dữ liệu đã được Ticket tham chiếu chỉ được inactive/expired. |
| MDM-BR-09 | Import Atomic per Row | Import xử lý từng dòng; dòng lỗi không chặn toàn file và phải có báo cáo lỗi. |

**Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

### 7.4. Business Flows

| ID | Actor | Trigger và luồng chính | Ngoại lệ/Kết quả |
| --- | --- | --- | --- |
| MDM-FL-01 | PM/Project Owner | Thêm Customer → nhập code/name/region/service group → lưu | Thiếu/trùng code: chặn; SharePoint lỗi: giữ form/retry; Customer active dùng tạo Project |
| MDM-FL-02 | PM, Điều phối HTKT | Thêm Project → chọn Customer/SLA/team/dates → lưu Draft → activate | Reference inactive: chặn; service hết hạn: cần quyền override; Project active dùng tạo Ticket |
| MDM-FL-03 | PM, Support Engineer | Mở tab Device → nhập thông tin/SN/dates → lưu | SN trùng hoặc dates sai: chặn; Device dùng khi tạo/triage Ticket |
| MDM-FL-04 | Support Engineer, Intake Processor | Nhập/scan SN → chọn kết quả → xác nhận | Không tìm thấy: cho phép tiếp tục không Device; legacy trùng: chọn thủ công/cảnh báo admin |
| MDM-FL-05 | Support Engineer | Chọn Replace/RMA → nhập New SN/case/dates → confirm | New SN trùng, thiếu quyền hoặc thiếu Ticket bắt buộc: chặn; Old SN=Replaced |

**Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

### 7.5. Data Contract

| List.Field | Type | Required | Unique | Indexed | Ý nghĩa |
| --- | --- | --- | --- | --- | --- |
| `TSS_Customers.CustomerCode` | Text | Yes | Yes | Yes | Mã Customer |
| `TSS_Customers.CustomerName` | Text | Yes | No | Yes | Tên Customer |
| `TSS_Customers.Region` | Choice | Yes | No | Yes | Bắc/Trung/Nam/Toàn quốc |
| `TSS_Customers.ServiceGroup` | Choice | Yes | No | Yes | Warranty/Post-project hoặc Support Package |
| `TSS_Customers.IsActive` | Yes/No | Yes | No | Yes | Trạng thái sử dụng |
| `TSS_Projects.ProjectCode` | Text | Yes | Yes | Yes | Mã Project/hợp đồng |
| `TSS_Projects.ProjectName` | Text | Yes | No | Yes | Tên Project |
| `TSS_Projects.CustomerId` | Lookup | Yes | No | Yes | Customer sở hữu |
| `TSS_Projects.SlaDefinitionId` | Lookup | Yes | No | Yes | SLA mặc định |
| `TSS_Projects.SupportTeamId` | Lookup | No | No | Yes | Support Team chính |
| `TSS_Projects.ServiceStartDate` | Date | Yes | No | Yes | Ngày bắt đầu service |
| `TSS_Projects.ServiceEndDate` | Date | Yes | No | Yes | Ngày kết thúc service |
| `TSS_Projects.Status` | Choice | Yes | No | Yes | Draft/Active/Expired/Inactive |
| `TSS_Devices.DeviceCode` | Text | Yes | Yes | Yes | Mã Device nội bộ |
| `TSS_Devices.ProjectId` | Lookup | Yes | No | Yes | Project sở hữu |
| `TSS_Devices.DeviceName` | Text | Yes | No | Yes | Tên Device |
| `TSS_Devices.DeviceType` | Choice/Text | Yes | No | Yes | Router/Server/Camera/... |
| `TSS_Devices.TechnologyGroup` | Choice | No | No | Yes | Network/Server/CCTV/... |
| `TSS_Devices.SerialNumberNormalized` | Text | No | Yes | Yes | Serial Number chuẩn hóa |
| `TSS_DeviceReplacements.OldDeviceId/NewSerial` | Lookup/Text | Yes | No | Yes | Lịch sử Old SN/New SN |

Ticket nên lưu cả Lookup ID và snapshot CustomerCode/ProjectCode/SerialNumber để báo cáo ổn định và giảm lookup expansion.

**Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

### 7.6. Screen Contracts

#### MDM-SC-01 — Danh sách Customer, Project và Device

- **Route:** `TSS > Master Data > Dự án`.
- **Actor:** PM, Điều phối HTKT, Team Lead theo permission/Data Scope.
- **UI:** Search; danh sách ProjectCode/ProjectName, Customer, SLA và action mở; tab Customer, Project, Device, Import dữ liệu và Device thay thế.
- **Responsive:** Desktop dùng sidebar/bảng; mobile dùng danh sách thu gọn và action Thêm Project.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-SC-02 — Tạo/chỉnh sửa Project

- **Actor:** PM, Điều phối HTKT.
- **Input:** ProjectCode/Name, Customer, SLA, Region, service dates và Support Team.
- **Action:** Lưu Draft, Activate hoặc Hủy; validate unique, dates và active reference.
- **Failure:** Field lỗi hiển thị tại chỗ; lỗi tạm thời giữ dữ liệu form.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

#### MDM-SC-03 — Xác nhận thay Serial Number

- **Actor:** Support Engineer có permission.
- **UI:** Confirm dialog dùng chung desktop/mobile, nêu rõ Old SN chuyển Replaced và New SN sẽ được tạo.
- **Action:** Hủy hoặc Xác nhận thay; hệ thống kiểm tra unique/quyền/Ticket reference trước khi ghi.
- **Nguồn:** `2.20260728-FL_SRS-MDM-v2.0.md`

<a id="module-sla"></a>

## 8. SLA — Quản lý cam kết dịch vụ

### 8.1. Mục tiêu và phụ thuộc

SLA quản lý definition, version, Business Calendar, Project-Severity mapping, deadline snapshot, trạng thái, pause/resume, warning và escalation. SLA dùng Project từ MDM, permission từ ADM và cung cấp deadline/event cho TKT/REP.

**Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

### 8.2. Functional Requirements

#### SLA-FR-01 — Quản lý SLA Definition

- **Yêu cầu:** Tạo/cập nhật SLA theo code, name, Severity, calendar và thời lượng Response/Onsite/Workaround/Resolution.
- **Actor:** System Admin, Điều phối HTKT.
- **Validation:** Thời lượng dương; Calendar active; code/version hợp lệ.
- **Liên quan:** SLA-BR-02, SLA-BR-04, SLA-FL-01; `TSS_SLADefinitions`.
- **Nghiệm thu — Suy ra:** Draft hợp lệ có thể publish; dữ liệu lỗi bị chặn tại field.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-02 — Cấu hình warning và escalation

- **Yêu cầu:** Cấu hình threshold theo phần trăm/thời lượng và action Warn/Escalate L1/L2/L3/Lãnh đạo.
- **Actor:** System Admin, Điều phối HTKT.
- **Validation:** Threshold có thứ tự hợp lệ; recipient và action tồn tại.
- **Liên quan:** SLA-BR-08, SLA-FL-01, SLA-FL-05; `TSS_SLAWarnings`.
- **Nghiệm thu — Suy ra:** Một event key chỉ tạo một notification intent tại mỗi ngưỡng.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-03 — Quản lý Business Calendar

- **Yêu cầu:** Quản lý ngày làm việc, cuối tuần, ngày nghỉ/lễ và timezone.
- **Actor:** System Admin.
- **Validation:** TimeZoneId bắt buộc; ngày ngoại lệ duy nhất; calendar active trước khi dùng.
- **Liên quan:** SLA-BR-04, SLA-FL-01; `TSS_BusinessCalendars`, `TSS_BusinessCalendarDays`.
- **Nghiệm thu — Suy ra:** Deadline tính đúng qua cuối tuần, ngày lễ, timezone và DST khi áp dụng.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-04 — Publish và version SLA

- **Yêu cầu:** Publish/version SLA; version mới không tự đổi deadline snapshot của Ticket hiện hữu.
- **Actor:** System.
- **Validation:** Published version immutable; không có version active xung đột cùng hiệu lực/priority.
- **Liên quan:** SLA-BR-02, SLA-BR-03, SLA-BR-09, SLA-FL-01.
- **Nghiệm thu — Suy ra:** Ticket cũ giữ SlaCode/Version/deadline; Ticket mới dùng version hiệu lực.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-05 — Resolve SLA theo Project và Severity

- **Yêu cầu:** Chọn SLA theo Project + Severity, có default priority thấp hơn.
- **Actor:** System.
- **Validation:** Chỉ Published/effective; priority nhỏ nhất, sau đó ngày hiệu lực mới nhất.
- **Liên quan:** SLA-BR-01, SLA-BR-02, SLA-FL-02; `TSS_ProjectSLAMappings`.
- **Nghiệm thu — Suy ra:** Test mapping hiển thị rule được chọn cho từng Severity; mapping trùng bị chặn.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-06 — Tính deadline Ticket

- **Yêu cầu:** Khi Ticket hợp lệ được tạo, tính ResponseDue, OnsiteDue, WorkaroundDue và ResolutionDue.
- **Actor:** System.
- **Validation:** Ticket có Project/Severity; SLA mapping/default và Calendar hợp lệ.
- **Liên quan:** SLA-BR-03, SLA-BR-04, SLA-BR-07, SLA-FL-03; `TSS_TicketSLA`.
- **Nghiệm thu — Suy ra:** Lưu snapshot và `SLA_STARTED`; thiếu SLA/Calendar được cảnh báo/log, không tạo deadline giả.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-07 — Cập nhật SLA status và actual event

- **Yêu cầu:** Cập nhật Not Started/On Track/At Risk/Breached/Met và ghi actual milestone.
- **Actor:** System.
- **Validation:** FirstResponseAt/ResolvedAt chỉ ghi lần đầu; sửa cần permission và audit; remaining time không âm.
- **Liên quan:** SLA-BR-05, SLA-BR-07; `TSS_TicketSLAEvents`.
- **Nghiệm thu — Suy ra:** Quá deadline chuyển Breached; đạt milestone trong hạn tạo trạng thái/event Met phù hợp.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-08 — Pause và Resume SLA

- **Yêu cầu:** Pause/resume có kiểm soát cho Waiting Customer hoặc Approved Hold và cộng bù thời gian.
- **Actor:** Team Lead, Support Engineer.
- **Validation:** Bắt buộc reason, approver khi cấu hình; Ticket chưa Closed; chỉ resume khi có pause active.
- **Liên quan:** SLA-BR-06, SLA-FL-04.
- **Nghiệm thu — Suy ra:** Deadline được cộng đúng approved paused duration; mọi pause/resume có event và audit.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-09 — Scheduled warning và escalation

- **Yêu cầu:** Scheduled flow gửi cảnh báo/escalation cho assignee, Team Lead và lãnh đạo.
- **Actor:** System.
- **Validation:** Query `NextSlaActionAt` theo batch; notification idempotent; retry có kiểm soát.
- **Liên quan:** SLA-BR-08, SLA-FL-05; Notification/Integration Log.
- **Nghiệm thu — Suy ra:** Gửi thành công hoặc Failed log có retry count; không tạo duplicate khi chạy lại.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-FR-10 — Hiển thị và recalculation SLA

- **Yêu cầu:** Hiển thị SLA clock/timeline và cho phép recalculation có lý do/audit.
- **Actor:** Team Lead, Support Engineer.
- **Validation:** Recalculate cần permission, reason và lưu before/after.
- **Liên quan:** SLA-BR-09; Ticket Detail, `TSS_TicketSLAEvents`.
- **Nghiệm thu — Suy ra:** Confirm dialog nêu Ticket/version mới; cancel không thay dữ liệu; confirm tạo audit.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

### 8.3. Business Rules

| ID | Tên | Quy tắc |
| --- | --- | --- |
| SLA-BR-01 | Project Severity Match | Chọn SLA theo Project + Severity; nếu nhiều rule thì Priority nhỏ nhất và ngày hiệu lực mới nhất. |
| SLA-BR-02 | Published Only | Chỉ SLA Published và đang hiệu lực được áp dụng. |
| SLA-BR-03 | Snapshot Deadline | Ticket lưu SLA ID, Version, duration và deadline snapshot khi áp dụng. |
| SLA-BR-04 | Calendar Consistency | Mọi phép tính dùng cùng timezone và Business Calendar đã snapshot. |
| SLA-BR-05 | Actual Event Once | FirstResponseAt/ResolvedAt chỉ ghi lần đầu; sửa cần permission và audit. |
| SLA-BR-06 | Pause Requires Reason | Pause bắt buộc reason, approver và status thuộc danh sách cho phép. |
| SLA-BR-07 | No Negative Time | Remaining time không âm; quá deadline chuyển Breached. |
| SLA-BR-08 | Warning Idempotent | Mỗi warning/escalation threshold chỉ gửi một lần cho mỗi SLA event key. |
| SLA-BR-09 | Recalculation Controlled | Recalculate cần permission, reason và lưu before/after. |

**Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

### 8.4. Business Flows

| ID | Actor | Trigger và luồng chính | Ngoại lệ/Kết quả |
| --- | --- | --- | --- |
| SLA-FL-01 | System Admin/SLA Manager | Nhập definition/duration/threshold/calendar → Draft → Publish | Duration/threshold lỗi hoặc version xung đột: chặn; Published sẵn sàng cho Ticket mới |
| SLA-FL-02 | Điều phối HTKT, PM | Chọn SLA theo Severity → priority/effective period → lưu mapping → test rule | SLA hết hiệu lực/mapping trùng: chặn; Ticket mới resolve được SLA |
| SLA-FL-03 | System | Đọc Ticket → resolve SLA → tính qua calendar → lưu snapshot → `SLA_STARTED` | Thiếu SLA: Not Configured/cảnh báo; Calendar lỗi: integration error, không tạo deadline |
| SLA-FL-04 | Support Engineer, Team Lead | Chọn waiting/reason → approve pause → resume → cộng bù deadline | Status không cho pause hoặc không có pause active: chặn |
| SLA-FL-05 | System, Team Lead | Scheduled query → evaluate rule → tạo idempotent log → gửi → cập nhật next action | Query/send lỗi: retry/log; không tạo duplicate |

**Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

### 8.5. Data Contract

| List.Field | Type | Required | Unique | Indexed | Ý nghĩa |
| --- | --- | --- | --- | --- | --- |
| `TSS_SLADefinitions.SlaCode` | Text | Yes | Yes | Yes | Mã SLA logic |
| `TSS_SLADefinitions.Version` | Number | Yes | No | Yes | Version immutable khi Published |
| `TSS_SLADefinitions.Severity` | Choice | Yes | No | Yes | Critical/High/Medium/Low |
| `TSS_SLADefinitions.CalendarId` | Lookup | Yes | No | Yes | Business Calendar |
| `TSS_SLADefinitions.ResponseMinutes` | Number | Yes | No | No | Response target |
| `TSS_SLADefinitions.OnsiteMinutes` | Number | No | No | No | Onsite target |
| `TSS_SLADefinitions.WorkaroundMinutes` | Number | No | No | No | Workaround target |
| `TSS_SLADefinitions.ResolutionMinutes` | Number | No | No | No | Resolution target |
| `TSS_SLAWarnings.ThresholdPercent` | Number | Yes | No | Yes | Ví dụ 50/80/100 |
| `TSS_SLAWarnings.ActionType` | Choice | Yes | No | Yes | Warn/EscalateL1/L2/L3/Leadership |
| `TSS_BusinessCalendars.TimeZoneId` | Text | Yes | No | Yes | Timezone chuẩn |
| `TSS_BusinessCalendarDays.Date` | Date | Yes | Yes | Yes | Ngày làm việc/nghỉ ngoại lệ |
| `TSS_ProjectSLAMappings.ProjectId` | Lookup | Yes | No | Yes | Project |
| `TSS_ProjectSLAMappings.Severity` | Choice | Yes | No | Yes | Severity |
| `TSS_ProjectSLAMappings.SlaDefinitionId` | Lookup | Yes | No | Yes | SLA Published |
| `TSS_TicketSLA.TicketId` | Lookup | Yes | Yes | Yes | Một SLA snapshot/Ticket |
| `TSS_TicketSLA.ResponseDueAt` | DateTime | No | No | Yes | Response deadline |
| `TSS_TicketSLA.ResolutionDueAt` | DateTime | No | No | Yes | Resolution deadline |
| `TSS_TicketSLA.SlaStatus` | Choice | Yes | No | Yes | On Track/At Risk/Breached/Met |
| `TSS_TicketSLAEvents.EventType` | Choice | Yes | No | Yes | START/WARN/PAUSE/RESUME/BREACH/MET |

**Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

### 8.6. Screen Contracts

#### SLA-SC-01 — Danh sách SLA và cảnh báo

- **Route:** `TSS > Admin > SLA`.
- **Actor:** System Admin, Điều phối HTKT theo permission.
- **UI:** Search; SLA code, Severity, Response/Resolution, Status; tab SLA Definitions, Project Mapping, Business Calendar, Warning Policy, SLA Events.
- **Responsive:** Desktop sidebar/bảng; mobile danh sách thu gọn và action Thêm SLA.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-SC-02 — Tạo/chỉnh sửa SLA

- **Input:** Code, Severity, effective dates, duration, Calendar, warning threshold và recipient.
- **Action:** Lưu Draft, Publish hoặc Hủy; Publish validate duration/threshold/reference/version.
- **UI:** Preview duration, Calendar và warning policy trước publish; lỗi giữ dữ liệu form.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

#### SLA-SC-03 — Xác nhận recalculation

- **Actor:** Actor có permission recalculation.
- **UI:** Confirm dialog desktop/mobile nêu rõ Ticket, version mới và hành động được audit.
- **Action:** Hủy hoặc Tính lại; confirm bắt buộc reason và lưu before/after.
- **Nguồn:** `3.20260728-FL_SRS-SLA-v2.0.md`

<a id="module-frm"></a>

## 9. FRM — Dynamic Form và Template

### 9.1. Mục tiêu và phụ thuộc

FRM cho phép cấu hình Form Template và Email Template theo version mà không sửa mã SPFx. Runtime resolver chọn template theo Action + Scope + Priority; TKT dùng form khi Resolve/Close/Escalate/Approve, còn INT/TKT/SLA dùng Email Template cho notification.

**Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

### 9.2. Functional Requirements

#### FRM-FR-01 — Quản lý Form Template

- **Yêu cầu:** Tạo/cập nhật template với code, name, Action, Scope, Version và Draft/Published/Archived.
- **Actor:** System Admin.
- **Validation:** TemplateCode logic duy nhất; ScopeValue tồn tại; effective period hợp lệ.
- **Liên quan:** FRM-BR-02, FRM-BR-09, FRM-FL-01; `TSS_FormTemplates`.
- **Nghiệm thu — Suy ra:** Template mới bắt đầu Draft version 1 và mở được Field Designer.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-02 — Cấu hình field động

- **Yêu cầu:** Field có FieldCode, label, type, required, order, default, choices, help text và validation.
- **Actor:** System Admin.
- **Validation:** FieldCode duy nhất trong version; choice/regex/config phù hợp type.
- **Liên quan:** FRM-BR-04, FRM-BR-05, FRM-FL-02; `TSS_FormFields`.
- **Nghiệm thu — Suy ra:** Lưu field cập nhật preview theo DisplayOrder và ghi audit.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-03 — Hỗ trợ các field type chuẩn

- **Yêu cầu:** Single line, multiple lines, choice, multi choice, number, date/time, yes/no, user, URL và attachment link.
- **Actor:** System Admin.
- **Validation:** Renderer và validator dùng cùng FieldType/OptionsJson; không thực thi custom code.
- **Liên quan:** FRM-BR-01, FRM-BR-04, FRM-FL-02.
- **Nghiệm thu — Suy ra:** Mỗi type render đúng control và serialize dữ liệu nhất quán.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-04 — Resolve template runtime

- **Yêu cầu:** Chọn template theo Action + Project/Customer/TicketType/Severity/Status với priority và Default fallback.
- **Actor:** System.
- **Validation:** Chỉ Published/effective; resolver deterministic; action bắt buộc phải có Default.
- **Liên quan:** FRM-BR-02, FRM-BR-03, FRM-FL-03, FRM-FL-04.
- **Nghiệm thu — Suy ra:** Cùng context/version cho cùng kết quả; publish bị chặn nếu thiếu Default bắt buộc.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-05 — Render và validate form

- **Yêu cầu:** Render form trong Ticket Detail/Resolve/Close/Escalate và validate required trước khi lưu.
- **Actor:** Support Engineer, Team Lead.
- **Validation:** Field theo DisplayOrder; required/validation phải đạt trước transition.
- **Liên quan:** FRM-BR-05, FRM-FL-04; TKT-FR-08.
- **Nghiệm thu — Suy ra:** Lưu response lỗi không đổi Ticket status và giữ dữ liệu form để retry.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-06 — Lưu Form Response theo version

- **Yêu cầu:** Lưu Ticket, TemplateCode/Version, ResponseJson và ResponseSummary.
- **Actor:** System.
- **Validation:** Response tham chiếu version đã render; summary chỉ denormalize trường cần tìm kiếm/báo cáo.
- **Liên quan:** FRM-BR-06, FRM-FL-04; `TSS_FormResponses`.
- **Nghiệm thu — Suy ra:** Xem lịch sử dùng đúng version cũ, không render lại theo version mới.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-07 — Khóa lịch sử và archive

- **Yêu cầu:** Version mới không đổi response lịch sử; template đã dùng chỉ được archive.
- **Actor:** System Admin, System.
- **Validation:** Published version immutable; không physical delete template đã dùng.
- **Liên quan:** FRM-BR-06, FRM-BR-09, FRM-FL-03.
- **Nghiệm thu — Suy ra:** Publish version mới chỉ ảnh hưởng Ticket/action mới; lịch sử giữ TemplateCode/Version.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-08 — Quản lý Email Template

- **Yêu cầu:** Template cho acknowledgement, progress, resolution, closure và escalation với biến whitelist.
- **Actor:** System Admin.
- **Validation:** Subject/body sanitize; chỉ biến whitelist; không script/HTML nguy hiểm.
- **Liên quan:** FRM-BR-01, FRM-BR-07, FRM-BR-08, FRM-FL-05; `TSS_EmailTemplates`.
- **Nghiệm thu — Suy ra:** Preview hiển thị biến thiếu và policy quyết định cảnh báo/chặn publish.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-09 — Preview Form/Email Template

- **Yêu cầu:** Preview bằng Ticket mẫu và cảnh báo field/variable không hợp lệ trước publish.
- **Actor:** System Admin, Team Lead.
- **Validation:** Không resolve được context vẫn cho preview cấu trúc kèm cảnh báo.
- **Liên quan:** FRM-BR-03, FRM-BR-07, FRM-FL-03, FRM-FL-05.
- **Nghiệm thu — Suy ra:** Preview không tạo response/notification thật và phản ánh đúng runtime resolver.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-FR-10 — Audit và an toàn template

- **Yêu cầu:** Audit create/edit/publish/archive; không cho script hoặc HTML nguy hiểm.
- **Actor:** System.
- **Validation:** Sanitize trước hiển thị/gửi; mọi lifecycle change có audit.
- **Liên quan:** FRM-BR-01, FRM-BR-08, FRM-BR-09.
- **Nghiệm thu — Suy ra:** Payload nguy hiểm bị chặn/loại bỏ có thông báo; audit truy được actor/before/after.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

### 9.3. Business Rules

| ID | Tên | Quy tắc |
| --- | --- | --- |
| FRM-BR-01 | No Custom Script | Không lưu hoặc thực thi JavaScript/custom code trong template. |
| FRM-BR-02 | Published Only | Runtime chỉ dùng template Published trong thời gian hiệu lực. |
| FRM-BR-03 | Deterministic Resolution | Chọn theo priority và scope cụ thể nhất; action bắt buộc có Default fallback. |
| FRM-BR-04 | Field Code Unique | FieldCode duy nhất trong một Template Version. |
| FRM-BR-05 | Required Validation | Required/validation phải đạt trước khi đổi trạng thái nghiệp vụ. |
| FRM-BR-06 | Version Lock | Response lưu TemplateCode + Version và không render lịch sử bằng version mới. |
| FRM-BR-07 | Safe Variables | Email chỉ dùng biến whitelist; biến không resolve được xử lý theo policy. |
| FRM-BR-08 | Sanitize Output | HTML/rich text được sanitize trước hiển thị hoặc gửi. |
| FRM-BR-09 | Soft Delete | Template Published/đã dùng chỉ được Archive. |

**Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

### 9.4. Business Flows

| ID | Actor | Trigger và luồng chính | Ngoại lệ/Kết quả |
| --- | --- | --- | --- |
| FRM-FL-01 | System Admin | Nhập code/name/action/scope/priority/effective → lưu Draft → mở Field Designer | Code trùng/scope không tồn tại: chặn; tạo Draft version 1 |
| FRM-FL-02 | System Admin | Thêm field → cấu hình required/options/validation → sắp order → lưu | Choice/regex lỗi hoặc FieldCode trùng: chặn; Draft có field hợp lệ |
| FRM-FL-03 | System Admin, Team Lead | Chọn Ticket mẫu → preview/validate → publish → khóa version | Context không resolve: cảnh báo; thiếu Default: chặn publish |
| FRM-FL-04 | Support Engineer, Team Lead | Chọn action → resolve version → nhập → validate → lưu response → tiếp tục transition | Thiếu template: fallback/chặn; lưu response lỗi: giữ form, không đổi status |
| FRM-FL-05 | System Admin | Chọn type/scope → nhập subject/body → sanitize/validate → preview | Script/HTML nguy hiểm: chặn; biến thiếu: cảnh báo hoặc chặn theo policy |

**Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

### 9.5. Data Contract

| List.Field | Type | Required | Unique | Indexed | Ý nghĩa |
| --- | --- | --- | --- | --- | --- |
| `TSS_FormTemplates.TemplateCode` | Text | Yes | Yes | Yes | Mã logic |
| `TSS_FormTemplates.Version` | Number | Yes | No | Yes | Version |
| `TSS_FormTemplates.Action` | Choice | Yes | No | Yes | Create/Update/Resolve/Close/Escalate/Approve |
| `TSS_FormTemplates.ScopeType` | Choice | Yes | No | Yes | Default/Customer/Project/TicketType/Severity/Status |
| `TSS_FormTemplates.ScopeValueKey` | Text | No | No | Yes | Giá trị scope |
| `TSS_FormTemplates.Priority` | Number | Yes | No | Yes | Resolver priority |
| `TSS_FormTemplates.Status` | Choice | Yes | No | Yes | Draft/Published/Archived |
| `TSS_FormFields.TemplateId` | Lookup | Yes | No | Yes | Template version |
| `TSS_FormFields.FieldCode` | Text | Yes | No | Yes | Mã field |
| `TSS_FormFields.FieldLabel` | Text | Yes | No | No | Nhãn |
| `TSS_FormFields.FieldType` | Choice | Yes | No | Yes | Text/Choice/Date/User/... |
| `TSS_FormFields.IsRequired` | Yes/No | Yes | No | Yes | Bắt buộc |
| `TSS_FormFields.DisplayOrder` | Number | Yes | No | Yes | Thứ tự |
| `TSS_FormFields.OptionsJson` | Multiple lines | No | No | No | Choices/default/validation |
| `TSS_FormResponses.TicketId` | Lookup | Yes | No | Yes | Ticket |
| `TSS_FormResponses.TemplateCodeVersion` | Text | Yes | No | Yes | Khóa version |
| `TSS_FormResponses.ResponseJson` | Multiple lines | Yes | No | No | Dữ liệu động |
| `TSS_FormResponses.ResponseSummary` | Multiple lines | No | No | No | Tóm tắt cho search/report |
| `TSS_EmailTemplates.TemplateType` | Choice | Yes | No | Yes | Ack/Progress/Resolution/Closure/Escalation |
| `TSS_EmailTemplates.SubjectBody` | Text/Multiple lines | Yes | No | No | Nội dung đã sanitize |

**Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

### 9.6. Screen Contracts

#### FRM-SC-01 — Danh sách Form và Email Template

- **Route:** `TSS > Admin > Form Templates`.
- **Actor:** System Admin; Team Lead xem/preview theo permission.
- **UI:** Search; Code/Action, Scope/Version, Status; tab Form Templates, Field Designer, Email Templates, Variables, Preview.
- **Responsive:** Desktop sidebar/bảng; mobile danh sách thu gọn và action Thêm Form Template.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-SC-02 — Field Designer

- **Input:** FieldCode, Label, Type, Required, Default, Choices, Validation, HelpText, DisplayOrder.
- **Action:** Add/Edit/Reorder field, Preview, Publish hoặc Hủy.
- **Validation:** Chỉ Draft được sửa; field config phải hợp lệ và code không trùng trong version.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

#### FRM-SC-03 — Xác nhận publish

- **UI:** Confirm dialog desktop/mobile nêu rõ template/version và việc Ticket mới dùng version này trong khi lịch sử giữ version cũ.
- **Action:** Hủy hoặc Publish; publish khóa version và ghi audit.
- **Nguồn:** `6.20260728-FL_SRS-FRM-v2.0.md`

<a id="module-tkt"></a>

## 10. TKT — Vòng đời Ticket

### 10.1. Mục tiêu và phụ thuộc

TKT là module trung tâm, sở hữu Ticket, assignment, participant, activity, Worklog và state transition. TKT dùng ADM cho RBAC/routing, MDM cho Customer/Project/Device, SLA cho deadline/event, FRM cho closure form và INT làm nguồn Intake.

**Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

### 10.2. Functional Requirements

#### TKT-FR-01 — Tạo Ticket thủ công

- **Yêu cầu:** Tạo Ticket với Subject, Description, Channel, Customer, Project, Device/SN, Severity, Priority và Requester.
- **Actor:** Support Engineer, Intake Processor.
- **Validation:** Có `ticket.create`; trường bắt buộc/master data/service hợp lệ; override cần permission và reason.
- **Liên quan:** TKT-BR-02, TKT-FL-01; `TSS_Tickets`.
- **Nghiệm thu — Suy ra:** Lỗi ghi một thành phần không tạo Ticket một phần; form cho phép retry.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-02 — Sinh TicketCode và snapshot

- **Yêu cầu:** Sinh TicketCode duy nhất và lưu snapshot Customer/Project/SLA/Device tại thời điểm tạo.
- **Actor:** System.
- **Validation:** Code sinh tại service layer, không tái sử dụng; snapshot và Ticket tạo atomically/idempotently.
- **Liên quan:** TKT-BR-01, TKT-FL-01; `TSS_Tickets`, `TSS_TicketSLA`.
- **Nghiệm thu — Suy ra:** Ticket mới có code duy nhất, reference + snapshot và SLA snapshot nếu cấu hình.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-03 — Triage Ticket

- **Yêu cầu:** Xác nhận dữ liệu, phân loại Technology/TicketType/Severity, kiểm tra service và đề xuất team theo ADM routing.
- **Actor:** Điều phối HTKT, Team Lead.
- **Validation:** Customer/Project bắt buộc trừ ngoại lệ có quyền/reason; reference/service active.
- **Liên quan:** TKT-BR-02, TKT-FL-02; ADM-FR-06, MDM-FR-06, SLA-FR-05.
- **Nghiệm thu — Suy ra:** UI hiển thị service/SLA/routing suggestion và lý do khi không thể triage.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-04 — Assign và reassign

- **Yêu cầu:** Phân công/reassign Support Team, Primary Assignee và Collaborator; ghi lịch sử và notification.
- **Actor:** Team Lead, Điều phối HTKT.
- **Validation:** Assignee active, thuộc team/phạm vi; xử lý concurrent assignment bằng reload.
- **Liên quan:** TKT-BR-04, TKT-FL-02; `TSS_TicketParticipants`, `TSS_TicketActivities`.
- **Nghiệm thu — Suy ra:** Ticket Assigned có team/primary assignee; reassign tạo activity thay vì ghi đè lịch sử.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-05 — Quản lý state transition

- **Yêu cầu:** Workflow gồm New, Triage, Assigned, In Progress, Waiting, Resolved, Pending Approval, Closed và Cancelled.
- **Actor:** Support Engineer, Team Lead.
- **Validation:** Chỉ transition cấu hình và đúng permission; action đi qua workflow service.
- **Liên quan:** TKT-BR-03, TKT-BR-04, TKT-BR-06; mọi TKT Flow.
- **Nghiệm thu — Suy ra:** Action không hợp lệ bị ẩn/chặn; concurrent status change không ghi đè dữ liệu mới.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-06 — Ghi Worklog và Activity

- **Yêu cầu:** Activity có time, type, content, duration, attachment/link và actor.
- **Actor:** Support Engineer, Team Lead.
- **Validation:** Activity append-only; attachment hợp lệ/lưu library; lỗi file không nhất thiết chặn Worklog.
- **Liên quan:** TKT-BR-07, TKT-FL-03; `TSS_TicketActivities`.
- **Nghiệm thu — Suy ra:** Lịch sử giữ đúng thứ tự, actor và nội dung; correction tạo activity mới.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-07 — Ghi SLA milestones

- **Yêu cầu:** Ghi First Response, Onsite, Workaround, Resolved, Closed và SLA Event tương ứng.
- **Actor:** Support Engineer, System.
- **Validation:** Milestone lấy giá trị đầu tiên; sửa cần permission/audit.
- **Liên quan:** TKT-BR-08, TKT-FL-03; SLA-FR-07.
- **Nghiệm thu — Suy ra:** Mỗi milestone cập nhật SLA timeline/status một lần và không mất lịch sử.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-08 — Resolve và Close

- **Yêu cầu:** Resolve/Close bắt buộc Resolution Summary và Dynamic Form phù hợp; có thể cần Team Lead approval.
- **Actor:** Support Engineer, Team Lead.
- **Validation:** Ticket chưa Closed/Cancelled; form required hợp lệ; approval theo Project/TicketType policy.
- **Liên quan:** TKT-BR-05, TKT-BR-06, TKT-FL-04; FRM-FR-05, FRM-FR-06.
- **Nghiệm thu — Suy ra:** Closed Ticket có Summary, versioned response, approval khi áp dụng, SLA outcome và closure notification.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-09 — Escalate, Reopen và Cancel

- **Yêu cầu:** Hỗ trợ Escalate L1/L2/L3/Lãnh đạo, Reopen và Cancel theo permission, reason và transition rule.
- **Actor:** Support Engineer, Team Lead.
- **Validation:** Reason/content bắt buộc; status hiện tại chưa bị thay đổi bởi người khác.
- **Liên quan:** TKT-BR-03, TKT-BR-09, TKT-FL-05.
- **Nghiệm thu — Suy ra:** Action tạo activity/audit, cập nhật status/assignee/SLA phù hợp và gửi notification.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-FR-10 — Search, My Tickets và Team Queue

- **Yêu cầu:** Search/filter theo code, status, SLA, Customer, Project, SN, Team, Assignee và time.
- **Actor:** Mọi người dùng được cấp quyền.
- **Validation:** Áp Data Scope, indexed filters và pagination; không full scan.
- **Liên quan:** ADM-FR-08; `TSS_Tickets`.
- **Nghiệm thu — Suy ra:** My Tickets chỉ trả Assigned/Participating phù hợp; Team Queue chỉ trả team/region/project được phép.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

### 10.3. Business Rules

| ID | Tên | Quy tắc |
| --- | --- | --- |
| TKT-BR-01 | Ticket Code Unique | TicketCode sinh phía service, duy nhất và không tái sử dụng. |
| TKT-BR-02 | Project Required | Ticket khách hàng phải có Customer/Project; ngoại lệ cần permission và reason. |
| TKT-BR-03 | Valid Transition | Chỉ transition được cấu hình và đúng permission mới được thực hiện. |
| TKT-BR-04 | Assignment Before Work | Ticket có Team và Primary Assignee trước In Progress, trừ tình huống khẩn cấp có audit. |
| TKT-BR-05 | Close Content Required | Close bắt buộc Resolution Summary và Dynamic Form required. |
| TKT-BR-06 | Approval Policy | Nếu policy yêu cầu, Support Engineer chỉ chuyển Pending Approval; Team Lead mới Close/Reject. |
| TKT-BR-07 | Immutable Activity | Activity không sửa nội dung; sai sót tạo correction activity hoặc dùng quyền đặc biệt. |
| TKT-BR-08 | SLA Milestone First Value | Milestone SLA lấy lần đầu; sửa cần permission và audit. |
| TKT-BR-09 | Soft Delete Only | Ticket không xóa vật lý; Cancelled/deleted logic vẫn giữ lịch sử. |

**Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

### 10.4. State machine

Các trạng thái chuẩn: `New`, `Triage`, `Assigned`, `In Progress`, `Waiting`, `Resolved`, `Pending Approval`, `Closed`, `Cancelled`.

| Từ trạng thái | Action | Đến trạng thái | Điều kiện/side effect |
| --- | --- | --- | --- |
| New | Bắt đầu triage | Triage | Có Customer/Project hoặc ngoại lệ được phép |
| Triage | Assign | Assigned | Team và Primary Assignee hợp lệ; ghi activity/notification |
| Assigned | Start Work | In Progress | Assignee đúng scope; ghi start activity |
| In Progress | Wait | Waiting | Reason bắt buộc; có thể pause SLA theo policy |
| Waiting | Resume | In Progress | Kết thúc pause active; cộng bù deadline |
| In Progress/Waiting | Resolve | Resolved hoặc Pending Approval | Summary + form hợp lệ; tùy approval policy |
| Resolved | Submit Approval | Pending Approval | Project/TicketType yêu cầu approval |
| Pending Approval | Approve | Closed | Team Lead; ghi ClosedAt/SLA outcome/notification |
| Pending Approval | Reject | In Progress | Reason bắt buộc; thông báo assignee |
| Resolved | Close trực tiếp | Closed | Policy cho phép và đủ evidence |
| Closed | Reopen | In Progress | Permission/reason; ghi event và xử lý SLA theo rule |
| Trạng thái hợp lệ | Cancel | Cancelled | Permission/reason; không xóa lịch sử |
| Trạng thái đang xử lý | Escalate | Giữ hoặc chuyển theo cấu hình | Cập nhật level/assignee/notification, không bỏ qua audit |

Đây là bảng tổng hợp có nhãn **Suy ra** từ TKT-FR-05 và các TKT Flow; cấu hình transition chi tiết vẫn là nguồn quyết định runtime.

### 10.5. Business Flows

| ID | Actor | Trigger và luồng chính | Ngoại lệ/Kết quả |
| --- | --- | --- | --- |
| TKT-FL-01 | Support Engineer, Intake Processor | Nhập Ticket → chọn master data/SN → Severity/Type → create → acknowledgement nếu có | Service inactive: cần override; lỗi ghi: không tạo một phần; Ticket New/Triage có code/snapshot |
| TKT-FL-02 | Team Lead, Điều phối HTKT | Xác nhận classification → chọn team/assignee/collaborator → Assign | Assignee inactive/outside team: chặn; concurrent assign: reload |
| TKT-FL-03 | Support Engineer | Start Work → Worklog → milestone → Waiting khi cần | Reassign/concurrent change: reload; attachment lỗi có thể lưu Worklog không file |
| TKT-FL-04 | Support Engineer, Team Lead | Resolve + Summary → Dynamic Form → Pending Approval/Closed → Approve/Reject | Thiếu field: chặn; Reject về In Progress với reason |
| TKT-FL-05 | Support Engineer, Team Lead | Chọn Escalate/Reopen/Cancel → nhập reason → confirm | Thiếu quyền/transition hoặc stale status: chặn/reload |

**Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

### 10.6. Data Contract

| List.Field | Type | Required | Unique | Indexed | Ý nghĩa |
| --- | --- | --- | --- | --- | --- |
| `TSS_Tickets.TicketCode` | Text | Yes | Yes | Yes | Mã Ticket |
| `TSS_Tickets.Subject` | Text | Yes | No | Yes | Tiêu đề |
| `TSS_Tickets.Description` | Multiple lines | Yes | No | No | Mô tả yêu cầu |
| `TSS_Tickets.Channel` | Choice | Yes | No | Yes | Manual/Email/Chat/Hotline/Portal |
| `TSS_Tickets.CustomerId/Code` | Lookup/Text | Yes | No | Yes | Reference và snapshot Customer |
| `TSS_Tickets.ProjectId/Code` | Lookup/Text | Yes | No | Yes | Reference và snapshot Project |
| `TSS_Tickets.DeviceId/Serial` | Lookup/Text | No | No | Yes | Device/SN |
| `TSS_Tickets.Severity` | Choice | Yes | No | Yes | Critical/High/Medium/Low |
| `TSS_Tickets.Priority` | Choice | Yes | No | Yes | P1/P2/P3/P4 hoặc cấu hình |
| `TSS_Tickets.Status` | Choice | Yes | No | Yes | Workflow status |
| `TSS_Tickets.AssignedTeamId` | Lookup | No | No | Yes | Support Team |
| `TSS_Tickets.PrimaryAssignee` | User | No | No | Yes | Assignee chính |
| `TSS_Tickets.FirstResponseAt` | DateTime | No | No | Yes | First response đầu tiên |
| `TSS_Tickets.ResolvedAt` | DateTime | No | No | Yes | Mốc resolve |
| `TSS_Tickets.ClosedAt` | DateTime | No | No | Yes | Mốc close |
| `TSS_Tickets.ResolutionSummary` | Multiple lines | No | No | No | Nội dung xử lý |
| `TSS_TicketActivities.ActivityType` | Choice | Yes | No | Yes | Worklog/Assign/Status/Escalate/Approval/... |
| `TSS_TicketActivities.TicketId` | Lookup | Yes | No | Yes | Ticket |
| `TSS_TicketActivities.Content` | Multiple lines | Yes | No | No | Nội dung append-only |
| `TSS_TicketParticipants.Role` | Choice | Yes | No | Yes | Assignee/Collaborator/Approver |

Attachment lưu trong Document Library theo TicketCode và Ticket chỉ giữ URL.

**Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

### 10.7. Screen Contracts

#### TKT-SC-01 — My Tickets và Team Queue

- **Route:** `TSS > Tickets > Team Queue`.
- **Actor:** Người dùng được cấp quyền theo Data Scope.
- **UI:** Search; TicketCode/Subject, Assignee, SLA, Status; tab My Tickets, Team Queue, All Tickets, SLA Risk, Pending Approval.
- **Responsive:** Desktop sidebar/bảng; mobile danh sách thu gọn và action Tạo Ticket.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-SC-02 — Ticket Detail và Worklog

- **UI:** Customer/Project, Severity/SLA clock, assignment, Worklog/Resolution, timeline và action hợp lệ theo state/permission.
- **Action:** Triage, Assign, Start Work, Add Worklog, Wait/Resume, Resolve, Approve/Reject, Escalate/Reopen/Cancel.
- **Failure:** Stale status/assignment yêu cầu reload; lỗi tạm thời giữ form.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

#### TKT-SC-03 — Xác nhận Close

- **UI:** Confirm dialog desktop/mobile nêu TicketCode và nhắc Resolution Summary + Dynamic Closure Form bắt buộc.
- **Action:** Hủy hoặc Close; Close kiểm tra lại permission/state/evidence tại service layer.
- **Nguồn:** `4.20260728-FL_SRS-TKT-v2.0.md`

<a id="module-int"></a>

## 11. INT — Email, Chat và Hotline Intake

### 11.1. Mục tiêu và phụ thuộc

INT đưa Email/Chat/Hotline vào một Intake Queue, giữ nội dung nguồn, gợi ý master data và chỉ chuyển thành Ticket sau Confirm. INT dùng MDM cho suggestion, TKT cho Ticket creation service, FRM cho acknowledgement template và ADM cho queue scope.

**Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

### 11.2. Functional Requirements

#### INT-FR-01 — Ingest Email

- **Yêu cầu:** Power Automate đọc Shared Mailbox và tạo Intake với MessageId, sender, subject, body preview, received time và attachment link.
- **Actor:** System.
- **Validation:** Upsert theo SourceMessageId/hash; attachment theo allowlist/size; Integration Log có correlation.
- **Liên quan:** INT-BR-02, INT-BR-06, INT-BR-08, INT-BR-09, INT-FL-01.
- **Nghiệm thu — Suy ra:** Một email hợp lệ xuất hiện đúng một lần; lỗi attachment vẫn tạo Intake kèm warning.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-02 — Tạo Intake từ Chat/Hotline

- **Yêu cầu:** Form Teams App cho phép nhập/paste content và reference link.
- **Actor:** Intake Processor, Support Engineer.
- **Validation:** Có `intake.create`; Subject/Body tối thiểu; SourceType/time metadata hợp lệ.
- **Liên quan:** INT-BR-01, INT-BR-06, INT-FL-02.
- **Nghiệm thu — Suy ra:** Intake New được tạo cùng audit; nội dung giống gần đây chỉ cảnh báo, không tự quyết định.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-03 — Intake Queue

- **Yêu cầu:** Hiển thị New/In Review/Confirmed/Rejected/Duplicate và filter theo source, sender, time.
- **Actor:** Intake Processor.
- **Validation:** Áp Authorized Queue/Data Scope, indexed filters và pagination.
- **Liên quan:** `TSS_IntakeRequests`.
- **Nghiệm thu — Suy ra:** Mỗi tab chỉ chứa status tương ứng và search không trả bản ghi ngoài scope.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-04 — Gợi ý Customer/Project/Serial

- **Yêu cầu:** Gợi ý từ sender domain, subject/body và master data; người dùng phải xác nhận.
- **Actor:** System, Intake Processor.
- **Validation:** Domain/email chỉ là suggestion; confidence phải giải thích được.
- **Liên quan:** INT-BR-04, INT-FL-03; MDM-FR-06.
- **Nghiệm thu — Suy ra:** Suggestion không tự ghi Confirmed reference và cho phép chỉnh trước convert.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-05 — Convert Intake thành Ticket

- **Yêu cầu:** Map dữ liệu, bổ sung field bắt buộc và dùng Ticket creation service chuẩn.
- **Actor:** Intake Processor.
- **Validation:** Có `intake.confirm` và `ticket.create`; TKT required data/service hợp lệ.
- **Liên quan:** INT-BR-01, INT-BR-05, INT-BR-09, INT-FL-03; TKT-FR-01, TKT-FR-02.
- **Nghiệm thu — Suy ra:** Một Ticket duy nhất được tạo/link; lỗi giữ Intake In Review và retry idempotent.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-06 — Reject hoặc Duplicate

- **Yêu cầu:** Reject có reason; Duplicate liên kết Intake/Ticket gốc.
- **Actor:** Intake Processor.
- **Validation:** Intake chưa Confirmed; reason/link bắt buộc; concurrent Confirm yêu cầu reload.
- **Liên quan:** INT-BR-07, INT-FL-04.
- **Nghiệm thu — Suy ra:** Intake có kết luận/audit rõ ràng và không tạo Ticket mới.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-07 — Chống trùng

- **Yêu cầu:** Dùng SourceMessageId/InternetMessageId và normalized content hash trong cửa sổ cấu hình.
- **Actor:** System.
- **Validation:** Message key ưu tiên khi có; retry không tạo Intake/Ticket/notification mới.
- **Liên quan:** INT-BR-02, INT-BR-09, INT-FL-01.
- **Nghiệm thu — Suy ra:** DuplicateDetected được log và message hiện hữu không bị upsert sai nội dung gốc.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-08 — Gửi acknowledgement

- **Yêu cầu:** Gửi sau khi Ticket được Confirm/convert thành công, không gửi trước.
- **Actor:** System, Intake Processor.
- **Validation:** Sender email và Published template; variable resolve/sanitize trước gửi.
- **Liên quan:** INT-BR-03, INT-FL-05; FRM-FR-08.
- **Nghiệm thu — Suy ra:** Send failure giữ Ticket, ghi Failed log và cho retry; không duplicate.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-09 — Quản lý attachment

- **Yêu cầu:** Lưu file trong library/thư mục Intake/Ticket và chuyển link khi convert.
- **Actor:** System.
- **Validation:** File type/size allowlist; không nhúng binary vào list item.
- **Liên quan:** INT-BR-08, INT-FL-01; `TSS_IntakeAttachments`.
- **Nghiệm thu — Suy ra:** Ticket truy được file hợp lệ; lỗi file được log mà không làm mất Intake metadata.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-FR-10 — Integration/Notification Log và retry

- **Yêu cầu:** Ghi log, retry có kiểm soát và hiển thị lỗi không làm treo SPFx.
- **Actor:** System, Intake Processor.
- **Validation:** CorrelationId, channel, status, retry count và lỗi rút gọn; không log secret/nội dung nhạy cảm.
- **Liên quan:** INT-BR-09; `TSS_NotificationLogs`, `TSS_IntegrationLogs`.
- **Nghiệm thu — Suy ra:** Có thể chạy lại failed operation theo idempotency key và xem kết quả theo correlation.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

### 11.3. Business Rules

| ID | Tên | Quy tắc |
| --- | --- | --- |
| INT-BR-01 | Confirmation Required | Intake không thành Ticket trước khi người có quyền Confirm. |
| INT-BR-02 | Source Message Unique | InternetMessageId/SourceMessageId là khóa chống trùng khi có. |
| INT-BR-03 | No Auto Reply Before Ticket | Chỉ acknowledgement sau convert thành công hoặc phản hồi thủ công được chọn. |
| INT-BR-04 | Sender Domain Suggestion Only | Domain/email chỉ dùng gợi ý, không tự quyết định Customer/Project. |
| INT-BR-05 | Required Ticket Data | Convert phải đủ TKT required data; thiếu thì giữ In Review. |
| INT-BR-06 | Original Content Immutable | Subject/body gốc không sửa; bổ sung lưu riêng. |
| INT-BR-07 | Duplicate Link Required | Duplicate phải liên kết Intake/Ticket gốc và reason. |
| INT-BR-08 | Attachment Security | Chỉ file type/size cho phép; không nhúng binary vào list item. |
| INT-BR-09 | Idempotent Retry | Retry không tạo Intake/Ticket/Notification trùng. |

**Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

### 11.4. Business Flows

| ID | Actor | Trigger và luồng chính | Ngoại lệ/Kết quả |
| --- | --- | --- | --- |
| INT-FL-01 | Power Automate | Email khớp rule → lấy metadata/hash → dedupe → tạo Intake New → lưu file/log | Message trùng: bỏ qua/log; file lỗi: Intake không file + warning |
| INT-FL-02 | Support Engineer, Intake Processor | Chọn Chat/Hotline → nhập content/requester/link → confirm → Intake New | Thiếu content: chặn; giống Intake gần đây: cảnh báo |
| INT-FL-03 | Intake Processor | Review source/suggestion → xác nhận master data/Severity/Type → gọi Ticket service → link/Confirmed → acknowledgement | Thiếu data: In Review; Ticket lỗi: không Confirm, retry idempotent |
| INT-FL-04 | Intake Processor | Chọn Reject/Duplicate → reason/original link → confirm → audit | Thiếu reason/link hoặc đã Confirm: chặn/reload |
| INT-FL-05 | System, Intake Processor | Sau Ticket create → resolve template → preview/enqueue → gửi → log | Thiếu template: default/cảnh báo; gửi lỗi: giữ Ticket, Failed/retry |

**Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

### 11.5. Mapping Intake → Ticket

| Intake | Ticket | Quy tắc |
| --- | --- | --- |
| `IntakeCode` | Source/linked intake reference | Giữ liên kết hai chiều |
| `SourceType` | `Channel` | Email/Chat/Hotline/Manual |
| `Subject` | `Subject` | Bắt buộc, có thể chuẩn hóa nhưng không sửa source |
| `BodyOriginal` | `Description` | Ticket dùng bản sao phù hợp; Intake giữ source immutable |
| `SenderName/Email` | Requester | Xác nhận identity/contact trước convert |
| `SuggestedCustomerId` | `CustomerId/Code` | Suggestion, bắt buộc người dùng xác nhận |
| `SuggestedProjectId` | `ProjectId/Code` | Suggestion, validate service/reference |
| `SuggestedSerial` | `DeviceId/Serial` | Lookup MDM; Device có thể optional theo Project |
| Intake review | `Severity`, `TicketType`, `Priority` | Người dùng bổ sung/xác nhận |
| Intake attachment URL | Ticket attachment link | Chuyển link, không nhúng binary |
| `SourceMessageId`/hash | Idempotency/reference | Ngăn retry tạo Ticket thứ hai |

Sau khi Ticket service trả thành công, INT ghi `ConfirmedTicketId`, chuyển Status=`Confirmed`, rồi mới enqueue acknowledgement.

### 11.6. Data Contract

| List.Field | Type | Required | Unique | Indexed | Ý nghĩa |
| --- | --- | --- | --- | --- | --- |
| `TSS_IntakeRequests.IntakeCode` | Text | Yes | Yes | Yes | Mã Intake |
| `TSS_IntakeRequests.SourceType` | Choice | Yes | No | Yes | Email/Chat/Hotline/Manual |
| `TSS_IntakeRequests.SourceMessageId` | Text | No | Yes | Yes | InternetMessageId/Teams message ID |
| `TSS_IntakeRequests.ContentHash` | Text | No | No | Yes | Hash chống trùng |
| `TSS_IntakeRequests.SenderName` | Text | No | No | No | Tên người gửi |
| `TSS_IntakeRequests.SenderEmail` | Text | No | No | Yes | Email người gửi |
| `TSS_IntakeRequests.Subject` | Text | Yes | No | Yes | Tiêu đề |
| `TSS_IntakeRequests.BodyOriginal` | Multiple lines | Yes | No | No | Source immutable |
| `TSS_IntakeRequests.ReceivedAt` | DateTime | Yes | No | Yes | Thời điểm nguồn |
| `TSS_IntakeRequests.Status` | Choice | Yes | No | Yes | New/InReview/Confirmed/Rejected/Duplicate |
| `TSS_IntakeRequests.SuggestedCustomerId` | Lookup | No | No | Yes | Customer suggestion |
| `TSS_IntakeRequests.SuggestedProjectId` | Lookup | No | No | Yes | Project suggestion |
| `TSS_IntakeRequests.SuggestedSerial` | Text | No | No | Yes | SN suggestion |
| `TSS_IntakeRequests.ConfirmedTicketId` | Lookup | No | Yes | Yes | Ticket đã tạo |
| `TSS_IntakeRequests.RejectionReason` | Multiple lines | No | No | No | Reject/Duplicate reason |
| `TSS_IntakeAttachments.IntakeId` | Lookup | Yes | No | Yes | Intake sở hữu file |
| `TSS_IntakeAttachments.FileUrl` | URL | Yes | No | No | Document Library URL |
| `TSS_NotificationLogs.EntityKey` | Text | Yes | No | Yes | Ticket/Intake key |
| `TSS_NotificationLogs.Channel` | Choice | Yes | No | Yes | Email/Teams |
| `TSS_IntegrationLogs.CorrelationId` | Text | Yes | No | Yes | Trace/retry key |

**Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

### 11.7. Screen Contracts

#### INT-SC-01 — Intake Queue

- **Route:** `TSS > Intake > New`.
- **Actor:** Intake Processor theo Authorized Queue.
- **UI:** Search; Source/Subject, Sender/Received, action Review; tab New, In Review, Confirmed, Rejected, Duplicate.
- **Responsive:** Desktop sidebar/bảng; mobile danh sách thu gọn và action Tạo Intake Chat/Hotline.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-SC-02 — Review và Convert Intake

- **UI:** Source content/attachment immutable; suggestion Customer/Project/SN; Ticket fields Severity/Type/Team; confidence/explanation.
- **Action:** Tạo Ticket, Reject, Duplicate hoặc Hủy; create phải confirm và gọi Ticket service chuẩn.
- **Failure:** Thiếu field giữ In Review; create lỗi giữ form/source và cho retry idempotent.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

#### INT-SC-03 — Kết luận Reject/Duplicate

- **UI:** Confirm dialog desktop/mobile nêu IntakeCode, conclusion và original Intake/Ticket link.
- **Action:** Hủy hoặc Xác nhận; reason/link bắt buộc theo loại kết luận.
- **Nguồn:** `5.20260728-FL_SRS-INT-v2.0.md`

<a id="module-rep"></a>

## 12. REP — Dashboard và Báo cáo

### 12.1. Mục tiêu và phụ thuộc

REP cung cấp KPI, SLA Risk, workload, Customer/Project report, drill-down, export và Saved View. REP chỉ đọc dữ liệu sau khi áp ADM Data Scope; KPI SLA lấy từ snapshot/event của SLA và Ticket/Worklog từ TKT.

**Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

### 12.2. Functional Requirements

#### REP-FR-01 — KPI vận hành

- **Yêu cầu:** Hiển thị Ticket New/Open/In Progress/Waiting/Resolved/Closed, Critical, Unassigned, At Risk và Breached.
- **Actor:** Team Lead, Leadership Viewer.
- **Validation:** Default 30 ngày, Data Scope và indexed filters; widget lỗi không chặn toàn dashboard.
- **Liên quan:** REP-BR-01, REP-BR-02, REP-BR-03, REP-FL-01.
- **Nghiệm thu — Suy ra:** Không có dữ liệu hiển thị KPI 0/empty state; refresh giữ filter hiện tại.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-02 — Bộ lọc báo cáo

- **Yêu cầu:** Lọc theo time, Region, Customer, Project, Team, Assignee, TicketType, Severity, Status và SLA Status.
- **Actor:** Mọi người dùng được cấp quyền.
- **Validation:** Khoảng thời gian hợp lệ; dimension/value nằm trong Data Scope.
- **Liên quan:** REP-BR-01, REP-BR-02, REP-BR-07, REP-FL-02.
- **Nghiệm thu — Suy ra:** Apply reload toàn bộ KPI/list bằng cùng filter/timezone.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-03 — Drill-down

- **Yêu cầu:** Mở danh sách Ticket từ KPI/chart với cùng filter và Data Scope.
- **Actor:** Team Lead, Điều phối HTKT, PM.
- **Validation:** Giữ filter/timezone; policy có thể chặn Ticket detail ngoài quyền.
- **Liên quan:** REP-BR-01, REP-BR-05, REP-FL-02.
- **Nghiệm thu — Suy ra:** Tổng tập Ticket drill-down giải thích được KPI nguồn trong cùng filter.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-04 — SLA Risk và Overdue

- **Yêu cầu:** Danh sách ưu tiên theo remaining time, Severity và Project.
- **Actor:** Team Lead, Support Engineer.
- **Validation:** Dùng Ticket SLA snapshot/status; không tính lại từ SLA Definition hiện tại.
- **Liên quan:** REP-BR-04; SLA-FR-07.
- **Nghiệm thu — Suy ra:** At Risk/Breached/Critical hiển thị nổi bật và sắp xếp nhất quán.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-05 — Workload report

- **Yêu cầu:** Báo cáo assigned, in progress, waiting, overdue, closed và Worklog duration theo team/engineer.
- **Actor:** Team Lead, Điều phối HTKT.
- **Validation:** Query Ticket/Activity theo index; duration thiếu hiển thị N/A; dữ liệu lớn dùng summary/background.
- **Liên quan:** REP-BR-08, REP-FL-03.
- **Nghiệm thu — Suy ra:** Drill-down engineer chỉ trả Ticket trong scope và hỗ trợ cân bằng phân công.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-06 — Customer/Project report

- **Yêu cầu:** Ticket volume, SLA met/breached, response/resolution time và top TicketType/RootCause.
- **Actor:** PM, Leadership Viewer.
- **Validation:** Customer/Project selector áp Data Scope; SLA thiếu hiển thị Not Configured riêng.
- **Liên quan:** REP-BR-01, REP-BR-04, REP-FL-04.
- **Nghiệm thu — Suy ra:** KPI và drill-down cùng kỳ/filter; Project ngoài scope bị ẩn/từ chối.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-07 — SLA timeline report

- **Yêu cầu:** Báo cáo warning, breach, pause/resume, escalation và tỷ lệ theo Severity/SLA Definition.
- **Actor:** Team Lead, Leadership Viewer.
- **Validation:** Nguồn là Ticket SLA snapshot/events.
- **Liên quan:** REP-BR-04; `TSS_TicketSLAEvents`.
- **Nghiệm thu — Suy ra:** Timeline giữ đúng event time/timezone và không thay đổi khi definition được publish version mới.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-08 — Export

- **Yêu cầu:** Xuất dữ liệu đã lọc ra CSV/Excel; PDF dùng print-friendly view hoặc Power Automate; áp row limit.
- **Actor:** Team Lead, PM, Leadership Viewer.
- **Validation:** Cần `report.export`; cùng Data Scope/filter; vượt ngưỡng phải thu hẹp hoặc background report.
- **Liên quan:** REP-BR-01, REP-BR-06, REP-FL-05.
- **Nghiệm thu — Suy ra:** Confirm hiển thị row count và scope; file không chứa dữ liệu ngoài quyền.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-09 — Saved View

- **Yêu cầu:** Lưu view cá nhân và chia sẻ theo Permission Set/Data Scope.
- **Actor:** Mọi người dùng được cấp quyền.
- **Validation:** Tên không trùng theo owner; chỉ owner sửa view cá nhân; share cần permission.
- **Liên quan:** REP-BR-09, REP-FL-05; `TSS_ReportSavedViews`.
- **Nghiệm thu — Suy ra:** Mở lại view phục hồi FilterJson đã sanitize và vẫn áp quyền hiện tại.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-FR-10 — Tối ưu query

- **Yêu cầu:** Default 30 ngày, indexed filters, pagination; dữ liệu lớn dùng Summary List/Power BI.
- **Actor:** System.
- **Validation:** Không full client aggregation vượt ngưỡng; select tối thiểu, tránh lookup/user expansion sâu.
- **Liên quan:** REP-BR-02, REP-BR-08; `TSS_ReportSummary`.
- **Nghiệm thu — Suy ra:** Query plan sử dụng index/pagination và không tải toàn list lên client.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

### 12.3. Business Rules

| ID | Tên | Quy tắc |
| --- | --- | --- |
| REP-BR-01 | Data Scope Enforcement | KPI, list và export chỉ dùng dữ liệu người dùng được phép xem. |
| REP-BR-02 | Default Date Range | Mặc định 30 ngày gần nhất hoặc kỳ hiện tại; người dùng chủ động mở rộng. |
| REP-BR-03 | Open Ticket Definition | Open là chưa Closed/Cancelled/Soft Deleted. |
| REP-BR-04 | SLA Source | SLA KPI lấy từ Ticket SLA snapshot/events, không tính lại từ definition hiện tại. |
| REP-BR-05 | Drilldown Consistency | Drill-down giữ cùng filter và timezone với KPI nguồn. |
| REP-BR-06 | Export Limit | Vượt ngưỡng phải thu hẹp filter hoặc chạy background report. |
| REP-BR-07 | Time Zone | Ngày giờ hiển thị theo timezone tenant/user đã thống nhất. |
| REP-BR-08 | No Full Scan | Không tải toàn list lên client để tổng hợp khi vượt ngưỡng. |
| REP-BR-09 | Saved View Ownership | View cá nhân chỉ owner sửa; view chia sẻ cần permission. |

**Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

### 12.4. Business Flows

| ID | Actor | Trigger và luồng chính | Ngoại lệ/Kết quả |
| --- | --- | --- | --- |
| REP-FL-01 | Team Lead, Leadership Viewer | Mở Dashboard → default 30 ngày/scope → KPI/SLA Risk/workload → refresh | Widget lỗi: local retry; no data: KPI 0/empty |
| REP-FL-02 | Người dùng được cấp quyền | Chọn filter → Apply → chọn KPI → Ticket list/detail | Time quá lớn: thu hẹp/background; detail ngoài quyền: chặn theo policy |
| REP-FL-03 | Team Lead, Điều phối HTKT | Chọn kỳ/team → query Ticket/Activity → tính/sort workload → drill-down engineer | Duration thiếu: N/A; data lớn: summary/background |
| REP-FL-04 | PM, Leadership Viewer | Chọn Customer/Project/Severity → KPI → top type/root cause → drill-down/export | Project ngoài scope: ẩn/chặn; SLA thiếu: Not Configured |
| REP-FL-05 | Người dùng được cấp quyền | Chọn Export/Save View → format/name/share → validate → tạo file/lưu FilterJson | Row limit/tên trùng: chặn và hướng dẫn xử lý |

**Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

### 12.5. Data Contract

| List.Field | Type | Required | Unique | Indexed | Ý nghĩa |
| --- | --- | --- | --- | --- | --- |
| `TSS_ReportSavedViews.ViewName` | Text | Yes | No | Yes | Tên view |
| `TSS_ReportSavedViews.Owner` | User | Yes | No | Yes | Owner |
| `TSS_ReportSavedViews.ReportType` | Choice | Yes | No | Yes | Dashboard/Workload/Customer/SLA |
| `TSS_ReportSavedViews.FilterJson` | Multiple lines | Yes | No | No | Bộ lọc |
| `TSS_ReportSavedViews.SharedScope` | Text | No | No | Yes | PermissionSet/DataScope |
| `TSS_Tickets.Status` | Choice | Yes | No | Yes | KPI status |
| `TSS_Tickets.Severity` | Choice | Yes | No | Yes | Severity |
| `TSS_Tickets.ProjectCode` | Text | Yes | No | Yes | Project filter |
| `TSS_Tickets.CustomerCode` | Text | Yes | No | Yes | Customer filter |
| `TSS_Tickets.AssignedTeamId` | Lookup | No | No | Yes | Team workload |
| `TSS_Tickets.PrimaryAssignee` | User | No | No | Yes | Engineer workload |
| `TSS_Tickets.Created` | DateTime | Yes | No | Yes | Kỳ báo cáo |
| `TSS_Tickets.ClosedAt` | DateTime | No | No | Yes | Closed trong kỳ |
| `TSS_TicketSLA.SlaStatus` | Choice | No | No | Yes | On Track/At Risk/Breached/Met |
| `TSS_TicketSLA.ResponseMinutesActual` | Number | No | No | No | Response KPI |
| `TSS_TicketSLA.ResolutionMinutesActual` | Number | No | No | No | Resolution KPI |
| `TSS_TicketActivities.ActivityType` | Choice | Yes | No | Yes | Worklog/Escalation |
| `TSS_TicketActivities.DurationMinutes` | Number | No | No | No | Workload duration |
| `TSS_ReportSummary.PeriodKey` | Text | Yes | No | Yes | Summary theo ngày/tháng |
| `TSS_ReportSummary.MetricJson` | Multiple lines | Yes | No | No | KPI pre-aggregated |

**Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

### 12.6. Screen Contracts

#### REP-SC-01 — Operations Dashboard

- **Route:** `TSS > Dashboard > Operations`.
- **Actor:** Team Lead, Leadership Viewer theo Data Scope.
- **UI:** KPI cards, SLA Risk, Workload summary, Customer/Project và Saved Views; mỗi widget có loading/empty/error/retry độc lập.
- **Responsive:** Desktop sidebar/bảng; mobile card/list thu gọn và action Lưu bộ lọc.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-SC-02 — Filter và báo cáo chi tiết

- **Input:** Time range, scope, Project, Team, Severity, Status, SLA Status và dimension.
- **Action:** Apply, Drill-down, Save View hoặc Export.
- **Validation:** Time range/row limit/permission; giữ filter/timezone khi điều hướng.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

#### REP-SC-03 — Xác nhận export

- **UI:** Confirm dialog desktop/mobile hiển thị row count và nhắc file chỉ chứa Data Scope hiện tại.
- **Action:** Hủy hoặc Export; vượt ngưỡng chuyển sang thu hẹp filter/background report.
- **Nguồn:** `7.20260728-FL_SRS-REP-v2.0.md`

<a id="unified-data-model"></a>

## 13. Mô hình dữ liệu hợp nhất

### 13.1. Entity catalog

| Entity/List | Owner | Khóa/quan hệ chính | Hành vi lịch sử | Module sử dụng |
| --- | --- | --- | --- | --- |
| `TSS_Employees` | ADM | EmployeeKey/Email; nguồn HRM | Snapshot + deactivate, không cập nhật HRM | ADM, TKT, REP |
| `TSS_SupportTeams` | ADM | TeamCode | Soft delete/deactivate | ADM, MDM, TKT, REP |
| `TSS_TeamMembers` | ADM | TeamId + EmployeeId + MemberRole | Membership có hiệu lực/audit | ADM, TKT |
| `TSS_TeamScopes` | ADM | TeamId + ScopeType/Value + Priority | Effective dates, audit | ADM, TKT |
| `TSS_PermissionActions` | ADM | ActionCode | Catalog có kiểm soát | Tất cả module |
| `TSS_PermissionSets` | ADM | PermissionSetCode + Version | Publish/version | Tất cả module |
| `TSS_PermissionAssignments` | ADM | PrincipalKey + PermissionSet + Scope | Deactivate/audit | Tất cả module |
| `TSS_Customers` | MDM | CustomerCode | Inactive, không tái sử dụng code | MDM, INT, TKT, REP |
| `TSS_Projects` | MDM | ProjectCode → Customer/SLA/Team | Draft/Active/Expired/Inactive | MDM, SLA, INT, TKT, REP |
| `TSS_Devices` | MDM | DeviceCode/SN → Project | Active/Replaced/Inactive | MDM, INT, TKT |
| `TSS_DeviceReplacements` | MDM | OldDevice/NewSerial → Ticket/RMA | Append-only lineage | MDM, TKT |
| `TSS_SLADefinitions` | SLA | SlaCode + Version → Calendar | Draft/Published/Archived; Published immutable | SLA, MDM, TKT, REP |
| `TSS_SLAWarnings` | SLA | SLA/threshold/action | Versioned cùng policy | SLA |
| `TSS_BusinessCalendars` | SLA | CalendarId/TimeZoneId | Version/snapshot khi áp dụng | SLA, TKT |
| `TSS_BusinessCalendarDays` | SLA | CalendarId + Date | Lịch ngoại lệ | SLA |
| `TSS_ProjectSLAMappings` | SLA | Project + Severity + Priority/effective | Không đổi snapshot Ticket cũ | SLA, TKT |
| `TSS_TicketSLA` | SLA | Một record/Ticket | Snapshot deadline/status | SLA, TKT, REP |
| `TSS_TicketSLAEvents` | SLA | Ticket + EventType + time/key | Append-only/idempotent | SLA, TKT, REP |
| `TSS_FormTemplates` | FRM | TemplateCode + Version + Action/Scope | Draft/Published/Archived | FRM, TKT |
| `TSS_FormFields` | FRM | TemplateVersion + FieldCode | Khóa theo version | FRM, TKT |
| `TSS_FormResponses` | FRM | Ticket + TemplateCodeVersion | Immutable history | FRM, TKT, REP |
| `TSS_EmailTemplates` | FRM | Type + Scope + Version | Published/Archived | FRM, INT, TKT, SLA |
| `TSS_Tickets` | TKT | TicketCode | Snapshot, soft delete only | TKT, SLA, INT, REP |
| `TSS_TicketActivities` | TKT | TicketId + event identity | Append-only | TKT, REP |
| `TSS_TicketParticipants` | TKT | Ticket + principal + role | Lịch sử assignment/participation | TKT, ADM |
| `TSS_IntakeRequests` | INT | IntakeCode, SourceMessageId, ContentHash | Source immutable; state conclusion | INT, TKT |
| `TSS_IntakeAttachments` | INT | IntakeId + FileUrl | File ở Document Library | INT, TKT |
| `TSS_NotificationLogs` | Integration | EntityKey + channel + idempotency key | Append/retry status | INT, SLA, TKT |
| `TSS_IntegrationLogs` | Integration | CorrelationId | Append/retry status | INT, SLA |
| `TSS_AuditLogs` | System | Entity + action + actor + time | Append-only | Tất cả module |
| `TSS_ReportSavedViews` | REP | Owner + ViewName | Owner/share permission | REP |
| `TSS_ReportSummary` | REP | PeriodKey + metric dimension | Pre-aggregated/rebuildable | REP |

### 13.2. Quan hệ nghiệp vụ

```text
HRM Employee
  -> TSS Employee
    -> Support Team Membership
      -> Routing Scope / Permission Assignment

Customer
  -> Project
    -> SLA Mapping
    -> Device
      -> Device Replacement

Intake
  -> Confirmed Ticket
    -> Ticket Participants
    -> Ticket Activities / Worklogs
    -> Ticket SLA Snapshot
      -> SLA Events
    -> Form Responses
    -> Notifications / Audit

Ticket + SLA + Activity
  -> Dashboard / Reports / Export
```

### 13.3. Quy tắc dữ liệu chung

- Business key active phải được validate unique ở service/repository: TicketCode, CustomerCode, ProjectCode, SlaCode/Version, TemplateCode/Version và SerialNumberNormalized.
- Reference được validate lại tại thời điểm ghi, không chỉ khi mở UI.
- Ticket lưu lookup ID và denormalized snapshot cần cho lịch sử/report.
- Event, Activity, Audit, Notification và Integration Log theo append-only; correction tạo event mới.
- Master data đã được tham chiếu dùng inactive/expired/archived/replaced thay vì physical delete.
- File nằm trong Document Library; list item chỉ lưu URL/metadata.
- Các field dùng filter/routing/dedupe/scheduled job phải được index trước production.
- Schema SharePoint có version và migration/deployment documentation.

**Nguồn:** Data Definition của bảy Feature Level SRS và `0.20260728-SL_SRS-TSS-v2.0.md`.

<a id="non-functional-requirements"></a>

## 14. Yêu cầu phi chức năng

### 14.1. Hiệu năng

- Danh sách Ticket tải trong `≤ 5 giây` với filter mặc định và tối thiểu `50 người dùng đồng thời`.
- List tăng nhanh MUST có indexed columns, select tối thiểu và pagination; không full scan.
- Dashboard mặc định giới hạn `30 ngày` hoặc kỳ hiện tại; dữ liệu lớn dùng Summary List/Power BI.
- Không expand lookup/user sâu trong query lớn; lưu snapshot/denormalized field cần cho report.
- Một request/widget lỗi không làm treo toàn bộ WebPart.

### 14.2. Bảo mật

- Người dùng đăng nhập Microsoft 365 và có quyền truy cập TSS Site.
- RBAC kiểm soát action và Data Scope; mọi action ghi check permission tại service layer.
- Không lưu token/secret trong SharePoint Lists hoặc bundle SPFx.
- Không ghi dữ liệu nhạy cảm vào console/notification log.
- Không dùng item-level permission đại trà; direct access ngoài app bị giới hạn bằng SharePoint/site governance.

### 14.3. Tính nhất quán và toàn vẹn

- HRM là source of truth cho nhân sự; TSS chỉ lưu snapshot và phân bổ.
- Business key active có uniqueness/validation.
- Ticket lưu snapshot Customer/Project/SLA/Device.
- Không Close khi thiếu Resolution Summary hoặc Dynamic Form required.
- Thay đổi quan trọng ghi AuditLogs với actor, time, action, entity và before/after phù hợp.

### 14.4. Khả năng sử dụng và Teams

- WebPart ổn định trên SharePoint Page và Teams desktop; responsive cơ bản trên mobile/tablet.
- My Tickets, Team Queue, Intake Queue và SLA Risk truy cập trong tối đa ba bước.
- Critical, At Risk, Breached và Unassigned hiển thị nổi bật.
- Action có loading/success/error rõ ràng và giữ form data khi lỗi tạm thời.
- Thông báo lỗi ngắn gọn, không hiển thị stack trace.

### 14.5. Độ tin cậy và tính sẵn sàng

- Chức năng chính khả dụng khi SharePoint Online hoạt động bình thường.
- Widget/query lỗi không làm hỏng toàn trang; có retry.
- Flow nền idempotent, có retry/log; notification lỗi không rollback Ticket.
- Ghi nhiều list có compensation/idempotency để tránh record một phần.

### 14.6. Tích hợp

- SPFx không chạy background; Email Intake, scheduled SLA và background report dùng Power Automate/Graph/Azure Function.
- Mỗi integration có timeout, correlation ID và retry phù hợp.
- Không tự đọc private Teams chat trong MVP; Chat Intake do người dùng submit hoặc có giải pháp được phê duyệt riêng.
- HRM read-only và phải xử lý nguồn không khả dụng tạm thời.

### 14.7. Logging và monitoring

- Audit Ticket, assignment, status, SLA, approval, RBAC, template và master data.
- Notification/Integration Log lưu correlation, channel, status, retry count và lỗi rút gọn.
- Production không console log nội dung khách hàng hoặc token.
- Scheduled Flow failure thông báo quản trị và hỗ trợ chạy lại theo batch.

### 14.8. Khả năng bảo trì và mở rộng

- Tách UI, data service, RBAC evaluator, SLA engine, form renderer, notification service và report query.
- List name, endpoint, Permission Action, state transition, SLA và template không hard-code trong component.
- Unit test SLA calculator, routing, RBAC, template resolver/validation và Intake-to-Ticket mapping.
- Tuân thủ SPFx/React/TypeScript convention, ESLint, typed model và error boundary.
- Thay đổi SharePoint schema có version, migration script và tài liệu triển khai.

**Nguồn:** `0.20260728-SL_SRS-TSS-v2.0.md`

<a id="traceability"></a>

## 15. Truy vết và bản đồ nguồn

### 15.1. Quy ước Task Type

| Mã | Ý nghĩa |
| --- | --- |
| UI | User Interface |
| BL | Business Logic/Service |
| SP | SharePoint/Graph Data Service |
| INT | Integration/Power Automate |
| UT | Unit Test |

### 15.2. Ma trận truy vết ADM

| FR | BR | Flow | Entity | Screen | Task Type | Nguồn |
| --- | --- | --- | --- | --- | --- | --- |
| ADM-FR-01 | ADM-BR-01, ADM-BR-02 | ADM-FL-01 | `TSS_Employees` | ADM-SC-01 | UI, SP | ADM SRS |
| ADM-FR-02 | ADM-BR-01, ADM-BR-02, ADM-BR-05 | ADM-FL-01 | `TSS_Employees` | ADM-SC-01 | UI, BL | ADM SRS |
| ADM-FR-03 | ADM-BR-03, ADM-BR-05 | ADM-FL-02 | `TSS_SupportTeams` | ADM-SC-01, ADM-SC-02 | UI, SP | ADM SRS |
| ADM-FR-04 | ADM-BR-03, ADM-BR-04 | ADM-FL-02 | `TSS_TeamMembers` | ADM-SC-02 | UI, BL | ADM SRS |
| ADM-FR-05 | ADM-BR-06 | ADM-FL-03 | `TSS_TeamScopes` | ADM-SC-02 | UI, SP | ADM SRS |
| ADM-FR-06 | ADM-BR-06 | ADM-FL-03 | `TSS_TeamScopes`, `TSS_Tickets` | TKT-SC-02 | BL, UT | ADM SRS |
| ADM-FR-07 | ADM-BR-07, ADM-BR-08, ADM-BR-09 | ADM-FL-04 | Permission catalogs/assignments | ADM-SC-01 | UI, SP | ADM SRS |
| ADM-FR-08 | ADM-BR-07, ADM-BR-08 | ADM-FL-05 | `TSS_PermissionAssignments` | ADM-SC-01 | BL, UT | ADM SRS |
| ADM-FR-09 | ADM-BR-07, ADM-BR-08 | ADM-FL-05 | Permission catalogs/assignments | ADM-SC-01 | UI, BL | ADM SRS |
| ADM-FR-10 | ADM-BR-09 | ADM-FL-01–ADM-FL-04 | `TSS_AuditLogs` | — | SP, BL | ADM SRS |

### 15.3. Ma trận truy vết MDM

| FR | BR | Flow | Entity | Screen | Task Type | Nguồn |
| --- | --- | --- | --- | --- | --- | --- |
| MDM-FR-01 | MDM-BR-01 | MDM-FL-01 | `TSS_Customers` | MDM-SC-01 | UI, SP | MDM SRS |
| MDM-FR-02 | MDM-BR-01 | MDM-FL-01 | `TSS_Customers` | MDM-SC-01 | UI, BL | MDM SRS |
| MDM-FR-03 | MDM-BR-02, MDM-BR-03, MDM-BR-04 | MDM-FL-02 | `TSS_Projects` | MDM-SC-02 | UI, SP | MDM SRS |
| MDM-FR-04 | MDM-BR-04 | MDM-FL-02 | `TSS_Projects` | MDM-SC-02 | BL, UT | MDM SRS |
| MDM-FR-05 | MDM-BR-05, MDM-BR-06 | MDM-FL-03 | `TSS_Devices` | MDM-SC-01 | UI, SP | MDM SRS |
| MDM-FR-06 | MDM-BR-05, MDM-BR-06 | MDM-FL-04 | `TSS_Devices` | TKT-SC-02, INT-SC-02 | UI, BL | MDM SRS |
| MDM-FR-07 | MDM-BR-05, MDM-BR-07 | MDM-FL-05 | `TSS_DeviceReplacements` | MDM-SC-03 | UI, SP | MDM SRS |
| MDM-FR-08 | MDM-BR-09 | — | Customer/Project/Device | MDM-SC-01 | UI, BL | MDM SRS |
| MDM-FR-09 | MDM-BR-08 | — | Customer/Project/Device | — | BL, SP | MDM SRS |
| MDM-FR-10 | MDM-BR-07, MDM-BR-08 | MDM-FL-01–MDM-FL-05 | `TSS_AuditLogs` | — | SP, BL | MDM SRS |

### 15.4. Ma trận truy vết SLA

| FR | BR | Flow | Entity | Screen | Task Type | Nguồn |
| --- | --- | --- | --- | --- | --- | --- |
| SLA-FR-01 | SLA-BR-02, SLA-BR-04 | SLA-FL-01 | `TSS_SLADefinitions` | SLA-SC-02 | UI, SP | SLA SRS |
| SLA-FR-02 | SLA-BR-08 | SLA-FL-01, SLA-FL-05 | `TSS_SLAWarnings` | SLA-SC-02 | UI, BL | SLA SRS |
| SLA-FR-03 | SLA-BR-04 | SLA-FL-01 | Business Calendar lists | SLA-SC-01 | UI, SP | SLA SRS |
| SLA-FR-04 | SLA-BR-02, SLA-BR-03, SLA-BR-09 | SLA-FL-01 | `TSS_SLADefinitions`, `TSS_TicketSLA` | SLA-SC-02 | BL, UT | SLA SRS |
| SLA-FR-05 | SLA-BR-01, SLA-BR-02 | SLA-FL-02 | `TSS_ProjectSLAMappings` | SLA-SC-01 | BL, UT | SLA SRS |
| SLA-FR-06 | SLA-BR-03, SLA-BR-04, SLA-BR-07 | SLA-FL-03 | `TSS_TicketSLA` | TKT-SC-02 | BL, UT | SLA SRS |
| SLA-FR-07 | SLA-BR-05, SLA-BR-07 | SLA-FL-03 | `TSS_TicketSLAEvents` | TKT-SC-02 | BL, SP | SLA SRS |
| SLA-FR-08 | SLA-BR-06 | SLA-FL-04 | Ticket SLA/Event | TKT-SC-02 | UI, BL | SLA SRS |
| SLA-FR-09 | SLA-BR-08 | SLA-FL-05 | Notification/Integration Log | — | INT, SP | SLA SRS |
| SLA-FR-10 | SLA-BR-09 | SLA-FL-03, SLA-FL-04 | Ticket SLA/Event | SLA-SC-03 | UI, BL | SLA SRS |

### 15.5. Ma trận truy vết FRM

| FR | BR | Flow | Entity | Screen | Task Type | Nguồn |
| --- | --- | --- | --- | --- | --- | --- |
| FRM-FR-01 | FRM-BR-02, FRM-BR-09 | FRM-FL-01 | `TSS_FormTemplates` | FRM-SC-01 | UI, SP | FRM SRS |
| FRM-FR-02 | FRM-BR-04, FRM-BR-05 | FRM-FL-02 | `TSS_FormFields` | FRM-SC-02 | UI, BL | FRM SRS |
| FRM-FR-03 | FRM-BR-01, FRM-BR-04 | FRM-FL-02 | `TSS_FormFields` | FRM-SC-02 | UI, UT | FRM SRS |
| FRM-FR-04 | FRM-BR-02, FRM-BR-03 | FRM-FL-03, FRM-FL-04 | `TSS_FormTemplates` | FRM-SC-03 | BL, UT | FRM SRS |
| FRM-FR-05 | FRM-BR-05 | FRM-FL-04 | Form Template/Fields | TKT-SC-02 | UI, BL | FRM SRS |
| FRM-FR-06 | FRM-BR-06 | FRM-FL-04 | `TSS_FormResponses` | TKT-SC-02 | SP, BL | FRM SRS |
| FRM-FR-07 | FRM-BR-06, FRM-BR-09 | FRM-FL-03 | Template/Response | FRM-SC-03 | BL, SP | FRM SRS |
| FRM-FR-08 | FRM-BR-01, FRM-BR-07, FRM-BR-08 | FRM-FL-05 | `TSS_EmailTemplates` | FRM-SC-01 | UI, SP | FRM SRS |
| FRM-FR-09 | FRM-BR-03, FRM-BR-07 | FRM-FL-03, FRM-FL-05 | Form/Email Templates | FRM-SC-01, FRM-SC-02 | UI, BL | FRM SRS |
| FRM-FR-10 | FRM-BR-01, FRM-BR-08, FRM-BR-09 | FRM-FL-01–FRM-FL-05 | Templates, `TSS_AuditLogs` | FRM-SC-03 | BL, SP | FRM SRS |

### 15.6. Ma trận truy vết TKT

| FR | BR | Flow | Entity | Screen | Task Type | Nguồn |
| --- | --- | --- | --- | --- | --- | --- |
| TKT-FR-01 | TKT-BR-02 | TKT-FL-01 | `TSS_Tickets` | TKT-SC-02 | UI, SP | TKT SRS |
| TKT-FR-02 | TKT-BR-01 | TKT-FL-01 | Ticket/Ticket SLA | TKT-SC-02 | BL, UT | TKT SRS |
| TKT-FR-03 | TKT-BR-02 | TKT-FL-02 | Ticket + MDM/ADM/SLA | TKT-SC-02 | UI, BL | TKT SRS |
| TKT-FR-04 | TKT-BR-04 | TKT-FL-02 | Participant/Activity | TKT-SC-02 | UI, SP | TKT SRS |
| TKT-FR-05 | TKT-BR-03, TKT-BR-04, TKT-BR-06 | TKT-FL-01–TKT-FL-05 | Ticket/Activity | TKT-SC-02 | UI, BL | TKT SRS |
| TKT-FR-06 | TKT-BR-07 | TKT-FL-03 | `TSS_TicketActivities` | TKT-SC-02 | UI, SP | TKT SRS |
| TKT-FR-07 | TKT-BR-08 | TKT-FL-03 | Ticket SLA/Event | TKT-SC-02 | BL, SP | TKT SRS |
| TKT-FR-08 | TKT-BR-05, TKT-BR-06 | TKT-FL-04 | Ticket/Form Response | TKT-SC-02, TKT-SC-03 | UI, BL | TKT SRS |
| TKT-FR-09 | TKT-BR-03, TKT-BR-09 | TKT-FL-05 | Ticket/Activity | TKT-SC-02 | UI, BL | TKT SRS |
| TKT-FR-10 | TKT-BR-09 | — | `TSS_Tickets` | TKT-SC-01 | UI, SP | TKT SRS |

### 15.7. Ma trận truy vết INT

| FR | BR | Flow | Entity | Screen | Task Type | Nguồn |
| --- | --- | --- | --- | --- | --- | --- |
| INT-FR-01 | INT-BR-02, INT-BR-06, INT-BR-08, INT-BR-09 | INT-FL-01 | Intake/Attachment/Integration Log | INT-SC-01 | INT, SP | INT SRS |
| INT-FR-02 | INT-BR-01, INT-BR-06 | INT-FL-02 | `TSS_IntakeRequests` | INT-SC-01 | UI, SP | INT SRS |
| INT-FR-03 | INT-BR-01 | INT-FL-03, INT-FL-04 | `TSS_IntakeRequests` | INT-SC-01 | UI, SP | INT SRS |
| INT-FR-04 | INT-BR-04 | INT-FL-03 | Intake + MDM | INT-SC-02 | BL, UT | INT SRS |
| INT-FR-05 | INT-BR-01, INT-BR-05, INT-BR-09 | INT-FL-03 | Intake/Ticket | INT-SC-02 | UI, BL | INT SRS |
| INT-FR-06 | INT-BR-07 | INT-FL-04 | `TSS_IntakeRequests` | INT-SC-03 | UI, BL | INT SRS |
| INT-FR-07 | INT-BR-02, INT-BR-09 | INT-FL-01 | Intake/Integration Log | — | BL, UT | INT SRS |
| INT-FR-08 | INT-BR-03, INT-BR-09 | INT-FL-05 | Email Template/Notification Log | INT-SC-02 | INT, SP | INT SRS |
| INT-FR-09 | INT-BR-08 | INT-FL-01, INT-FL-03 | `TSS_IntakeAttachments` | INT-SC-02 | SP, BL | INT SRS |
| INT-FR-10 | INT-BR-09 | INT-FL-01, INT-FL-05 | Notification/Integration Log | INT-SC-02 | UI, SP | INT SRS |

### 15.8. Ma trận truy vết REP

| FR | BR | Flow | Entity | Screen | Task Type | Nguồn |
| --- | --- | --- | --- | --- | --- | --- |
| REP-FR-01 | REP-BR-01, REP-BR-02, REP-BR-03 | REP-FL-01 | Ticket/Ticket SLA | REP-SC-01 | UI, BL | REP SRS |
| REP-FR-02 | REP-BR-01, REP-BR-02, REP-BR-07 | REP-FL-02 | Ticket dimensions | REP-SC-02 | UI, BL | REP SRS |
| REP-FR-03 | REP-BR-01, REP-BR-05 | REP-FL-02 | `TSS_Tickets` | REP-SC-01, REP-SC-02 | UI, SP | REP SRS |
| REP-FR-04 | REP-BR-04 | REP-FL-01, REP-FL-02 | Ticket SLA | REP-SC-01 | UI, SP | REP SRS |
| REP-FR-05 | REP-BR-08 | REP-FL-03 | Ticket/Activity | REP-SC-02 | UI, BL | REP SRS |
| REP-FR-06 | REP-BR-01, REP-BR-04 | REP-FL-04 | Ticket/SLA/Form Summary | REP-SC-02 | UI, BL | REP SRS |
| REP-FR-07 | REP-BR-04, REP-BR-07 | REP-FL-04 | `TSS_TicketSLAEvents` | REP-SC-02 | UI, BL | REP SRS |
| REP-FR-08 | REP-BR-01, REP-BR-06 | REP-FL-05 | Report query/export | REP-SC-03 | UI, SP | REP SRS |
| REP-FR-09 | REP-BR-09 | REP-FL-05 | `TSS_ReportSavedViews` | REP-SC-01, REP-SC-02 | UI, SP | REP SRS |
| REP-FR-10 | REP-BR-02, REP-BR-08 | REP-FL-01–REP-FL-05 | Indexed source/Summary | — | BL, UT | REP SRS |

### 15.9. Bản đồ phụ thuộc module

| Module cung cấp | Module sử dụng | Hợp đồng |
| --- | --- | --- |
| ADM | Tất cả | Permission Action, Data Scope, Support Team, routing |
| MDM | SLA, INT, TKT, REP | Customer, Project, Device, Serial Number, service period |
| SLA | TKT, REP | SLA mapping, deadline snapshot, status và event |
| FRM | INT, TKT, SLA | Dynamic Form, Form Response và notification template |
| INT | TKT | Intake đã xác nhận, source/attachment và mapping |
| TKT | SLA, REP | Ticket lifecycle, assignment, Worklog, milestone |
| REP | Người dùng/điều hành | KPI, drill-down, export và Saved View đã áp scope |

### 15.10. Bản đồ tên nguồn

| Tên rút gọn | File chuẩn |
| --- | --- |
| System SRS | `0.20260728-SL_SRS-TSS-v2.0.md` |
| ADM SRS | `1.20260728-FL_SRS-ADM-v2.0.md` |
| MDM SRS | `2.20260728-FL_SRS-MDM-v2.0.md` |
| SLA SRS | `3.20260728-FL_SRS-SLA-v2.0.md` |
| TKT SRS | `4.20260728-FL_SRS-TKT-v2.0.md` |
| INT SRS | `5.20260728-FL_SRS-INT-v2.0.md` |
| FRM SRS | `6.20260728-FL_SRS-FRM-v2.0.md` |
| REP SRS | `7.20260728-FL_SRS-REP-v2.0.md` |

### 15.11. Xung đột nguồn

Không phát hiện xung đột nguồn trong phạm vi đối chiếu tám SRS v2.0. Feature Level SRS được dùng để làm rõ yêu cầu cấp hệ thống trong phạm vi module, không thay đổi ranh giới hệ thống.

### 15.12. Tham chiếu chưa phân giải

Không phát hiện tham chiếu FR/BR/Flow chưa phân giải trong phạm vi inventory 70 FR, 63 BR và 35 Flow.
