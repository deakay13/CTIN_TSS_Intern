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
