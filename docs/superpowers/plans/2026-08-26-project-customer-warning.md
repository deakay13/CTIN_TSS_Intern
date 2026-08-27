# Tự động tính Cảnh báo Khách hàng cho Dự án — Kế hoạch triển khai

> **Cho tác nhân triển khai:** Thực hiện tuần tự từng tác vụ; giữ thay đổi trong worktree và không stage hoặc commit.

**Mục tiêu:** Đồng bộ Cảnh báo Khách hàng của Dự án với công thức Excel, dựa trên Ngày kết thúc Service và ngày hiện tại.

**Kiến trúc:** Một policy thuần cung cấp cùng quy tắc cho form, service và mapper. Service luôn ghi giá trị tính lại vào SharePoint; mapper luôn tính lại khi đọc; bộ lọc phân trang sử dụng các cột ngày thay vì nội dung cảnh báo đã lưu.

**Công nghệ:** TypeScript 4.7, React 17, Jest, Fluent UI v8, SharePoint OData.

**Đặc tả:** Thỏa thuận trong cuộc trò chuyện ngày 26/08/2026: không có ngày kết thúc → `SERVICE NOT PURCHASED`; ngày kết thúc không muộn hơn hôm nay → `EXPIRED`; còn tối đa 45 ngày → `WARNING`; còn trên 45 ngày → `ACTIVE`.

## Ràng buộc chung

- Tương thích React 17, TypeScript 4.7 và Fluent UI v8; không thêm dependency.
- Nhãn UI mới dùng tiếng Việt; Cảnh báo Khách hàng là trường chỉ đọc.
- Không dùng `CustomerWarning` đã lưu để xác định hoặc lọc trạng thái dự án.
- Không chỉnh sửa `src/core`; không stage, commit hoặc thay đổi file không liên quan.

---

### Tác vụ 1: Đóng gói công thức thành policy thuần

**Tệp:**

- Tạo: `src/features/supportCatalog/policies/CustomerServiceWarningPolicy.ts`
- Tạo: `test/features/supportCatalog/policies/CustomerServiceWarningPolicy.test.ts`

**Kết quả:** `CustomerServiceWarningPolicy.calculate(endDate, now)` trả về đúng một trong bốn trạng thái Excel, so sánh theo ngày lịch thay vì thời điểm trong ngày.

- [ ] Viết test cho ngày kết thúc rỗng, hôm nay, còn 45 ngày và còn 46 ngày.
- [ ] Chạy test mới để xác nhận thất bại trước khi thêm implementation.
- [ ] Thêm policy dùng `Date` và mốc đầu ngày; không dùng state React hoặc truy cập SharePoint.
- [ ] Chạy lại test để xác nhận policy đạt bốn trường hợp biên.

### Tác vụ 2: Áp dụng policy ở service, mapper và OData filter

**Tệp:**

- Sửa: `src/features/supportCatalog/services/SupportProjectService.ts`
- Sửa: `src/features/supportCatalog/helpers/SupportProjectMapper.ts`
- Sửa: `src/features/supportCatalog/repositories/SupportProjectQueryBuilder.ts`
- Sửa: `test/features/supportCatalog/services/SupportProjectService.test.ts`
- Sửa: `test/features/supportCatalog/helpers/SupportProjectMapper.test.ts`
- Tạo: `test/features/supportCatalog/repositories/SupportProjectQueryBuilder.test.ts`

**Kết quả:** Tạo, sửa và import đều ghi cảnh báo tính lại; mỗi lần đọc hiển thị cảnh báo hiện tại; lọc Đang áp dụng/Ngưng áp dụng/Hết hạn so sánh các cột ServiceStartDate và ServiceEndDate.

- [ ] Viết test xác nhận service thay thế mọi giá trị cảnh báo người gọi truyền vào.
- [ ] Viết test mapper bỏ qua `CustomerWarning` cũ và tính lại từ `ServiceEndDate`.
- [ ] Viết test filter OData cho ba trạng thái bằng mốc ngày được truyền vào.
- [ ] Chạy các test mới để xác nhận thất bại trước implementation.
- [ ] Nhập policy vào service và mapper; service thêm cảnh báo tính lại vào draft đã normalize, mapper dùng cùng policy khi map item SharePoint.
- [ ] Thay các filter `substringof` bằng điều kiện ngày: hết hạn dùng `ServiceEndDate le`; chưa bắt đầu dùng `ServiceStartDate gt` và chưa hết hạn; đang áp dụng dùng ngày bắt đầu không sau hôm nay và ngày kết thúc sau hôm nay.
- [ ] Chạy các test service, mapper và query builder để xác nhận đạt.

### Tác vụ 3: Hiển thị cảnh báo tự động ở form tạo/sửa

**Tệp:**

- Sửa: `src/features/supportCatalog/viewmodels/useProjectForm.ts`
- Sửa: `src/features/supportCatalog/components/ProjectManager/ProjectFormModal.tsx`
- Sửa: `src/features/supportCatalog/components/ProjectManager/ManagedProjects.tsx`
- Sửa: `test/features/supportCatalog/viewmodels/useProjectForm.test.tsx`

**Kết quả:** ViewModel suy ra cảnh báo từ ngày kết thúc đang nhập; Modal hiển thị trường chỉ đọc cùng giải thích tiếng Việt; giá trị không thể bị thay đổi bằng input.

- [ ] Viết test hook thay đổi `customerServiceEndAt` và kiểm tra cảnh báo được suy ra, không nằm trong draft có thể sửa.
- [ ] Chạy test hook để xác nhận thất bại trước implementation.
- [ ] Xóa `customerWarning` khỏi `IProjectFormValues`; ViewModel trả `customerWarning` tính từ draft và `parseDateFilter`.
- [ ] Truyền giá trị vào Modal; render `CustomTextField` với `readOnly` và dòng mô tả “Tự động tính theo ngày kết thúc dịch vụ.”
- [ ] Chạy test hook và test layout form để xác nhận đạt.

### Tác vụ 4: Xác minh thay đổi tập trung

**Tệp:**

- Kiểm tra: các tệp source và test nêu trên.

- [ ] Chạy Jest cho các test policy, service, mapper, query builder và form với local binary, `--runInBand`.
- [ ] Đọc diff để xác nhận không có chỉnh sửa ngoài phạm vi và Cảnh báo Khách hàng không còn là input tự do.
- [ ] Chạy GitNexus `detect_changes` để xem luồng bị ảnh hưởng trước khi bàn giao.
