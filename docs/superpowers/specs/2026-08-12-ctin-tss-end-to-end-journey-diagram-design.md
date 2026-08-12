# CTIN-TSS — Thiết kế sơ đồ hành trình nghiệp vụ xuyên suốt

## 1. Mục tiêu

Tạo một sơ đồ tổng quan 16:9 dùng trong thuyết trình cho lãnh đạo và khách hàng. Sơ đồ phải kể được câu chuyện xuyên suốt từ khi phát sinh yêu cầu hỗ trợ đến khi đóng Ticket, đo lường kết quả và cải tiến vận hành.

Sơ đồ mô tả toàn bộ phạm vi nghiệp vụ trong SRS, không biểu diễn trạng thái đã triển khai hay chưa triển khai, không dùng cấu trúc mã nguồn làm cấu trúc thuyết trình.

## 2. Đối tượng và thông điệp chính

- Đối tượng chính: lãnh đạo và khách hàng.
- Thông điệp cần ghi nhớ: CTIN-TSS biến yêu cầu hỗ trợ đa kênh thành một quy trình được chuẩn hóa, có người chịu trách nhiệm, được kiểm soát theo SLA và được đo lường để cải tiến liên tục.
- Thời gian nhận biết câu chuyện chính: khoảng 10 giây khi xem toàn màn hình.
- Ngôn ngữ: tiếng Việt, dùng thuật ngữ nghiệp vụ quen thuộc; mã module được giữ để liên hệ với tài liệu hệ thống.

## 3. Nguồn nội dung chuẩn

Nguồn chuẩn là .docs/documents/tss-srs-v2-ai-context.md, đặc biệt:

- Mục 4: Actor, RBAC và Data Scope.
- Mục 5: Vòng đời nghiệp vụ xuyên suốt.
- Mục 6–12: ADM, MDM, SLA, FRM, TKT, INT và REP.
- Mục 15.9: Bản đồ phụ thuộc module.

README module dưới .docs/features chỉ dùng để kiểm tra phạm vi và mối quan hệ. Cấu hình route và mã nguồn hiện tại không quyết định nội dung của sơ đồ.

## 4. Phương án được chọn

Phương án: Dòng chảy nghiệp vụ kết hợp lớp nền tảng.

Hai phương án không chọn:

- Vòng tròn cải tiến dịch vụ: thể hiện tính liên tục tốt nhưng làm giảm độ rõ của thứ tự nghiệp vụ.
- Swimlane theo vai trò: làm rõ trách nhiệm nhưng quá dày cho một slide tổng quan 16:9 và làm các module bị phân tán.

## 5. Kiến trúc thông tin

### 5.1. Trục hành trình chính

Sơ đồ đọc từ trái sang phải qua sáu chặng:

1. Tiếp nhận đa kênh.
2. Chuẩn hóa yêu cầu — INT.
3. Tạo và phân loại Ticket — TKT.
4. Phân công và xử lý — TKT.
5. Kiểm soát kết quả — TKT.
6. Điều hành và cải tiến — REP.

Ba chặng TKT nằm dưới một nhãn module TKT chung để người xem hiểu đây là một vòng đời thống nhất, không phải ba phân hệ khác nhau.

### 5.2. Lớp kiểm soát xuyên suốt

SLA là một dải nằm phía trên các chặng 3–5. Dải này bắt đầu khi Ticket được tạo và kết thúc khi có kết quả SLA tại thời điểm đóng hoặc kết luận Ticket.

### 5.3. Lớp nền tảng

Ba module nằm thành một hàng phía dưới hành trình:

- ADM: con người, đội ngũ, routing, RBAC, Data Scope và audit.
- MDM: Customer, Project, Device, Serial Number và dữ liệu tham chiếu.
- FRM: Dynamic Form, response theo version và Email Template.

Các đường nối mảnh đi từ lớp nền lên đúng chặng sử dụng năng lực đó. Không nối mọi khối với mọi khối nếu mối quan hệ đã được giải thích bởi nhãn chung.

### 5.4. Vai trò

Một hàng vai trò ngắn nằm phía trên hành trình, căn theo điểm tham gia chính:

Khách hàng → Bộ phận tiếp nhận → Điều phối/Team Lead → Kỹ sư hỗ trợ → Lãnh đạo.

M365 Automation được biểu diễn bằng biểu tượng hệ thống, không phải một swimlane riêng. Biểu tượng xuất hiện tại tiếp nhận email, gửi thông báo, cảnh báo/escalation SLA và retry.

## 6. Nội dung theo chặng

### 6.1. Chặng 1 — Tiếp nhận đa kênh

- Email.
- Chat/Microsoft Teams.
- Hotline.
- Tạo thủ công.

### 6.2. Chặng 2 — INT: Chuẩn hóa yêu cầu

- Intake Queue và chống trùng.
- Gợi ý Customer, Project và Serial; người dùng rà soát và xác nhận.
- Quản lý attachment và giữ nội dung nguồn.
- Confirm, Reject hoặc Duplicate.
- Convert Intake thành Ticket, acknowledgement, integration log và retry.

