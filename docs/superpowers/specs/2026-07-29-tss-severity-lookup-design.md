# TSS Severity Lookup Design

## Mục tiêu

Đồng bộ tài liệu và source với SharePoint current-state đã được BA xác nhận:

- `TSS_Severity` chứa `SeverityCode` và `Level`.
- `TSS_SLADefinitions.SeverityId` là Lookup đến `TSS_Severity.SeverityCode`.
- `TSS_ProjectSLAMappings.SeverityId` là Lookup đến `TSS_Severity.SeverityCode`.
- `TSS_Tickets.SeverityId` là Lookup đến `TSS_Severity.SeverityCode`.

Không thay đổi contract `TicketEvents/TicketActivities` trong phạm vi này.

## Mô hình ứng dụng

SharePoint là nguồn định danh Severity. Mỗi Severity có:

```ts
interface ISeverity {
  id: number;
  code: TicketSeverity;
  level: string;
}
```

Model Ticket và SLA giữ `severityId` để ghi/query Lookup và giữ `severity` là
`SeverityCode` đã resolve để UI cùng business rule hiện tại tiếp tục dùng tên
Severity thay vì ID.

## Ranh giới SharePoint

- Không đọc hoặc ghi field `Severity` dạng Choice trên ba list đã thay đổi.
- Khi đọc Lookup, repository chọn và expand `SeverityId/Id`,
  `SeverityId/SeverityCode`, `SeverityId/Level`.
- Khi ghi Lookup, repository dùng payload property đã xác minh cho internal
  field `SeverityId`.
- Query SLA theo Severity đi qua quan hệ Lookup `SeverityId`, không truy vấn
  field `Severity` dạng Choice.
- `TSS_Severity` có repository riêng để tải catalog và resolve code/level.

## Tài liệu

Cập nhật SRS hợp nhất và các tài liệu list theo feature:

- Bổ sung `TSS_Severity`.
- Thay ba field `Severity` Choice bằng `SeverityId` Lookup.
- Cập nhật index và mô tả lookup target.

## Kiểm thử

- Repository Severity map đúng `Id`, `SeverityCode`, `Level`.
- TicketRepository đọc Lookup và ghi lookup ID.
- SLA repository dùng quan hệ `SeverityId` trong select/filter và map code từ Lookup.
- Test cũ dùng row `Severity` Choice phải thất bại trước khi implementation được sửa.
- Chạy focused Jest, toàn bộ Jest và production build.

## Ngoài phạm vi

- Không sửa `TSS_AuditLogs`.
- Không sửa `TicketEvents/TicketActivities`.
- Không thiết kế lại toàn bộ SLA workflow hoặc các list không thuộc delta BA.
