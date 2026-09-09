# Năng lực theo Lĩnh vực, Chuyên môn và Công nghệ

Người dùng đã duyệt thiết kế trong task “Đánh giá thông báo lỗi gán nhóm” bằng yêu cầu “làm nhé”.

## Hành vi được duyệt

- Lĩnh vực bắt buộc trên form; Chuyên môn và Công nghệ tùy chọn. Một dòng chỉ có Lĩnh vực vẫn lưu được. Giữ thêm nhiều dòng và các trường Nhân sự, Khu vực, ngày hiệu lực, trạng thái; giữ giá trị cấp hỗ trợ tương thích hiện có.
- Công nghệ phải thuộc Chuyên môn, Chuyên môn phải thuộc Lĩnh vực. Đổi cha xóa con không phù hợp. Không tự sinh bản ghi cho mọi Chuyên môn thuộc Lĩnh vực.
- Năng lực cấp Lĩnh vực đủ để xét ticket chỉ chọn Lĩnh vực, nhưng không đủ khi ticket yêu cầu Chuyên môn cụ thể. Khu vực, Dự án, thời gian hiệu lực và thành viên hoạt động vẫn được kiểm tra.
- Công nghệ được lưu trong hồ sơ; không thêm điều kiện bắt buộc khớp Công nghệ khi phân bổ ticket. Giữ quy tắc xếp hạng Công nghệ của task phân bổ vừa hoàn tất.
- Nhân viên có năng lực cấp Lĩnh vực hợp lệ được công nhận khi cấu hình nhóm. Hiển thị “Chưa khai báo” cho chi tiết còn thiếu, không gọi là “Tất cả”.

## Thiết kế dữ liệu và tương thích

Thêm Lookup DomainId và TechnologyId tại TSS_EmployeeCapabilities bằng migration riêng có dry-run, kiểm tra đích lookup và hậu kiểm; SpecializationId không bắt buộc. DomainId không bắt buộc ở cấp SharePoint để các dòng cũ còn đọc được; form và service xác thực lĩnh vực bắt buộc cho bản ghi cấp Lĩnh vực. Dòng cũ chỉ có SpecializationId được suy ra DomainId. Không sửa snapshot schema như thể đã chạy migration, không sửa dữ liệu sản xuất tự động.

Draft tiếp tục nhận specializationId từ các caller cũ; domainId có thể được suy ra ở service khi có Chuyên môn. Dòng mới lưu DomainId tường minh; Công nghệ cần cha hợp lệ. Giữ khóa Chuyên môn cũ; khóa Lĩnh vực/Công nghệ phân biệt mức khai báo và khu vực. Không tạo trùng cùng nhân viên/phạm vi/khu vực; cho phép bản ghi cấp Lĩnh vực tồn tại cùng bản ghi Chuyên môn chi tiết. Giữ định danh bản ghi bất biến khi sửa như hiện tại.

ADM trả thêm domainIds bên cạnh specializationIds cho ứng viên; gateway ánh xạ sang domains trong DTO của TKT. Bộ lọc lĩnh vực đọc cả domain trực tiếp và cha của specialization, bộ lọc chuyên môn chỉ đọc specialization thực sự. Coverage nhóm có nhóm dòng Lĩnh vực riêng, không giả tạo Chuyên môn.

## Giao diện và xác minh

Mỗi dòng có Lĩnh vực cả hàng, Chuyên môn/Công nghệ cạnh nhau ở tablet/desktop và xếp dọc ở mobile. Dùng React 17, Fluent UI v8 và thành phần dùng chung sẵn có; src/core chỉ đọc. Test lưu chỉ Lĩnh vực, nhiều dòng, lineage, trùng, dữ liệu cũ, hiệu lực, nhóm, cả hai cách phân bổ và xóa tiêu chí; kiểm tra 375/900/1440px. Không commit, deploy, thay dependency hay ghi live SharePoint trong phần thay đổi source.
