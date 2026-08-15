# REP TicketSLA Repair Design

## Mục tiêu

Khắc phục một TicketSLA production đã tham chiếu SLA Definition mà REP không đọc được, cụ thể đợt đầu là TicketSLA `782` của ticket `852`, mà không thay đổi dữ liệu ngoài danh sách người chạy chỉ định.

## Giao diện thực thi

Mở rộng `runRepMasterSeeder` bằng tuỳ chọn opt-in:

```js
await runRepMasterSeeder({
  apply: true,
  repairTicketSlaIds: [782]
});
```

Khi `apply` không phải `true` hoặc `repairTicketSlaIds` rỗng, không có TicketSLA production nào bị sửa. Luồng seed `REP-MASTER-QA` đang có giữ nguyên.

## Luồng repair

1. Chuẩn hoá, loại trùng và xác thực ID TicketSLA dương.
2. Đọc đúng các TicketSLA được chỉ định cùng Ticket lookup; dừng lỗi nếu thiếu bản ghi hay TicketId không hợp lệ.
3. Chọn SLA Definition có đủ `SlaCode`, phiên bản và Severity lookup để REP đọc được; dùng cùng tiêu chí với dữ liệu QA.
4. Cập nhật chỉ `SLADefinitionIdId` của TicketSLA đích. Không đổi ticket, trạng thái SLA hoặc hạn xử lý.
5. Đọc SLA events của ticket; tạo các event còn thiếu để tái dựng trạng thái hiện có của TicketSLA (`START` cộng `WARN`/`BREACH`/`MET` khi cần).
6. Đọc lại graph và dừng lỗi nếu definition hay event vẫn thiếu. Khi không có lỗi mới báo thành công.

## An toàn và kiểm chứng

- Không hỗ trợ chế độ tự động sửa tất cả TicketSLA lỗi.
- Mọi ghi đều cần `apply: true` và qua cùng cơ chế báo lỗi SharePoint hiện hữu.
- Test bao phủ: tuỳ chọn repair không làm thay đổi mặc định; mục tiêu thiếu hoặc lookup lỗi bị từ chối; chỉ lookup definition của ID đích được cập nhật; thiếu event được tạo; xác minh repair không cho thành công giả.
- Tiêu chí thành công: với `[782]`, TicketSLA `782` trỏ tới SLA Definition mà REP đọc được và có đầy đủ event lịch sử; lỗi `REPORT_SLA_TIMELINE_SLA_DEFINITION_NOT_FOUND` cho ticket `852` không còn tái diễn sau khi chạy và tải lại REP.
