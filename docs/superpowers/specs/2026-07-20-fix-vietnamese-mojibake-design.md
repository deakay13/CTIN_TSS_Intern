# Thiết kế sửa lỗi tiếng Việt trong source SRM

## Mục tiêu

Loại bỏ toàn bộ chuỗi tiếng Việt bị mojibake trong thư mục `src` mà không thay đổi logic nghiệp vụ, cấu trúc dữ liệu hoặc dữ liệu hiện có trên SharePoint.

## Phạm vi đã xác định

- Quét toàn bộ các file mã nguồn `*.ts`, `*.tsx`, `*.scss` và `*.json` dưới `src` bằng mẫu ký tự mojibake.
- Kết quả hiện tại cho thấy các chuỗi lỗi nằm trong `src/features/projects/viewmodels/useProjectFormVM.ts`.
- Các chuỗi bị ảnh hưởng gồm comment, thông báo validation, lỗi tải dữ liệu, toast, cảnh báo xác nhận và nội dung lịch sử dự án.
- Không sửa các chuỗi tiếng Việt hợp lệ ở file khác.
- Không sửa dữ liệu `Histories` đã được lưu trên SharePoint trước thời điểm triển khai.

## Cách xử lý

1. Thay từng chuỗi mojibake đã xác định bằng câu tiếng Việt UTF-8 tương ứng.
2. Giữ nguyên biểu thức, điều kiện, payload và luồng gọi service.
3. Giữ file ở UTF-8; không chuyển mã tự động toàn bộ file.
4. Quét lại toàn bộ `src` sau khi sửa để đảm bảo không còn mẫu mojibake.

## Kiểm chứng

- Kiểm tra các thông báo bắt buộc của form BU, AM, khách hàng, công nghệ, giai đoạn và kết quả.
- Kiểm tra các toast tạo/cập nhật, cảnh báo xung đột và cảnh báo gỡ người quản lý.
- Kiểm tra nội dung lịch sử mới được tạo có dấu tiếng Việt và ký hiệu `•`, `➔` đúng.
- Chạy `npx tsc -p tsconfig.json --noEmit`.
- Chạy test hiện có nếu môi trường Jest hoạt động; nếu không, báo rõ lỗi môi trường thay vì khẳng định test đã đạt.

## Tác động dữ liệu

- Không đọc sửa hàng loạt và không migration dữ liệu SharePoint.
- Những lần tạo/cập nhật dự án sau khi triển khai sẽ ghi lịch sử bằng tiếng Việt đúng.
- Lịch sử cũ đã lưu sai vẫn giữ nguyên và chỉ được xử lý bằng một tác vụ migration riêng nếu sau này có yêu cầu.

## Ngoài phạm vi

- Không thay đổi quyền Manager/UnitManager.
- Không thay đổi quy tắc sinh hoặc sửa mã nội bộ.
- Không chạy lệnh Git.
