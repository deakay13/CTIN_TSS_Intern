# CTIN Ticket Support System (TSS/TMS) — SRS v2.0 hợp nhất cho AI

**Phiên bản tài liệu:** 2.0

**Ngày tổng hợp:** 2026-07-28

**Mục đích:** Nguồn ngữ cảnh chuẩn cho AI hỗ trợ phát triển và review code theo yêu cầu mục tiêu của TSS/TMS.

<a id="ai-reading-guide"></a>

## 0. Hướng dẫn đọc dành cho AI

Tài liệu này là bản hợp nhất đã biên tập từ tám SRS v2.0. Khi phân tích hoặc sinh code:

1. Xem phần Ngữ cảnh nhanh, Kiến trúc, Actor/RBAC và Vòng đời là nền chung.
2. Tra cứu hành vi chi tiết theo mã `FR`, ràng buộc theo mã `BR` và kịch bản theo mã `FL`.
3. Không suy ra rằng source code hiện tại đã triển khai đầy đủ tài liệu này.
4. `MUST` là yêu cầu bắt buộc; `SHOULD` là khuyến nghị mạnh; `MAY` là tùy chọn được phép.
5. Nội dung gắn nhãn `Suy ra` là điều kiện nghiệm thu được tổng hợp từ requirement/rule/flow, không phải yêu cầu mới.
6. SRS cấp hệ thống chi phối phạm vi, kiến trúc, interface và NFR; SRS cấp feature chi phối hành vi chi tiết trong module.
7. Khi hai nguồn mâu thuẫn, không tự chọn âm thầm; kiểm tra mục Xung đột nguồn.

### 0.1. Nguồn chuẩn

Thư mục nguồn: `C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS`

| Mức | Mã | Tài liệu nguồn | Phạm vi |
| --- | --- | --- | --- |
| System | TSS | `0.20260728-SL_SRS-TSS-v2.0.md` | Phạm vi, kiến trúc, actor, interface, NFR |
| Feature | ADM | `1.20260728-FL_SRS-ADM-v2.0.md` | Quản trị, nhóm hỗ trợ, routing, RBAC |
| Feature | MDM | `2.20260728-FL_SRS-MDM-v2.0.md` | Customer, Project, Device, Serial Number |
| Feature | SLA | `3.20260728-FL_SRS-SLA-v2.0.md` | SLA Definition, calendar, deadline, event |
| Feature | TKT | `4.20260728-FL_SRS-TKT-v2.0.md` | Vòng đời Ticket và Worklog |
| Feature | INT | `5.20260728-FL_SRS-INT-v2.0.md` | Email/Chat/Hotline Intake |
| Feature | FRM | `6.20260728-FL_SRS-FRM-v2.0.md` | Dynamic Form và notification template |
| Feature | REP | `7.20260728-FL_SRS-REP-v2.0.md` | Dashboard, KPI, báo cáo và export |

Metadata chuyển đổi Excel, merged-cell mapping, tọa độ ô và dòng trống không phải nội dung chuẩn.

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

<a id="module-mdm"></a>

## 7. MDM — Customer, Project và Device

<a id="module-sla"></a>

## 8. SLA — Quản lý cam kết dịch vụ

<a id="module-frm"></a>

## 9. FRM — Dynamic Form và Template

<a id="module-tkt"></a>

## 10. TKT — Vòng đời Ticket

<a id="module-int"></a>

## 11. INT — Email, Chat và Hotline Intake

<a id="module-rep"></a>

## 12. REP — Dashboard và Báo cáo

<a id="unified-data-model"></a>

## 13. Mô hình dữ liệu hợp nhất

<a id="non-functional-requirements"></a>

## 14. Yêu cầu phi chức năng

<a id="traceability"></a>

## 15. Truy vết và bản đồ nguồn
