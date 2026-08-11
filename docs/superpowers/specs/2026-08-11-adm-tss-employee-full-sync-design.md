---
title: "Đồng bộ toàn bộ nhân sự TK vào TSS"
date: 2026-08-11
status: pending-spec-review
---

# Thiết kế: Đồng bộ toàn bộ nhân sự TK vào TSS

## Bối cảnh

Trong ADM > Nhân sự TSS, nút Đồng bộ hiện mở HrmSyncPanel để ADM tìm và chọn từng nhân sự trước khi phân bổ vào TSS. Điều này không phù hợp khi cần cập nhật lại toàn bộ danh sách thuộc Trung tâm/đơn vị TK từ TestSite.

HrmSyncPanel vẫn còn được dùng trong luồng quản lý đội hỗ trợ. Thay đổi này chỉ thay thế hành vi của nút Đồng bộ trong tab Nhân sự TSS.

## Mục tiêu

- Khi ADM xác nhận Đồng bộ, đối soát toàn bộ nhân sự thuộc cây Trung tâm/đơn vị TK từ TestSite với TSS_Employees.
- Không mở panel chọn từng nhân sự từ tab Nhân sự TSS.
- Tạo mới, cập nhật hoặc chuyển Inactive theo quy tắc nghiệp vụ đã duyệt.
- Giữ nguyên vai trò TSS và trạng thái Inactive do ADM chủ động thiết lập.
- Báo cáo rõ kết quả, cảnh báo an toàn và lỗi có thể thử lại.

## Quyết định

Áp dụng use case đồng bộ đối soát toàn bộ ở tầng Service. Màn hình chỉ xác nhận thao tác và hiển thị trạng thái; Service điều phối dữ liệu, policy quyết định hành động, Repository thực hiện đọc/ghi SharePoint.

Nguồn dữ liệu tiếp tục là danh sách LST_Employees của TestSite, được giới hạn bằng cây phòng ban có gốc là Trung tâm/đơn vị TK đang cấu hình và các đơn vị con. Mỗi lượt đồng bộ phải đọc mới cả LST_Departments và LST_Employees qua ListRepository cục bộ trong SharePointHrmReadRepository, rồi dùng HrmCenterDirectoryService để xác định cây TK. Không dùng cache tĩnh của DepartmentRepository cho lượt đồng bộ này và không sửa src/core. Khi lấy tên nhân sự, ưu tiên Title của LST_Employees trước Account.Title theo quy tắc dự án.

## Kiến trúc

Luồng trách nhiệm:

TssEmployeeListPanel
→ TssEmployeeViewModel
→ SupportOrganizationService
→ TssEmployeeSynchronizationPolicy
→ IHrmReadRepository, ITssEmployeeRepository và ISupportTeamRepository

- TssEmployeeListPanel hiển thị hộp xác nhận ngắn; không render HrmSyncPanel tại tab này.
- TssEmployeeViewModel giữ isSynchronizing, kết quả lượt đồng bộ và thông báo lỗi; sau khi chạy xong tải lại bảng.
- SupportOrganizationService kiểm tra quyền ADM_EMPLOYEE_SYNC, đọc snapshot nguồn và đích một lần, điều phối policy và ghi dữ liệu.
- TssEmployeeSynchronizationPolicy là policy thuần, tạo kế hoạch create, update, deactivate hoặc skip từ snapshot nguồn và bản ghi TSS hiện có.
- DeactivationSafetyPolicy tiếp tục là cổng bắt buộc trước mọi lần chuyển Inactive.
- HrmSyncPanel và các API chọn/phân bổ từng người vẫn giữ nguyên cho SupportTeamMasterDetailPanel.

IHrmReadRepository có thêm API lấy toàn bộ snapshot thuộc phạm vi TK, không dùng API tìm kiếm của UI làm contract đồng bộ. Bản cài đặt SharePoint dùng truy vấn phân trang mới cho mỗi lượt, không dùng top từ 5000 trở lên, và chọn/expand đầy đủ thuộc tính con của cột Person/Lookup cần đọc. API tìm kiếm hiện có của HrmSyncPanel vẫn giữ đường đi cũ; chỉ API đồng bộ toàn bộ bắt buộc đọc mới. ITssEmployeeRepository có thêm API snapshot nghiêm ngặt cho use case đồng bộ: API này phải ném lỗi đọc thay vì trả mảng rỗng, để Service không hiểu nhầm lỗi SharePoint là bảng TSS trống. Hành vi mềm của getAll hiện có giữ nguyên cho các consumer cũ; add và update tiếp tục được dùng để ghi, với serialization update chỉ mở rộng cho các trường nguồn cần đồng bộ.

