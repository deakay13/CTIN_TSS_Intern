# Design Spec: Chẩn đoán SLA Definition thiếu cho REP

## Mục tiêu

Khi REP không thể dựng Diễn biến SLA do một bản ghi `TSS_TicketSLA` tham chiếu đến SLA Definition không đọc được từ `TSS_SLADefinitions`, log phải nêu chính xác `ticketId`, `ticketSlaId` và `slaDefinitionId`. Người vận hành sẽ dùng các ID này để sửa dữ liệu trực tiếp trên SharePoint.

## Bối cảnh đã xác minh

`ReportDetailReadService.loadSlaTimeline` tải các TicketSLA references và các SLA Definition tương ứng. Trong `resolveDimensions`, nếu `definitionsById` không có `ticketSla.slaDefinitionId`, service hiện ném lỗi chung `REPORT_DETAIL_SOURCE_INVALID`; ViewModel sau đó chỉ hiển thị “Không thể tải diễn biến SLA.”

## Phương án được chọn

Giữ nguyên hành vi fail-closed cho toàn bộ báo cáo SLA Timeline, nhưng thay thế lỗi chung tại đúng nhánh thiếu SLA Definition bằng một thông báo kỹ thuật có cấu trúc:

```text
REPORT_SLA_TIMELINE_SLA_DEFINITION_NOT_FOUND: ticketId=<id>; ticketSlaId=<id>; slaDefinitionId=<id>
```

`ReportSlaTimelineService` đã ghi `message` và `stack` của lỗi vào `TSS_REPORT_SLA_TIMELINE_SERVICE_ERROR`, do đó không cần thêm logger, dependency hay thay đổi UI.

## Phạm vi

- Sửa duy nhất nhánh `!definition` trong `ReportDetailReadService`.
- Thêm unit test xác nhận lỗi chứa đủ ba ID nguồn.
- Giữ nguyên thông báo UI hiện tại và không thay đổi query, schema, quyền, dữ liệu SharePoint hoặc cơ chế export.

## Không làm

- Không tự sửa hay xóa bản ghi SharePoint.
- Không bỏ qua âm thầm TicketSLA lỗi hoặc trả số liệu SLA một phần.
- Không thay đổi fallback Severity đang là cảnh báo độc lập.

## Luồng lỗi sau thay đổi

```text
TSS_TicketSLA.SLADefinitionId không có trong TSS_SLADefinitions
  → ReportDetailReadService ném lỗi có ba ID
  → ReportSlaTimelineService ghi TSS_REPORT_SLA_TIMELINE_SERVICE_ERROR
  → REP tiếp tục hiển thị lỗi an toàn hiện có
  → Người vận hành đối chiếu và sửa dữ liệu trên SharePoint
```

## Kiểm thử và tiêu chí hoàn thành

1. Unit test mô phỏng TicketSLA hợp lệ nhưng SLA Definition source rỗng.
2. Test xác nhận `loadSlaTimeline` reject với chuỗi lỗi chứa `ticketId`, `ticketSlaId` và `slaDefinitionId` đúng của fixture.
3. Chạy focused Jest test cho `ReportDetailReadService` và toàn bộ test Reporting liên quan nếu thời gian cho phép.
4. Xác nhận worktree chỉ chứa thay đổi service, test và hai tài liệu quy trình; không staging/commit.
