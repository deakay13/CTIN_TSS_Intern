# ADM Routing Simulator — Mẫu kiểm thử nhanh

**Ngày:** 2026-08-01  
**Module:** ADM (`supportOrganization`)  
**Trạng thái:** Đã được người dùng duyệt thiết kế; chờ review spec trước khi lập plan  

## 1. Mục tiêu

Giúp người quản trị ADM kiểm thử Routing Scope nhanh hơn, không cần nhớ hoặc gõ lại business key đang cấu hình.

Routing Simulator vẫn là công cụ ADM chỉ đọc: nó không đọc Ticket thật, không phân công Team, không ghi `AssignedTeamId`, Ticket Activity/Audit hoặc notification.

## 2. Phạm vi

### Trong phạm vi

- Thêm khu vực **Mẫu kiểm thử nhanh** ở đầu Routing Simulator.
- Hiển thị hai mẫu hệ thống:
  - **Không nhập điều kiện**: xóa context để kiểm tra Default fallback hoặc manual dispatch.
  - **Không khớp**: điền key thử nghiệm có namespace riêng để kiểm tra no-match/manual dispatch.
- Sinh mẫu từ Routing Scope active hiện có theo định dạng dễ hiểu: `TEAM-CODE · ScopeType: ScopeValueKey`.
- Khi chọn mẫu Scope, tự điền field context tương ứng; người dùng vẫn có thể sửa tất cả field trước khi chạy.
- Duy trì responsive tại mobile (`<=768px`), tablet (`769–1024px`) và desktop (`>=1025px`).

### Ngoài phạm vi

- Không tích hợp Ticket thật hoặc Ticket triage.
- Không tạo, sửa hoặc lưu Routing Scope/Team từ Simulator.
- Không lưu lịch sử preset vào browser hoặc SharePoint.
- Không tạo thư viện test case dùng chung.
- Không sửa `src/features/tickets/**`, `test/features/tickets/**` hoặc TKT composition.

## 3. Trải nghiệm người dùng

1. Người quản trị mở **Mô phỏng Gợi ý Team**.
2. Ở đầu form, họ chọn một mẫu trong dropdown **Mẫu kiểm thử nhanh**.
3. Nếu chọn một Scope active, Simulator chỉ điền field khớp với `scopeType`:
   - `Project` → `projectKey`
   - `Customer` → `customerKey`
   - `Technology` → `technologyKey`
   - `Region` → `region`
   - `SLA` → `slaKey`
   - `Severity` → `severity`
4. Người dùng có thể bổ sung hoặc sửa field khác để thử precedence hiện hành.
5. Người dùng chủ động nhấn **Chạy mô phỏng Routing**. Việc chọn mẫu không tự chạy routing.
6. Simulator hiển thị Team gợi ý, lý do khớp, ranked teams hoặc manual-dispatch/conflict như hiện tại.

Mẫu `Default` (nếu có) được biểu diễn bởi **Không nhập điều kiện**, không tạo một context giả.

## 4. Thiết kế kỹ thuật

### 4.1. Boundary

`RoutingSimulatorViewModel` lấy danh sách scope active bằng capability nội bộ ADM từ `RoutingService`. Capability này không được thêm vào `IRoutingSuggestionProvider`, vì public provider dành cho TKT chỉ chứa use case `suggestTeamForTicket`.

Simulator chuyển `ITeamScope` thành một view model preset cục bộ, bao gồm nhãn hiển thị và `Partial<ITicketRoutingContext>`. Component chỉ render preset và gọi `viewModel.applyPreset(...)`; không gọi repository trực tiếp.

```text
Active Team Scopes
       ↓
RoutingService (ADM internal capability)
       ↓
RoutingSimulatorViewModel → routing preset DTO
       ↓
RoutingSimulatorPanel → chọn mẫu / điền context
       ↓
IRoutingSuggestionProvider.suggestTeamForTicket(context)
```

### 4.2. Quy tắc dữ liệu

- Chỉ scope có `isActive = true` được tạo thành preset.
- Scope `Default` hoặc scope thiếu `scopeValueKey` không tạo preset theo Team vì không đại diện cho một field context cụ thể.
- Không hard-code mã Project, Customer, Technology, SLA hoặc Severity.
- Preset **Không khớp** dùng key `ADM_SIMULATOR_NO_MATCH` cho `projectKey`; đó là namespace dành riêng cho Simulator, không phải dữ liệu Ticket. Nếu môi trường cố ý tạo Scope có key này, kết quả là routing thực tế theo cấu hình, không được che giấu.
- Chọn preset Scope thay thế context hiện có bằng context một-field để kết quả dễ hiểu; người dùng có thể thêm field sau đó.
- Chọn **Không nhập điều kiện** gọi reset context và xóa cả kết quả cũ.

### 4.3. Error handling

- Lỗi tải active scopes hiển thị thông báo lỗi tại khu vực preset, vẫn cho phép user nhập tay và chạy Simulator.
- Lỗi chạy routing giữ nguyên hành vi hiện tại: hiển thị error message, không fallback mock data.
- Nếu không có scope active, dropdown chỉ còn hai mẫu hệ thống và không coi đó là lỗi.

## 5. Tiêu chí nghiệm thu

1. User có thể chọn mẫu system hoặc Scope active mà không gõ key.
2. Scope preset điền đúng field context theo `scopeType`.
3. User có thể sửa context và tự quyết định khi nào chạy Simulator.
4. Active scopes là nguồn preset; inactive/default scope không xuất hiện như Team preset.
5. `IRoutingSuggestionProvider` vẫn chỉ có operation gợi ý read-only.
6. Simulator không có side effect lên Ticket, assignment, audit hoặc notification.
7. Có unit test cho preset mapping, loading/error và ba breakpoint UI.
8. Không có file dưới TKT bị thay đổi.

## 6. Rủi ro và quyết định

- Một preset scope không đảm bảo luôn có một Team thắng rõ ràng nếu cấu hình có scope ưu tiên cao hơn cũng khớp sau khi user bổ sung field. Điều này là hữu ích: Simulator phải phản ánh routing rule thật, không được ép kết quả mong muốn.
- `ADM_SIMULATOR_NO_MATCH` là mã thử nghiệm chứ không phải cam kết tuyệt đối; nếu key đã được cấu hình thật, Simulator sẽ báo kết quả thật.
- Lưu/chia sẻ test case được để lại cho phase sau vì cần persistence và quyền quản trị mới.