## Luồng dữ liệu

1. ADM bấm Đồng bộ và xác nhận trong hộp thoại.
2. ViewModel chuyển sang trạng thái đang đồng bộ và gọi Service.
3. Service kiểm tra ADM_EMPLOYEE_SYNC trước khi truy cập Repository.
4. IHrmReadRepository đọc mới một snapshot đầy đủ nhân sự trong cây TK từ TestSite, gồm trạng thái làm việc.
5. Service đọc một snapshot nghiêm ngặt đầy đủ TSS_Employees; lỗi đọc dừng lượt trước khi có ghi dữ liệu.
6. Policy chuẩn hoá mã nhân viên và lập kế hoạch đồng bộ.
7. Service ghi từng thay đổi, áp dụng DeactivationSafetyPolicy trước lệnh deactivate, rồi trả về kết quả tổng hợp.
8. ViewModel tải lại bảng và hiển thị kết quả.

Mã nhân viên là khoá đối soát, so sánh không phân biệt hoa/thường. Bản ghi nguồn thiếu mã nhân viên hoặc email, hoặc có mã trùng trong cùng snapshot, không được ghi để tránh tạo trùng và phải xuất hiện trong kết quả lỗi.

## Quy tắc nghiệp vụ

| Trạng thái nguồn TestSite | Bản ghi TSS | Hành động |
| --- | --- | --- |
| Active hoặc Probation | Chưa có | Tạo Active với vai trò Employee. |
| Active hoặc Probation | Đã có Active | Cập nhật các trường nguồn, giữ nguyên vai trò. |
| Active hoặc Probation | Đã có Inactive do ADM đặt | Cập nhật các trường nguồn, giữ Inactive và vai trò hiện có. |
| OnLeave, Resigned hoặc Retired | Đã có | Cập nhật trường nguồn, sau đó chuyển Inactive nếu policy cho phép. |
| OnLeave, Resigned hoặc Retired | Chưa có | Không tạo mới. |
| Không còn trong snapshot cây TK | Đã có | Chuyển Inactive nếu policy cho phép. |
| Cần chuyển Inactive nhưng là Trưởng nhóm chính của đội Active | Đã có | Không đổi trạng thái; thêm cảnh báo yêu cầu chỉ định Trưởng nhóm chính mới rồi chạy lại đồng bộ. |

Các trường do nguồn sở hữu là họ tên, email/UPN, chức danh, đơn vị và vùng theo các cột TSS_Employees hiện có. Đồng bộ không ghi đè vai trò TSS. Lượt đồng bộ cũng không tự kích hoạt lại bản ghi Inactive do ADM đã đặt.

## Trải nghiệm giao diện

- Nút Đồng bộ không mở panel chọn người.
- Hộp xác nhận mô tả rằng hệ thống sẽ đồng bộ toàn bộ nhân sự thuộc TK; thao tác Huỷ không ghi dữ liệu.
- Trong lúc chạy, nút Đồng bộ và nút xác nhận bị vô hiệu hoá, có chỉ báo tải và thông báo tiến trình có chữ.
- Khi xong, hiển thị kết quả gồm số tạo mới, cập nhật, chuyển Inactive, bỏ qua dữ liệu nguồn không hợp lệ, cảnh báo cần xử lý và lỗi kỹ thuật.
- Kết quả lỗi toàn phần hoặc một phần có nút Thử lại. Chạy lại an toàn vì đối soát theo mã nhân viên và không tạo bản ghi trùng.
- Trạng thái không chỉ biểu đạt bằng màu; điều khiển có accessible name và focus rõ ràng.
- Kiểm tra bố cục mobile (<=768px), tablet (769px–1024px) và desktop (>=1025px).

## Xử lý lỗi

