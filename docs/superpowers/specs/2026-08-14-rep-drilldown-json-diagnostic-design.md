---
title: "REP drilldown JSON diagnostics"
date: 2026-08-14
status: pending-spec-review
---

# Thiết kế: Log JSON chẩn đoán tải dữ liệu khi mở phiếu REP

## Bối cảnh đã xác minh

Các nút `Xem phiếu` trong Phase 2 của REP không tự mở ticket ngay. Chúng đi theo
luồng:

```text
UI button
  -> useReportDrilldownVM.open()
  -> ReportDrilldownService.loadPage()
  -> ReportDetailReadService.loadDrilldown()
  -> SharePointReportRepository.loadSourceData()
  -> SharePointReportDetailRepository.loadTicketRows()
```

Điểm chậm có thể xảy ra trước khi panel drilldown hiển thị, vì `loadSourceData()`
đang dựng tập ticket ứng viên từ nhiều list SharePoint như `TSS_Tickets`,
`TSS_TicketActivities`, `TSS_TicketSLAEvents` và `TSS_TicketSLA`, sau đó mới
hydrate danh sách chi tiết.

## Mục tiêu

- Khi người dùng bấm `Xem phiếu`, console phải có log JSON để biết lượt đọc đó có
  đang kéo nhiều dữ liệu hay không.
- Log phải cho biết tổng thời gian, số ticket ứng viên, số dòng nguồn, số trang
  SharePoint đã đi qua và số dòng thực tế trả về panel drilldown.
- Log chỉ ghi metadata an toàn; không ghi nguyên payload phiếu, nội dung ticket,
  stack trace dài, URL `nextLink`, tên người dùng hay email người xử lý.

## Phương án đã cân nhắc

### 1. Log ở UI khi bấm nút

Ưu điểm:

- Sửa rất ít.

Nhược điểm:

- Chỉ biết người dùng đã bấm, không biết mỗi tầng fetch đang đọc bao nhiêu dữ
  liệu.
- Không phân biệt được chậm do source REP hay do hydrate danh sách chi tiết.

### 2. Log tổng hợp ở service

Ưu điểm:

- Có được một event JSON gắn trực tiếp với lần mở drilldown.
- Dễ đọc khi cần kiểm tra nhanh.

Nhược điểm:

- Không chỉ ra list SharePoint nào đang nặng nhất.

### 3. Log tổng hợp ở service và log aggregate theo list ở repository

Ưu điểm:

- Vẫn có một event tổng hợp cho mỗi lần mở `Xem phiếu`.
- Đồng thời thấy rõ list nào đang trả nhiều dòng hoặc nhiều trang nhất.
- Không tạo log quá ồn vì mỗi list chỉ ghi một event aggregate, không ghi từng row.

Nhược điểm:

- Sửa 3 file thay vì 1 file.

## Quyết định được chọn

Chọn phương án 3.

Triển khai sẽ gồm hai lớp log:

1. `ReportDetailReadService.loadDrilldown()` ghi một log JSON tổng hợp cho toàn
   bộ lượt mở drilldown.
2. `SharePointReportRepository` và `SharePointReportDetailRepository` ghi log
   aggregate cho từng lần đọc list SharePoint.

## Payload đề xuất

### Log tổng hợp của lượt mở drilldown

Tag đề xuất: `TSS_REP_DRILLDOWN_TRACE`

Payload chỉ gồm metadata an toàn:

- `timestamp`
- `populationKind`
- `pageSize`
- `requestedIdCount`
- `returnedRowCount`
- `totalItems`
- `hasNextLink`
- `dataQualityStatus`
- `candidateTicketCount`
- `excludedTicketCount`
- `sourceCounts`
  - `tickets`
  - `ticketSla`
  - `slaEvents`
  - `statusActivities`
- `durationMs`
  - `sourceLoad`
  - `hydrate`
  - `total`

Không log toàn bộ `query.filter`, không log raw rows và không log email assignee.

### Log aggregate theo list SharePoint

Tag đề xuất:

- `TSS_REP_SOURCE_FETCH_TRACE`
- `TSS_REP_DETAIL_FETCH_TRACE`

Payload:

- `timestamp`
- `listTitle`
- `kind` (`tickets` hoặc `related`)
- `pageCount`
- `rawRowCount`
- `mappedRowCount`
- `top`
- `durationMs`

Nếu một request bị chunk theo ticket IDs, mỗi chunk vẫn chỉ tạo một event
aggregate sau khi đọc xong toàn bộ các trang của chunk đó.

## Phạm vi thay đổi

- `src/features/reporting/services/ReportDetailReadService.ts`
- `src/features/reporting/repositories/SharePointReportRepository.ts`
- `src/features/reporting/repositories/SharePointReportDetailRepository.ts`

Giữ thay đổi ở feature REP, không sửa `src/core` và không thêm dependency mới.

## Không làm

- Không đổi UI, text, nút hay trạng thái loading của REP.
- Không lưu log vào SharePoint, ActivityLogger hay dịch vụ ngoài.
- Không log toàn bộ bản ghi JSON của ticket, activity, SLA event hoặc SharePoint row.
- Không thay đổi query, RBAC, data scope, budget policy hay logic drilldown hiện có.

## Luồng sau thay đổi

```text
Người dùng bấm "Xem phiếu"
  -> source repository ghi aggregate số trang / số dòng cho từng list REP
  -> detail repository ghi aggregate số trang / số dòng hydrate ticket rows
  -> detail read service ghi summary cuối cùng cho cả lượt drilldown
  -> người vận hành lọc console theo "TSS_REP_"
```

## Kiểm thử và bàn giao

1. Mở một drilldown REP và xác nhận console xuất hiện JSON log với đủ tag mới.
2. Kiểm tra log không chứa raw SharePoint row, `nextLink`, email assignee hay nội
   dung ticket.
3. Chạy focused Jest test cho các file reporting bị ảnh hưởng nếu test hiện có đủ
   gần, và ít nhất chạy build/TypeScript check phù hợp với phạm vi thay đổi.
