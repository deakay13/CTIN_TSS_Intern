# Bộ Tài Liệu Đặc Tả Nghiệp Vụ BA (BA Document Kit)

Chào mừng bạn đến với bộ tài liệu đặc tả nghiệp vụ BA của hệ thống **CTIN-SRM (Status & Report Management)**. Thư mục này đã gom toàn bộ các tài liệu đặc tả chức năng, quy tắc nghiệp vụ, ma trận phân quyền, luồng màn hình, thông điệp hệ thống và các biểu mẫu (templates) vào một nơi duy nhất để bạn dễ dàng tìm kiếm và biên soạn tài liệu BA chính thức.

---

## 📂 Danh Sách Tài Liệu Đặc Tả & Nghiệp Vụ

| Tên File | Mô Tả Nghiệp Vụ | Link Truy Cập Nhanh |
|:---|:---|:---|
| 📑 **srm_srs_specification.md** | **Tài liệu cốt lõi (SRS)**: Chứa danh sách Actors, phân quyền dữ liệu, yêu cầu chức năng (FR), quy tắc nghiệp vụ (BR) và Từ điển dữ liệu (Data Dictionary) của 8 bảng SharePoint (bao gồm cả danh mục phản hồi/logs). | [Xem chi tiết](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/srm_srs_specification.md) |
| 🔗 **moi_quan_he_giua_cac_feature.md** | **Giao thoa nghiệp vụ**: Đặc tả các ràng buộc nghiệp vụ chéo giữa các Feature (như cơ chế cascade khi xóa danh mục, hàng đợi khóa tuần tự worklog, thứ tự chạy import...). | [Xem chi tiết](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/moi_quan_he_giua_cac_feature.md) |
| 🗺️ **screen_flow.md** | **Sơ đồ luồng màn hình**: Luồng di chuyển màn hình và tương tác của người dùng từ Dashboard chính đến các popup/modal. | [Xem chi tiết](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/screen_flow.md) |
| 💬 **system_messages.md** | **Thông điệp hệ thống**: Quản lý tập trung toàn bộ các thông báo validate, cảnh báo dữ liệu chưa lưu, alert thành công/thất bại và confirm dialogs. | [Xem chi tiết](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/system_messages.md) |
| 🛡️ **srm_permission_matrix.md** | **Ma trận phân quyền**: Chi tiết quyền thực thi chức năng theo từng Actor (Manager, UnitManager, Employee). | [Xem chi tiết](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/srm_permission_matrix.md) |
| 📘 **huong_dan_viet_tai_lieu_ba.md** | **Hướng dẫn viết tài liệu BA**: Hướng dẫn cấu trúc ghép nối tài liệu và cách reverse-engineering code để trích xuất quy tắc nghiệp vụ (BR) mới. | [Xem chi tiết](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/huong_dan_viet_tai_lieu_ba.md) |

---

## 📄 Thư Mục Mẫu (Templates) Cho BA

Thư mục [Templates/](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates) chứa các biểu mẫu Markdown tiêu chuẩn giúp bạn soạn thảo chi tiết hơn khi cần:

*   📝 **[use_case_template.md](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates/use_case_template.md)**: Biểu mẫu viết đặc tả Use Case chi tiết (luồng chính, luồng phụ, ngoại lệ).
*   🔌 **[integration_spec_template.md](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates/integration_spec_template.md)**: Biểu mẫu đặc tả tích hợp API và ánh xạ dữ liệu (Data Mapping) với hệ thống APC/HRM.
*   ✅ **[uat_test_case_template.md](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates/uat_test_case_template.md)**: Biểu mẫu kịch bản kiểm thử nghiệm thu người dùng (UAT) phục vụ kiểm định chất lượng phần mềm.
