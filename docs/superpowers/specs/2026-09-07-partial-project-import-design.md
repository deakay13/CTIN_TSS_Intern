# Nhập các nhóm dự án đủ điều kiện

Thiết kế theo đề xuất đã được người dùng tiếp tục giao triển khai bằng coding-task-runner, sau đó chỉ định Antigravity. Chỉ thay đổi tính năng supportImport, không ghi dữ liệu thật hoặc triển khai.

## Hành vi

- Đối soát toàn bộ tập tin trước khi chọn phần nhập. Giữ cả nhóm mã dự án nếu bất kỳ dòng nào có lỗi chặn. Dự án độc lập, hợp lệ vẫn được nhập. Mã dự án trống không đủ cơ sở xác định nhóm nên được giữ lại, có hướng dẫn bổ sung.
- Kiểm tra tính nhất quán thiết bị theo serial trên toàn bộ nguồn trước khi lọc. Serial mâu thuẫn ở nhiều dự án giữ tất cả nhóm liên quan. Việc cùng serial xuất hiện nhiều nơi nhưng thông tin nhất quán không tự gây lỗi.
- Giữ quy tắc chuẩn hóa/bổ sung giá trị thiết bị từ toàn bộ nguồn của prepareProjectDeviceSource; truyền bản chuẩn hóa của các dòng đủ điều kiện cho service. Không sửa nguồn gốc dùng để xuất phần tạm giữ.
- Chỉ nhận phần đã có kết quả đối soát đầy đủ. Thiếu kết quả hoặc định danh dòng không rõ ràng không được mặc định hợp lệ. Các trạng thái new/link/fill/unchanged/conflict đều có thể đủ điều kiện; invalid không thể nhập. Cảnh báo khác SharePoint vẫn giữ giá trị hiện có. Ngày cập nhật nguồn trống vẫn không bắt buộc.
- Phân biệt kết quả đối soát với khả năng nhập. Dòng hợp lệ bị giữ do cùng dự án có lỗi phải có lý do và số dòng gây lỗi. Thông báo nhóm được giới hạn độ dài để không nhân bản hàng nghìn lỗi trên từng dòng.
- Trước xác nhận hiển thị số dòng và số dự án đủ điều kiện, số dòng/dự án tạm giữ. Nút nhập dùng số dòng đủ điều kiện trên toàn bộ tập tin, không phụ thuộc bộ lọc hoặc trang đang xem.
- Cho tải XLSX của toàn bộ nhóm tạm giữ: sheet Tổng hợp, 16 cột được parser hỗ trợ, số dòng Excel gốc, lý do tạm giữ. Giữ giá trị dưới dạng chuỗi, không tạo công thức. Có loading/error/retry khi xuất. Chọn lại tập tin luôn đối soát mới.
- Khi nhập xong, phân biệt thành công, thất bại lúc ghi, và tạm giữ. Lỗi ghi không được mô tả là chưa ghi gì vì service nhiều giai đoạn không có rollback.
- Lịch sử lưu nguồn cùng danh sách dòng tạm giữ trong snapshot optional, tương thích snapshot v1 cũ. Thống kê giữ số dòng toàn nguồn; các bộ đếm thành công/thất bại chỉ phản ánh phần đã thực hiện. Ghi chú tạm giữ sử dụng ErrorSummary (Note) đã có ở TSS_ImportBatches, đọc thành domain summary để hiển thị. Không đổi schema/choice. Giới hạn snapshot 10 MB giữ nguyên, lỗi lưu lịch sử không đổi kết quả nhập.

## Bất biến và phạm vi

Giữ RBAC, guard đang đối soát, chống nhấn hai lần, vô hiệu preview sau nhập, bảo toàn giá trị SharePoint và giới hạn 50 MB. Service kiểm tra lại tính hợp lệ nguồn/phân nhóm trước bất kỳ lệnh ghi nào; không chỉ mở nút trên UI. Không thêm dependency, sửa src/core, cấu hình, Git state hoặc tự chọn một giá trị ngày khi mâu thuẫn.

## Kiểm chứng

Kiểm thử dự án lỗi + dự án hợp lệ; serial xung đột xuyên dự án; canonical value từ nguồn chưa lọc; giữ cả dự án do một dòng lỗi; thiếu preview; tất cả lỗi; tất cả hợp lệ; giữ giá trị SharePoint; xuất rồi parse lại XLSX với dấu tiếng Việt, xuống dòng, số 0 đầu, nội dung bắt đầu dấu bằng; lỗi xuất/lỗi ghi/lỗi lịch sử; guard quyền và double submit. Kiểm tra production components và VM ở 390, 900, 1280 px, với SharePoint và quyền được giả lập.
