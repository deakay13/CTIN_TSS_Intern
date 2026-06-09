# MẪU KỊCH BẢN KIỂM THỬ UAT (USER ACCEPTANCE TEST CASE TEMPLATE)

---

## 1. THÔNG TIN KỊCH BẢN
* **Mã kịch bản (Scenario ID):** [VD: UAT-PRJ-01]
* **Tên kịch bản:** [VD: Tạo mới Dự án nội bộ và kiểm tra sinh mã tự động]
* **Chức năng liên quan:** [Feature PRJ - Quản lý dự án]
* **Vai trò thực hiện (Actor):** [Manager / Unit Manager]

---

## 2. DỮ LIỆU ĐẦU VÀO CẦN CHUẨN BỊ (TEST DATA)
* Tài khoản Manager đăng nhập hệ thống thành công.
* Thông tin dự án mẫu cần tạo:
  - Tên dự án: `Dự án Thử nghiệm UAT 2026`
  - Business Unit (BU): `GP`
  - Account Manager (AM): `trinhhuukhoi@ctin.vn`
  - Công nghệ: chọn `Công nghệ` -> `React`

---

## 3. CÁC BƯỚC THỰC HIỆN & KẾT QUẢ MONG ĐỢI (TEST STEPS)

| Bước | Thao tác thực hiện (Action) | Kết quả mong đợi (Expected Result) | Trạng thái thực tế (Pass/Fail) | Ghi chú (Notes) |
|---|---|---|---|---|
| 1 | Truy cập menu "Quản lý Dự án" và click nút "Tạo mới" | Form tạo mới dự án hiển thị với đầy đủ các trường thông tin trống | | |
| 2 | Nhập đầy đủ thông tin mẫu đã chuẩn bị và click "Lưu" | Hệ thống lưu thành công, tự động sinh mã dự án có định dạng `GPKHOITH26[NNN]` | | |
| 3 | Mở lại danh sách dự án, tìm kiếm theo tên dự án vừa tạo | Dự án hiển thị trong danh sách với mã nội bộ vừa sinh, thông tin hiển thị chính xác | | |
| 4 | [Kiểm tra các trường hợp lỗi...] | Hệ thống báo lỗi "Tên dự án là bắt buộc" khi để trống | | |

---

## 4. CHỮ KÝ XÁC NHẬN NGHIỆM THU
* **Người thực hiện kiểm thử (Tester):** [Họ tên & Chữ ký] - Ngày thực hiện: [../../....]
* **Người phê duyệt nghiệm thu (PO/Client):** [Họ tên & Chữ ký] - Ngày phê duyệt: [../../....]
* **Kết luận chung:** [Đạt yêu cầu nghiệm thu (Approve) / Cần chỉnh sửa thêm (Reject)]
