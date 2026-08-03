# ADM Routing Simulator — Hai chế độ mô phỏng

**Ngày cập nhật:** 2026-08-02
**Module:** ADM (`supportOrganization`)  
**Trạng thái:** Đã triển khai theo thiết kế được duyệt

## 1. Mục tiêu

Làm rõ hai nhu cầu khác nhau khi người quản trị kiểm tra phạm vi nhận Ticket:

- **Kiểm tra một quy tắc** là chế độ mặc định, dùng để thử một `ScopeType + ScopeValueKey` hoặc một kịch bản hệ thống.
- **Ngữ cảnh Ticket đầy đủ** là chế độ nâng cao, dùng khi một Ticket có đồng thời nhiều thuộc tính.

Simulator chỉ nhận dữ liệu mô phỏng. Nó không đọc Ticket thật, không phân công Nhóm và không ghi assignment, audit hoặc notification.

## 2. Mô hình dữ liệu được phản ánh

- Một item `TSS_TeamScopes` là một rule, gồm đúng một `ScopeType` và một `ScopeValueKey` (trừ `Default`).
- Một Nhóm có thể có nhiều rule.
- Một ngữ cảnh Ticket có thể có nhiều thuộc tính: Project, Customer, Technology, Region, SLA và Severity.
- Simulator không thay đổi routing algorithm, SharePoint schema, master data hoặc tích hợp Ticket.

## 3. Trải nghiệm người dùng

### 3.1. Kiểm tra một quy tắc

Panel luôn bắt đầu ở chế độ này. Dropdown **Mẫu kiểm tra nhanh** được nhóm thành:

1. **Kịch bản hệ thống**
   - **Kiểm tra quy tắc dự phòng**: context rỗng; kiểm tra Default fallback.
   - **Kiểm tra không có quy tắc cụ thể khớp**: dùng `ADM_SIMULATOR_NO_MATCH` ở mã dự án. Kịch bản này vẫn có thể đề xuất Nhóm dự phòng nếu có rule `Default`.
2. **Quy tắc cụ thể đang hoạt động**: mỗi scope active, không phải Default và có value, là một preset.
3. **Tự nhập quy tắc**: mở một dropdown loại phạm vi và đúng một control giá trị.

Preset scope hiển thị thẻ tóm tắt gồm Nhóm, loại phạm vi, mã giá trị và độ ưu tiên. `Region` dùng dropdown; Project, Customer, Technology, SLA và Severity dùng text field. Default không có trong tự nhập vì luôn được kiểm tra qua preset dự phòng.

Chọn preset hoặc sửa input chỉ cập nhật context; người dùng tự nhấn **Chạy mô phỏng**. Nút chạy chỉ hoạt động sau khi đã chọn preset hợp lệ hoặc đã điền giá trị khi tự nhập. Preset dự phòng hợp lệ dù context rỗng.

### 3.2. Ngữ cảnh Ticket đầy đủ

Hiển thị sáu trường ngữ cảnh cùng hướng dẫn: “Có thể nhập nhiều thuộc tính; để trống trường không cần kiểm tra.” Context rỗng vẫn có thể chạy để kiểm tra fallback.

Chuyển từ một quy tắc sang đầy đủ giữ lại context một-field để người dùng bổ sung. Chuyển ngược lại xóa context nhiều trường, preset và kết quả cũ để tránh hiểu sai phạm vi đang kiểm tra. **Làm mới** giữ nguyên chế độ hiện tại nhưng xóa context, preset, validation và kết quả.

## 4. Kết quả và phản hồi

- **Ngữ cảnh đã kiểm tra** chỉ liệt kê các field có giá trị.
- **Nhóm được gợi ý** hiển thị mã/tên nhóm, độ ưu tiên hiệu lực, tổng điểm và từng rule đã khớp.
- Bảng xếp hạng dùng nhãn tiếng Việt: Mã nhóm, Tên nhóm, Tổng điểm, Độ ưu tiên hiệu lực và Lý do khớp.
- Conflict, fallback Default và yêu cầu điều phối/xác nhận thủ công dùng `MessageBar` rõ nghĩa.
- Lỗi tải preset vẫn giữ được hai kịch bản hệ thống và tự nhập quy tắc.

## 5. Responsive và khả năng truy cập

- Mobile (`<=768px`): panel rộng 100%, lựa chọn chế độ xếp dọc, nút cao tối thiểu 44px, xếp hạng hiển thị dạng thẻ.
- Tablet (`769–1024px`) và desktop (`>=1025px`): dùng `DetailsList`; nút phóng to panel vẫn khả dụng.
- Mọi field có label/aria label; các button icon có aria label và trạng thái disabled rõ ràng.

## 6. Boundary kỹ thuật

Chỉ mở rộng `RoutingSimulatorViewModel` và `RoutingSimulatorPanel`:

```text
Active Team Scopes
       ↓
RoutingService (ADM internal capability)
       ↓
RoutingSimulatorViewModel → preset + trạng thái chế độ
       ↓
RoutingSimulatorPanel → cập nhật context / chạy mô phỏng
       ↓
IRoutingSuggestionProvider.suggestTeamForTicket(context)
```

Không mở rộng `ITicketRoutingContext`, `ITeamRoutingResult`, `IRoutingSuggestionProvider`, `RoutingService`, matcher, repository hoặc list/cột SharePoint. Chế độ mô phỏng không được lưu vào browser hay SharePoint.

## 7. Tiêu chí nghiệm thu

1. Panel mở ở chế độ kiểm tra một quy tắc.
2. Preset có metadata Nhóm/loại/mã/priority và không tự chạy routing.
3. Tự nhập chỉ có một loại phạm vi và một giá trị tương ứng.
4. Full mode có đủ sáu field, giữ được one-field context khi chuyển từ quick mode.
5. Reset và chuyển mode xóa đúng context/kết quả theo mục 3.
6. Kết quả giải thích rule, điểm, priority, conflict và fallback bằng tiếng Việt.
7. Không có side effect lên Ticket, assignment, audit, notification hoặc SharePoint schema.
