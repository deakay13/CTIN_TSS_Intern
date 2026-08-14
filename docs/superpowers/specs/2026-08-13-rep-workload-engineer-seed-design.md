# REP Workload Engineer Seed Design

## Mục tiêu

Làm cho phần **Kỹ sư** của báo cáo Khối lượng công việc hiển thị dữ liệu QA có thể kiểm thử: số phiếu theo kỹ sư, số đang xử lý/chờ/quá hạn/đã đóng và thời lượng nhật ký công việc.

## Phương án đã chọn

Seeder `REP-MASTER-QA` dùng ba tài khoản SharePoint đã tồn tại: `minhnv@ctin.vn`, `tester02@ctin.vn` và `tester03@ctin.vn`. Không tạo User/Person mới và không tự ý dùng tài khoản không có sẵn trên site.

Các ticket có SLA QA sẽ được phân công xác định, luân phiên cho ba kỹ sư bằng trường `PrimaryAssigneeId`. Seeder gọi `ensureUser(email)` để lấy Site User ID trước khi ghi, theo đúng quy tắc cột Person của SharePoint.

## Dữ liệu và luồng

1. Preflight xác minh `TSS_Tickets.PrimaryAssignee` và `TSS_TicketActivities.DurationMinutes` tồn tại; `PrimaryAssignee` là cột User/Person.
2. Trong lúc seed, phân giải ba email qua `ensureUser`; dừng lỗi rõ ràng nếu một người dùng không có trên site.
3. Mỗi ticket QA có SLA được gán luân phiên cho một kỹ sư. Ticket `ACC-NOSLA` vẫn không có người xử lý để giữ tình huống chưa phân công.
4. Tạo idempotent các activity `Worklog` trong `TSS_TicketActivities`, với `TicketIdId`, `ActivityType`, `OccurredAt` trong khoảng báo cáo và `DurationMinutes` hợp lệ, dương. Các ticket được phân bổ có thời lượng khác nhau để bảng không bị đồng nhất.
5. Đọc lại ticket và activity QA; xác minh mọi ticket có SLA đều có primary assignee thuộc ba người chỉ định và ít nhất một worklog có thời lượng hợp lệ. Seeder chỉ báo thành công sau kiểm tra này.

## An toàn và phạm vi

- Chỉ tác động dữ liệu có prefix `REP-MASTER-QA`; repair TicketSLA opt-in vẫn tách biệt.
- Không thay đổi UI hay logic tính báo cáo.
- Lệnh dry-run chỉ đọc schema/dữ liệu và không gọi `ensureUser`, không ghi SharePoint.
- Mặc định `apply: true` seed cả dữ liệu QA hiện có và phân bổ kỹ sư; không đụng các ticket production không mang prefix QA.

## Kiểm chứng

- Unit test: payload Person dùng ID số, `ACC-NOSLA` không được gán, các ticket SLA phân bổ đủ ba người, worklog có `DurationMinutes` hợp lệ, và verification từ chối thiếu assignee/worklog.
- Manual: chạy dry-run, apply, tải lại REP. Phần Kỹ sư có đúng ba dòng kỹ sư và cột thời lượng có số phút thay vì thông báo trống.
