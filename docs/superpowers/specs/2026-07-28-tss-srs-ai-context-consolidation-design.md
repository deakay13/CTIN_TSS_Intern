# Thiết kế hợp nhất SRS TSS v2.0 thành tài liệu ngữ cảnh cho AI

**Ngày:** 2026-07-28

**Trạng thái:** Đã duyệt, chờ lập kế hoạch triển khai

**Tài liệu đầu ra:** `.docs/documents/tss-srs-v2-ai-context.md`

## 1. Mục đích

Tạo một tài liệu Markdown chuẩn duy nhất từ tám tài liệu SRS v2.0 của TSS/TMS. Tài liệu được tối ưu để AI hỗ trợ phát triển và review code, đồng thời vẫn dễ đọc và kiểm toán đối với Developer, Business Analyst và Tester.

Tài liệu hợp nhất chỉ mô tả yêu cầu mục tiêu của TSS/TMS. Tài liệu không trộn lẫn hiện trạng triển khai trong repository, tài liệu reverse-engineered cũ hoặc các nhận định chưa được SRS xác nhận.

## 2. Nguồn chuẩn

Chỉ tám tài liệu sau được xem là nguồn yêu cầu chuẩn:

1. `0.20260728-SL_SRS-TSS-v2.0.md` — SRS cấp hệ thống
2. `1.20260728-FL_SRS-ADM-v2.0.md` — Quản trị và RBAC
3. `2.20260728-FL_SRS-MDM-v2.0.md` — Khách hàng, Dự án và Thiết bị
4. `3.20260728-FL_SRS-SLA-v2.0.md` — Quản lý SLA
5. `4.20260728-FL_SRS-TKT-v2.0.md` — Vòng đời Ticket
6. `5.20260728-FL_SRS-INT-v2.0.md` — Tiếp nhận Email và Chat
7. `6.20260728-FL_SRS-FRM-v2.0.md` — Dynamic Form và Template
8. `7.20260728-FL_SRS-REP-v2.0.md` — Dashboard và Báo cáo

Thư mục chứa tài liệu nguồn:

`C:\Users\ASUS\Documents\company-project\check-xlsx\markdown\TSS`

Metadata của Excel, mô tả merged cell, tọa độ ô, dòng trống và các thành phần phát sinh trong quá trình chuyển đổi sang Markdown không phải là yêu cầu chuẩn và sẽ bị loại bỏ.

## 3. Phương án được chọn

Sử dụng cấu trúc kết hợp theo hướng từ tổng quan đến chi tiết:

- Mở đầu bằng ngữ cảnh hệ thống cô đọng để AI nhanh chóng hiểu dự án.
- Trình bày kiến trúc chung, actor, kiểm soát truy cập, thuật ngữ và vòng đời nghiệp vụ xuyên suốt trước phần chi tiết module.
- Tổ chức yêu cầu chi tiết theo module và giữ nguyên mã định danh ổn định.
- Dùng các record có cấu trúc trong từng module để AI truy xuất chính xác từng yêu cầu.
- Kết thúc bằng mô hình dữ liệu hợp nhất, yêu cầu xuyên suốt và các chỉ mục truy vết.

Phương án này kết hợp ngữ cảnh diễn giải với cấu trúc yêu cầu thân thiện cho máy. Nó tránh được nhược điểm của việc ghép nguyên văn nhiều nhiễu và của catalog phẳng làm mất mạch nghiệp vụ.

## 4. Kiến trúc tài liệu

Tài liệu đầu ra sử dụng các phần cấp cao sau.

### 4.1. Hướng dẫn đọc dành cho AI

- Mục đích và phạm vi tài liệu
- Danh sách nguồn chuẩn
- Quy tắc diễn giải `MUST`, `SHOULD` và `MAY`
- Quy ước mã định danh yêu cầu
- Cách tra cứu theo requirement, rule, flow, entity và screen
- Quy tắc ưu tiên nguồn và xử lý xung đột

### 4.2. Tổng quan nghiệp vụ

- Bài toán hiện tại
- Giải pháp TSS/TMS
- Mục tiêu và giá trị nghiệp vụ
- Tiêu chí thành công
- Phạm vi và ngoài phạm vi
- Các bên liên quan
- Thuật ngữ cốt lõi

### 4.3. Kiến trúc và ranh giới hệ thống

- Ứng dụng SPFx React/TypeScript
- SharePoint Lists và Document Libraries
- Giao diện ứng dụng trên SharePoint và Teams
- Tích hợp HRM theo nguyên tắc chỉ đọc
- Tích hợp Exchange/Graph và Shared Mailbox
- Xử lý nền bằng Power Automate và Azure Function khi phù hợp
- Quyền sở hữu dữ liệu và ranh giới giao tiếp hệ thống
- Ràng buộc MVP và các nội dung ngoài phạm vi

### 4.4. Actor, RBAC và Data Scope