Nhánh Reject/Duplicate kết thúc tại INT và không đi vào hành trình Ticket chính.

### 6.3. Chặng 3 — TKT: Tạo và phân loại Ticket

- Tạo thủ công hoặc từ Intake đã xác nhận.
- Sinh TicketCode duy nhất và lưu snapshot Customer/Project/SLA/Device.
- Xác nhận Customer, Project, Device/Serial và điều kiện dịch vụ.
- Triage theo Ticket Type, Technology, Severity và Priority.
- Đề xuất Support Team theo routing.

### 6.4. Chặng 4 — TKT: Phân công và xử lý

- Search, My Tickets và Team Queue.
- Assign/reassign Team, Primary Assignee và Collaborator.
- Chuyển trạng thái qua workflow hợp lệ.
- Ghi Worklog, Activity, attachment và link.
- Ghi các mốc First Response, Onsite, Workaround và Resolved.

### 6.5. Chặng 5 — TKT: Kiểm soát kết quả

- Waiting Customer hoặc Approved Hold; Pause/Resume SLA.
- Escalation L1/L2/L3/Lãnh đạo.
- Resolution Summary và Dynamic Closure Form.
- Approve hoặc Reject kết quả xử lý.
- Close, Reopen hoặc Cancel theo quyền và transition rule.

Pause/Resume, Escalation và Reopen được thể hiện bằng vòng lặp ngắn. Cancel là nhánh kết thúc có kiểm soát.

### 6.6. Chặng 6 — REP: Điều hành và cải tiến

- KPI vận hành và bộ lọc.
- Drill-down từ KPI/chart đến Ticket.
- SLA Risk, Overdue và SLA timeline.
- Workload theo team/kỹ sư.
- Báo cáo Customer/Project.
- Export và Saved View.

Một mũi tên nét đứt quay từ REP về lớp cấu hình thể hiện dữ liệu được dùng để cải tiến đội ngũ, routing, SLA và biểu mẫu.

## 7. Nội dung theo module xuyên suốt

### 7.1. ADM — Quản trị và RBAC

- Tra cứu/sync HRM và phân bổ nhân sự vào TSS.
- Support Team, Primary Leader, Member và Backup.
- Routing scope và đề xuất Support Team.
- Permission Action, Permission Set và Assignment.
- Data Scope, preview quyền hiệu lực và audit quản trị.

### 7.2. MDM — Dữ liệu dùng chung

- Quản lý Customer và Project.
- Quản lý Device và tra cứu Serial Number.
- Unique Serial và lịch sử thay thế.
- Import và đối soát master data.
- Ngừng hiệu lực/soft delete và audit.

### 7.3. SLA — Quản lý cam kết dịch vụ

- SLA Definition, Business Calendar, warning và escalation.
- Publish/version và mapping theo Project–Severity.
- Resolve SLA và tính deadline snapshot cho Ticket.
- Cập nhật status, actual event và SLA outcome.
- Pause/Resume, scheduled warning/escalation và recalculation.

### 7.4. FRM — Dynamic Form và Template

- Form Template, version, field designer và các field type chuẩn.
- Resolve runtime, render và validate form.
- Lưu Form Response theo version; khóa lịch sử và archive.
- Email Template, biến an toàn, preview và publish.
- Audit cấu hình biểu mẫu/template.

## 8. Quy ước đường nối

- Mũi tên liền và đậm: hành trình chính.
- Đường nối mảnh từ dưới lên: năng lực ADM, MDM và FRM phục vụ một chặng.
- Dải hổ phách có biểu tượng đồng hồ: kiểm soát SLA trên chặng 3–5.
- Mũi tên nét đứt: phản hồi từ báo cáo về cấu hình và cải tiến.
- Vòng lặp ngắn: Pause/Resume, Escalation và Reopen.
- Nhánh kết thúc nhỏ: Reject, Duplicate và Cancel.
- Biểu tượng bánh răng: tác vụ nền/tự động.

Mỗi ý nghĩa luôn có nhãn hoặc biểu tượng đi kèm; không dùng màu làm tín hiệu duy nhất.

## 9. Thiết kế trực quan

### 9.1. Canvas và bố cục

- Kích thước: 1920 × 1080 px, tỷ lệ 16:9.
- Safe area tối thiểu: 72 px quanh bốn cạnh.
- Header: tiêu đề và một phụ đề ngắn.
- Hàng vai trò: phía trên hành trình.
- Hành trình chính: sáu chặng, chiếm phần thị giác lớn nhất.
- Dải SLA: phía trên ba chặng TKT.
- Hàng nền tảng: ADM, MDM và FRM phía dưới.
- Dòng giá trị: một hàng ngắn ở cuối slide.

### 9.2. Tiêu đề

Tiêu đề chính: CTIN-TSS — Hành trình quản lý yêu cầu hỗ trợ kỹ thuật khép kín.

