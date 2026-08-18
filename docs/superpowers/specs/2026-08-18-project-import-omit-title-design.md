# Bỏ ánh xạ ProjectCode vào Title khi import Project

## Mục tiêu

Không gửi trường `Title` khi import tạo mới hoặc cập nhật `TSS_Projects`. `ProjectCode` tiếp tục là khóa đối chiếu và được ghi vào trường `ProjectCode`.

## Thiết kế

Chỉnh duy nhất payload trong `ProjectDataImportService._importProjects`:

- Xóa thuộc tính `Title: r.projectCode`.
- Giữ nguyên các thuộc tính Project còn lại, lookup Customer/Vendor/Device và luồng tạo/cập nhật theo `ProjectCode`.
- Không thay đổi parser, UI, schema SharePoint hoặc hành vi import khác.

Schema SharePoint đã kiểm tra xác nhận `TSS_Projects.Title` là trường không bắt buộc (`required: false`), nên payload tạo mới vẫn hợp lệ khi không có `Title`.

## Xử lý lỗi

Không bổ sung xử lý lỗi. Mọi phản hồi lỗi từ SharePoint giữ nguyên cơ chế hiện có.

## Kiểm thử

- Bổ sung hoặc cập nhật unit test cho payload tạo mới/cập nhật Project, xác nhận payload không chứa key `Title` và vẫn có `ProjectCode`.
- Chạy đúng test import liên quan bằng Jest local binary.

## Phạm vi

- Sửa: `src/features/supportImport/services/ProjectDataImportService.ts`.
- Test chỉ được thêm nếu feature đã có vị trí test phù hợp; không tạo refactor hoặc dependency mới.