- Actor con người và actor hệ thống
- Trách nhiệm của từng actor
- Permission Action → Permission Set → Assignment → Data Scope
- Các Data Scope: All, Region, Support Team, Project, Customer, Own, Assigned và Participating
- Ma trận role và permission
- Nguyên tắc deny-by-default và điều kiện phải có quyền truy cập SharePoint Site

### 4.5. Vòng đời nghiệp vụ xuyên suốt

Mô tả toàn bộ vòng đời:

Intake → xác nhận → tạo Ticket → triage → phân công → xử lý và ghi Worklog → theo dõi SLA → resolve → phê duyệt → close, reopen, cancel hoặc escalation.

Vòng đời phải chỉ rõ thời điểm tạo snapshot, audit event, notification, SLA event, Dynamic Form và thời điểm kiểm tra permission.

### 4.6. Yêu cầu theo module

Các module xuất hiện theo thứ tự phụ thuộc:

1. ADM — Quản trị và RBAC
2. MDM — Khách hàng, Dự án và Thiết bị
3. SLA — Quản lý SLA
4. FRM — Dynamic Form và Template
5. TKT — Vòng đời Ticket
6. INT — Tiếp nhận Email và Chat
7. REP — Dashboard và Báo cáo

Mỗi module có cùng một cấu trúc:

- Mục đích và phạm vi
- Module phụ thuộc và module sử dụng
- Actor
- Functional Requirements
- Business Rules
- Business Flows
- Data Contract
- Screen Contracts chuyển đổi từ wireframe
- Điều kiện nghiệm thu
- Tham chiếu nguồn

### 4.7. Mô hình dữ liệu hợp nhất

- Danh mục entity và quan hệ
- SharePoint Lists và Document Libraries
- Field bắt buộc, duy nhất và cần index
- Snapshot field và dữ liệu lịch sử
- Dữ liệu event/log theo nguyên tắc append-only
- Quy tắc soft delete và deactivate
- Quyền sở hữu dữ liệu giữa các module

### 4.8. Yêu cầu xuyên suốt

- Hiệu năng
- Bảo mật
- Tính toàn vẹn và nhất quán dữ liệu
- Khả năng sử dụng và hành vi trên Teams
- Độ tin cậy và tính sẵn sàng
- Hành vi tích hợp
- Logging, monitoring và audit
- Khả năng bảo trì và mở rộng

### 4.9. Truy vết và bản đồ nguồn

- FR → BR → Flow → Entity → Screen → Task Type
- Bản đồ phụ thuộc giữa các module
- Bản đồ tài liệu nguồn
- Xung đột nguồn
- Tham chiếu chưa phân giải
- Điều kiện nghiệm thu được suy ra

## 5. Quy tắc chuẩn hóa nội dung

### 5.1. Cấu trúc một yêu cầu

Mỗi Functional Requirement sử dụng cấu trúc sau:

```md
#### TKT-FR-08 — Resolve và Close Ticket

- Yêu cầu: ...
- Actor: ...
- Điều kiện trước: ...
- Business Rules: ...
- Business Flows liên quan: ...
- Data Entities: ...
- Hành vi UI: ...
- Validation và trường hợp lỗi: ...
- Điều kiện nghiệm thu: ...
- Nguồn: ...
```

Trường nào không có bằng chứng trong tài liệu nguồn sẽ bị lược bỏ thay vì tự suy đoán.

### 5.2. Ngôn ngữ và thuật ngữ

- Sử dụng tiếng Việt rõ ràng cho nội dung diễn giải.
- Giữ các thuật ngữ tiếng Anh đã được sử dụng nhất quán như Ticket, SLA, Intake, Worklog, Data Scope, Permission Set và Dynamic Form.
- Giữ nguyên mã định danh, tên list, tên field, giá trị trạng thái và tên tích hợp khi chúng là thành phần chuẩn.
- Mỗi thuật ngữ cốt lõi chỉ được định nghĩa một lần trong glossary và được dùng nhất quán trong toàn tài liệu.

### 5.3. Loại bỏ nội dung trùng

- Mỗi phát biểu mang tính yêu cầu chỉ có một vị trí chuẩn.
- Nội dung lặp sử dụng liên kết nội bộ thay vì sao chép đoạn văn.
- Quy tắc toàn hệ thống nằm trong phần kiến trúc hoặc yêu cầu xuyên suốt.
- Nội dung chi tiết riêng của module vẫn nằm trong module tương ứng.

### 5.4. Thứ tự ưu tiên nguồn và xử lý xung đột

- SRS cấp hệ thống chi phối phạm vi chung, kiến trúc, interface, actor và ràng buộc phi chức năng.
- SRS cấp feature chi phối hành vi chi tiết trong phạm vi module.
- Yêu cầu cấp feature có thể làm rõ yêu cầu cấp hệ thống nhưng không được âm thầm mâu thuẫn với nó.
- Mâu thuẫn thực sự được ghi vào mục `Xung đột nguồn` cùng với cả hai nguồn liên quan.
- Tham chiếu chéo bị thiếu hoặc không hợp lệ được ghi vào mục `Tham chiếu chưa phân giải`.

### 5.5. Nội dung được suy ra