Phụ đề: Từ yêu cầu đa kênh đến kiểm soát SLA và cải tiến vận hành.

### 9.3. Dòng giá trị cuối slide

Không bỏ sót yêu cầu · Rõ trách nhiệm · Kiểm soát SLA · Ra quyết định bằng dữ liệu.

### 9.4. Màu sắc

- Nền tổng thể: #F8FAFC.
- Surface: #FFFFFF.
- Chữ chính: #0F172A.
- Chữ phụ: #475569.
- Border trung tính: #D8E2EE.
- Navy chính: #123B63.
- Xanh hành trình: #0F6CBD.
- Nền xanh nhạt: #E8F2FB.
- Teal cho REP/kết quả: #0F766E.
- Nền teal nhạt: #E6F4F1.
- Hổ phách cho SLA: #B45309.
- Nền SLA: #FFF4CE.

Không dùng gradient tím/hồng, màu neon, nền tối hoặc quá nhiều màu module. ADM, MDM và FRM dùng cùng hệ xanh-xám trung tính, được phân biệt bằng nhãn và biểu tượng.

### 9.5. Typography và icon

- Font: Segoe UI hoặc fallback sans-serif hỗ trợ tiếng Việt.
- Trọng lượng: 400 cho nội dung, 500 cho tiêu đề và nhãn.
- Cỡ chữ mục tiêu: tiêu đề 48 px; phụ đề 24 px; tiêu đề chặng 26–28 px; nội dung tối thiểu 20 px.
- Icon vector nét đơn theo ngôn ngữ Fluent UI; không dùng emoji.

## 10. Phạm vi loại trừ

Sơ đồ không hiển thị:

- Trạng thái triển khai của từng tính năng.
- Cấu trúc thư mục, class, service, repository hoặc route.
- Tên SharePoint List và internal field name.
- Chi tiết hạ tầng kỹ thuật không cần thiết cho câu chuyện lãnh đạo.
- Toàn bộ mã FR/BR/FL; nội dung được gom thành cụm chức năng dễ thuyết trình.

## 11. Đầu ra

- Bản vector: C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.svg.
- Bản trình chiếu: C:/Users/ASUS/.codex/visualizations/2026/08/12/019ff3e2-d387-7740-823e-f9f3c42af55c/ctin-tss-end-to-end-journey.png.
- PNG phải có kích thước chính xác 1920 × 1080 px.
- SVG và PNG phải có cùng nội dung và bố cục.
- SVG phải có title/description để mô tả nội dung chính.

## 12. Tiêu chí nghiệm thu và kiểm tra

### 12.1. Kiểm tra nội dung

- Có đủ bảy module ADM, MDM, SLA, FRM, INT, TKT và REP.
- Các cụm chức năng trong mục 6 và 7 đều xuất hiện hoặc được thể hiện rõ trong nhóm tương ứng.
- Vai trò và thứ tự hành trình khớp mục 5.1 của SRS.
- Không có nội dung về trạng thái triển khai.
- Tiếng Việt đúng dấu và thuật ngữ nhất quán.

### 12.2. Kiểm tra bố cục

- Không có chữ, icon, mũi tên hoặc khối bị cắt khỏi canvas.
- Không có text chồng lấn hoặc đường nối xuyên qua nhãn.
- Luồng chính nổi bật hơn các lớp hỗ trợ và nhánh ngoại lệ.
- Khi nội dung không vừa, ưu tiên rút gọn nhãn hoặc tái bố trí; không giảm chữ xuống dưới 20 px.

### 12.3. Kiểm tra khả năng trình chiếu

- Kiểm tra ở 1920 × 1080 và bản xem thu nhỏ tương đương 1280 × 720.
- Người xem nhận ra hướng đọc, điểm bắt đầu và điểm kết thúc trong khoảng 10 giây.
- Tương phản chữ/nền đạt mức đọc rõ; ý nghĩa không phụ thuộc riêng vào màu.
- PNG được mở và kiểm tra trực quan sau khi render.
- SVG được kiểm tra kích thước, viewBox, title/description và không tham chiếu tài nguyên mạng.

## 13. Rủi ro và cách xử lý

- Rủi ro mật độ cao: dùng cụm chức năng ngắn, chia TKT thành ba chặng và giữ thông tin kỹ thuật ngoài sơ đồ.
- Rủi ro nhầm SLA là một bước đơn lẻ: dùng dải chạy xuyên suốt chặng 3–5.
- Rủi ro nhầm ADM/MDM/FRM là bước tuần tự: đặt chúng trong lớp nền, dùng đường nối mảnh thay vì mũi tên hành trình.
- Rủi ro các nhánh ngoại lệ chiếm ưu thế: dùng vòng lặp/nhánh nhỏ và màu trung tính, giữ trục chính đậm hơn.
- Rủi ro lỗi font tiếng Việt: dùng Segoe UI, kiểm tra trực quan PNG và giữ text thật trong SVG.

