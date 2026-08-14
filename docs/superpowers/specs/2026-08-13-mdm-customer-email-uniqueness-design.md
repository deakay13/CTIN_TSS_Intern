# Thiết kế xử lý email khách hàng trùng trong MDM

## Mục tiêu

Khi tạo hoặc cập nhật khách hàng, MDM phải báo lỗi tiếng Việt tại biểu mẫu nếu email đã thuộc về một khách hàng khác, thay vì hiển thị phản hồi JSON lỗi 500 của SharePoint.

## Quyết định

Giữ ràng buộc SharePoint `TSS_Customers.CustomerEmail` là bắt buộc và duy nhất. Chuẩn hóa email bằng `trim()` và so sánh không phân biệt hoa/thường. Không thay đổi dữ liệu SharePoint hoặc cấu hình cột.

## Luồng xử lý

`SupportCategoryManagementService.save` tải danh sách khách hàng hiện có, kiểm tra mã khách hàng như hiện tại, rồi kiểm tra email khi giá trị email khác rỗng. Bản ghi đang chỉnh sửa được loại trừ khỏi cả hai phép kiểm tra. Nếu trùng, service trả về thông báo `Email "..." đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.`; form giữ nguyên dữ liệu đã nhập và hiển thị thông báo này.

Repository tiếp tục là nơi ghi payload vào SharePoint. Khi SharePoint vẫn trả lỗi trùng do thao tác đồng thời hoặc dữ liệu thay đổi sau khi kiểm tra, repository chuyển lỗi trùng `CustomerEmail` thành cùng thông báo nghiệp vụ; các lỗi khác được giữ nguyên để không che khuất lỗi vận hành.

## Phạm vi mã nguồn

- `src/features/supportCatalog/services/SupportCategoryManagementService.ts`: kiểm tra trùng email và chuẩn hóa email trước khi gọi catalog.
- `src/features/supportCatalog/repositories/SupportCategoryRepository.ts`: chuyển lỗi trùng `CustomerEmail` của SharePoint thành thông báo nghiệp vụ.
- Các test đơn vị tương ứng: chứng minh chặn trước khi gọi ghi và chuyển đổi lỗi dự phòng từ SharePoint.

## Kiểm chứng

- Tạo mới với email đã tồn tại khác kiểu chữ/khoảng trắng: không gọi `saveCategory`, hiện lỗi tiếng Việt.
- Cập nhật chính khách hàng với email hiện tại: được phép.
- Cập nhật thành email của khách hàng khác: bị chặn.
- Nếu API SharePoint trả `SPDuplicateValuesFoundException` nhắc `CustomerEmail`: nhận thông báo nghiệp vụ, không có JSON thô.
- Các lỗi SharePoint khác vẫn được ném lại nguyên vẹn.
