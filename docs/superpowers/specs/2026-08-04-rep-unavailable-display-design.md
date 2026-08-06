# REP — Hiển thị dữ liệu không khả dụng bằng dấu gạch ngang

## Mục tiêu

Thay toàn bộ chuỗi hiển thị `N/A` trong giao diện Reporting (REP) bằng dấu
gạch ngang dài `—`. Đây chỉ là thay đổi trình bày; trạng thái dữ liệu,
nghiệp vụ và export giữ nguyên.

## Phạm vi

- Tạo helper trình bày nội bộ tại
  `src/features/reporting/components/phase2/`; không đưa helper vào `src/core`.
- Áp dụng helper tại bốn UI REP hiện có hiển thị dữ liệu không khả dụng:
  Workload, SLA Risk, Drill-down, và Khách hàng/Dự án.
- Cập nhật test component tương ứng ở cả bảng và card mobile khi có.

## Không thuộc phạm vi

- Không đổi các union `unavailable` trong domain model, policy hoặc service.
- Không đổi SharePoint query, RBAC, Data Scope, workflow TKT/SLA hay export.
- Không thay đổi thông báo lỗi, mã lỗi nội bộ, tài liệu nghiệp vụ hoặc UI ngoài
  REP.

## Thiết kế

Helper UI xuất một hằng số/formatter chung với giá trị `—`. Các component REP
gọi helper khi trường hiển thị không có dữ liệu: duration/count unavailable,
deadline hoặc remaining minutes thiếu/không hợp lệ, trạng thái thiếu, dimension
rỗng, và các label Customer/Project thiếu.

Giá trị hợp lệ không thay đổi: số `0` vẫn là `0`, duration vẫn có hậu tố
`phút`, trạng thái và nhãn hợp lệ vẫn giữ nguyên. Export tiếp tục sử dụng giá trị
nguồn, không dùng placeholder UI.

## Kiểm thử chấp nhận

- Không còn literal `N/A` trong source UI REP.
- Workload hiển thị `—` cho Overdue/Worklog unavailable nhưng hiển thị số cho
  Overdue count, kể cả `0`.
- SLA Risk, Drill-down, Customer/Project hiển thị `—` cho dữ liệu thiếu.
- Các component test REP liên quan pass ở desktop/tablet/mobile hiện có.