| Tình huống | Hành vi |
| --- | --- |
| Không đọc được TestSite hoặc TSS_Employees trước khi ghi | Không ghi thay đổi; hiển thị lỗi cùng nút Thử lại. |
| Một bản ghi nguồn không hợp lệ hoặc trùng mã | Bỏ qua bản ghi đó, tiếp tục các bản ghi khác và ghi nhận vào kết quả. |
| Một lần ghi SharePoint thất bại | Tiếp tục các bản ghi độc lập còn lại, báo lỗi chi tiết trong kết quả và cho phép chạy lại. |
| Policy chặn deactivate Trưởng nhóm chính | Không đổi trạng thái người đó, đưa vào cảnh báo có hướng dẫn xử lý. |
| ADM bấm lặp hoặc hộp xác nhận đang chạy | Không khởi tạo lượt thứ hai trong cùng ViewModel. |

SharePoint không cung cấp transaction cho toàn bộ lượt đồng bộ. Vì vậy lượt có lỗi một phần là trạng thái hợp lệ, và thao tác chạy lại phải bù các bản ghi thất bại mà không làm trùng dữ liệu.

## Phạm vi file dự kiến

- src/features/supportOrganization/ui/components/TssEmployeeListPanel.tsx: thay panel chọn nhân sự bằng xác nhận, trạng thái chạy và kết quả.
- src/features/supportOrganization/ui/viewModels/TssEmployeeViewModel.ts: thêm command đồng bộ toàn bộ, state và kết quả.
- src/features/supportOrganization/services/SupportOrganizationService.ts: điều phối use case và kiểm tra quyền.
- src/features/supportOrganization/domain/policies/TssEmployeeSynchronizationPolicy.ts: policy thuần cho kế hoạch đồng bộ.
- src/features/supportOrganization/repositories/IHrmReadRepository.ts, SharePointHrmReadRepository.ts và mocks: API snapshot toàn bộ nhân sự TK.
- src/features/supportOrganization/repositories/ITssEmployeeRepository.ts, SharePointTssEmployeeRepository.ts và mocks: API snapshot nghiêm ngặt và persist các trường nguồn cần cập nhật trong TSS_Employees.
- test/features/supportOrganization/services/SupportOrganizationService.test.ts: quy tắc đối soát, RBAC, an toàn deactivate và lỗi một phần.
- test/features/supportOrganization/ui/TssEmployeeViewModel.test.ts: loading, kết quả và reload bảng.
- Test mới cho TssEmployeeSynchronizationPolicy: toàn bộ ma trận quyết định.

Không sửa src/core, HrmSyncPanel, SupportTeamMasterDetailPanel, schema SharePoint, file môi trường hoặc dependency.

## Tiêu chí chấp nhận và kiểm thử

1. Bấm Đồng bộ tại Nhân sự TSS chỉ mở hộp xác nhận, không mở panel chọn nhân sự.
2. Hộp xác nhận bị vô hiệu hoá trong lúc chạy và không có hai lượt đồng bộ đồng thời trong cùng ViewModel.
3. Chỉ nhân sự thuộc cây TK từ TestSite được xét trong snapshot nguồn.
4. Nhân sự Active hoặc Probation mới được tạo Active với vai trò Employee.
5. Bản ghi hiện có được cập nhật trường nguồn nhưng không bị ghi đè vai trò hoặc Inactive do ADM đặt.
6. Nhân sự OnLeave, Resigned, Retired hoặc rời phạm vi TK được chuyển Inactive khi không vướng policy.
7. Trưởng nhóm chính của đội Active không bị tự vô hiệu hoá; kết quả nêu rõ việc cần làm.
8. Lỗi đọc nguồn hoặc snapshot TSS nghiêm ngặt không tạo bất kỳ thay đổi nào; lỗi từng bản ghi không chặn các bản ghi độc lập.
9. Chạy lại cùng dữ liệu nguồn không tạo bản ghi trùng.
10. Lượt đồng bộ tiếp theo đọc snapshot mới từ TestSite thay vì dùng dữ liệu cache của lượt trước.
11. Chạy unit test liên quan, kiểm tra TypeScript/SPFx và kiểm tra layout tại ba breakpoint bắt buộc.

## Ngoài phạm vi

- Xoá bản ghi TSS_Employees hoặc thay đổi schema SharePoint.
- Tự động kích hoạt lại nhân sự Inactive do ADM đặt.
- Tự động thay Trưởng nhóm chính hoặc sửa thành viên đội hỗ trợ.
- Thay đổi luồng phân bổ thủ công trong HrmSyncPanel.
- Thêm dependency, cơ chế background job hoặc khoá đồng bộ phân tán.