- Không tự bổ sung yêu cầu nghiệp vụ mới.
- Điều kiện nghiệm thu được tổng hợp từ requirement, rule hoặc flow hiện có phải được gắn nhãn `Suy ra`.
- Phần tóm tắt có thể diễn đạt lại nguồn nhưng không được thay đổi ý nghĩa.

## 6. Chuyển wireframe thành Screen Contract

Không sao chép nguyên bảng wireframe. Mỗi wireframe có đủ thông tin sẽ được chuyển thành một Screen Contract có cấu trúc:

- Tên và mục đích màn hình
- Route hoặc vị trí menu nếu nguồn có chỉ định
- Actor và permission được phép truy cập
- Field nhập liệu và field hiển thị
- Action chính và phụ
- Validation
- Trạng thái loading, empty, success và failure có căn cứ từ nguồn
- Điều hướng và trạng thái nghiệp vụ tạo ra sau thao tác
- Requirement, rule, flow và entity liên quan
- Tham chiếu nguồn

Nếu wireframe không cung cấp bằng chứng cho một field hoặc hành vi, nội dung đó sẽ bị lược bỏ. Không tự sáng tác hành vi giao diện.

## 7. Luồng tổng hợp dữ liệu

1. Lập inventory cho từng tài liệu nguồn theo module.
2. Trích xuất mã FR, BR, Flow, actor, entity/field, NFR và wireframe.
3. Loại bỏ thành phần nhiễu do chuyển đổi từ Excel sang Markdown.
4. Chuẩn hóa thuật ngữ và cấu trúc record yêu cầu.
5. Xây dựng quan hệ giữa các module:
   - ADM cung cấp authorization và routing.
   - MDM cung cấp Customer, Project, Device và Serial Number.
   - SLA cung cấp policy, calendar, deadline và event.
   - FRM cung cấp form và notification template theo version.
   - TKT sở hữu vòng đời Ticket trung tâm.
   - INT tạo Intake và chuyển đổi Intake thành Ticket.
   - REP sử dụng Ticket, SLA, Worklog và dữ liệu báo cáo đã giới hạn theo scope.
6. Tạo phần Ngữ cảnh nhanh trước đặc tả đầy đủ.
7. Tạo liên kết nội bộ và chỉ mục truy vết.
8. Chạy kiểm tra độ bao phủ và tính nhất quán.

## 8. Xử lý lỗi và nội dung mơ hồ

- Mã định danh trùng nhưng nội dung khác nhau: ghi vào `Xung đột nguồn`.
- Tham chiếu đến mã không tồn tại: ghi vào `Tham chiếu chưa phân giải`.
- Wireframe không đủ thông tin: chỉ đưa vào các thuộc tính Screen Contract có căn cứ.
- Điều kiện nghiệm thu được suy ra: gắn nhãn `Suy ra`.
- Nội dung nằm ngoài bộ SRS v2.0: loại khỏi tài liệu.
- Câu chữ nguồn có nhiều cách hiểu: giữ cách hiểu hẹp nhất có căn cứ và ghi rõ điểm mơ hồ.
- Tài liệu hoàn chỉnh không được chứa placeholder chưa xử lý.

## 9. Kiểm tra chất lượng

Trước khi bàn giao cần xác minh:

1. Số lượng mã FR, BR và Flow của từng module khớp với inventory nguồn.
2. Mỗi mã được giữ lại đều có heading hoặc anchor ổn định.
3. Mỗi requirement record đều có tham chiếu nguồn.
4. Liên kết nội bộ và tham chiếu chéo hoạt động.
5. Không có định nghĩa trùng mâu thuẫn bị che giấu; mọi trường hợp đều xuất hiện trong `Xung đột nguồn`.
6. Mọi tham chiếu thiếu đều xuất hiện trong `Tham chiếu chưa phân giải`.
7. Mỗi Screen Contract đều truy vết được về wireframe hoặc requirement nguồn.
8. Phần yêu cầu chuẩn không còn metadata phát sinh từ Excel.
9. Hiện trạng source code hoặc tài liệu reverse-engineered cũ không bị đưa vào SRS mục tiêu.
10. Tài liệu hỗ trợ hai cách đọc:
    - Đọc tuần tự từ Ngữ cảnh nhanh đến yêu cầu chi tiết
    - Tra cứu trực tiếp theo requirement, rule, flow, entity hoặc screen

## 10. Tài liệu bàn giao và an toàn repository

Quá trình triển khai sẽ tạo file:

`C:\Users\ASUS\Documents\company-project\ctin-tss\.docs\documents\tss-srs-v2-ai-context.md`

Quá trình tổng hợp không được thay đổi các file không liên quan hoặc đưa ba thay đổi chưa commit hiện có sau đây vào commit:

- `.gitignore`
- `config/package-solution.json`
- `src/webparts/tss/TssWebPart.manifest.json`

Tài liệu cuối cùng phải được kiểm tra như một file Markdown độc lập, phù hợp để AI hỗ trợ triển khai và review code.
