# Assignee support regions implementation plan

**Goal:** Cho phép phân bổ phiếu thuộc dự án Toàn quốc cho nhân sự từng miền và hiển thị khu vực hỗ trợ của người đã chọn từ năng lực phù hợp.

**Architecture:** ADM dùng cùng policy cho danh sách ứng viên, gợi ý và xác nhận phân bổ. Bổ sung vùng hỗ trợ gắn với từng cặp Lĩnh vực/Chuyên môn trong DTO ứng viên; TKT hiển thị qua policy và ViewModel. Khu vực nguồn của phiếu vẫn giữ riêng, không đổi theo nhân viên.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Jest.

**Spec:** Thiết kế được thống nhất trong cuộc trò chuyện ngày 07/09/2026, người dùng xác nhận “làm nhé”. Quy tắc mới thay thế yêu cầu ticket Toàn quốc chỉ nhận năng lực Toàn quốc trong kế hoạch ngày 05/09/2026.

## Constraints

- Giữ thay đổi đang có; không sửa src/core, schema, dữ liệu SharePoint, cấu hình hay dependency. Không commit.
- Toàn quốc/All cho phép năng lực từng miền; khu vực cụ thể tiếp tục lọc đúng miền. Không biến khu vực bị thiếu thành Toàn quốc.
- Chỉ dùng năng lực đang hiệu lực của thành viên hoạt động, khớp dự án và phân loại. Không lấy khu vực HRM hoặc ghép lĩnh vực này với khu vực của năng lực khác.
- Nếu một người có nhiều khu vực phù hợp, hiển thị danh sách đã loại trùng; không tự chọn một khu vực để ghi đè ticket.
- Giao diện có trạng thái chưa chọn, đang tải và không có dữ liệu; giữ bố cục mobile <=768, tablet 769–1024, desktop >=1025.

## Tasks

- [x] Sửa kiểm tra khu vực tại TeamMemberRoutingPolicy; chiếu vùng theo từng năng lực và truyền qua AdmTicketRoutingGateway/ITicketAssignmentCandidate. Test Toàn quốc/All, từng miền, hiệu lực và không ghép chéo năng lực.
- [x] Thêm policy lấy vùng của đúng người/nhóm/phân loại; cập nhật useTicketAssignmentSelectionVM và TicketAssignmentStep với nhãn Khu vực hỗ trợ. Giữ khu vực nguồn trong context và payload xác nhận. Test đổi người, nhóm, lĩnh vực/chuyên môn và dữ liệu đang tải.
- [x] Kiểm tra tích hợp xác nhận bằng gateway thật nối ADM với dữ liệu giả; chạy các test liên quan và TypeScript noEmit. Kiểm tra layout ở 375, 900, 1440px; xem trực tiếp nhóm GDEV trên phiếu hiện có mà không lưu phân bổ.
- [x] Review phần thay đổi so với baseline trước task, ghi kết quả và hạn chế kiểm chứng tại đây.

## Verification results — 07/09/2026

- 108 tests passed across 7 focused suites (ADM policy/service, ADM→TKT mapping, command validation integration, selection VM and assignment component).
- `node node_modules/typescript/bin/tsc --noEmit`: exit 0.
- Responsive structure/CSS checkpoints passed at 375, 768, 900, 1024 and 1440px. These are automated structure checks, not browser screenshots at each viewport.
- Live local TSS Staging workbench: reopened ticket TSS-202609-0020. Selecting An toàn thông tin showed group dev (GDEV) in the group dropdown, suggested Tester 03 and displayed Khu vực hỗ trợ = Miền Nam. Source scope remained Toàn quốc. Confirmation was not submitted.
- Reviewed the 10 changed existing files against the task-specific pre-edit backup; added one integration test and this plan. No core, schema, dependency, or persistence changes.
- Existing Jest warnings about esModuleInterop and React act remain. Full production packaging was not run.
- GitNexus indexed HEAD matched repository HEAD, but some pre-existing uncommitted DTO/VM symbols were absent from its graph; source inspection and targeted tests covered those paths.