# MẪU ĐẶC TẢ USE CASE CHI TIẾT (USE CASE SPECIFICATION)

---

## 1. THÔNG TIN CHUNG
* **Tên Use Case:** [Tên hành động nghiệp vụ - VD: Tạo mới Nhật ký công việc]
* **Mã Use Case:** [Mã số - VD: UC-REP-02]
* **Tác nhân (Actors):** [Employee / Unit Manager / Manager / System]
* **Mô tả ngắn:** [Tóm tắt ngắn gọn mục đích và kết quả của Use Case này]

---

## 2. ĐIỀU KIỆN & KÍCH HOẠT
* **Điều kiện tiên quyết (Pre-conditions):** [Hệ thống cần ở trạng thái nào trước khi thực hiện - VD: Người dùng đã đăng nhập và thuộc nhóm TVGP]
* **Điều kiện sau khi hoàn thành (Post-conditions):** [Kết quả sau khi chạy thành công - VD: Bản ghi worklog được lưu, LST_Reports được cập nhật tổng hợp]
* **Tác nhân kích hoạt (Trigger):** [Hành động kích hoạt - VD: Người dùng click nút "Tạo mới worklog"]

---

## 3. LUỒNG XỬ LÝ CHÍNH (MAIN FLOW)

| Bước | Hành động của Tác nhân (Actor Action) | Phản hồi của Hệ thống (System Response) |
|---|---|---|
| 1 | Người dùng click vào nút [Hành động] | Hiển thị màn hình/form tương ứng |
| 2 | Người dùng điền các thông tin bắt buộc gồm: [Trường A], [Trường B] | Hệ thống tự động điền/gợi ý các thông tin [Trường C] (nếu có) |
| 3 | Người dùng bấm nút [Lưu/Hoàn tất] | Kiểm tra hợp lệ dữ liệu (Validation) |
| 4 | [Tiếp tục luồng...] | Lưu thông tin vào Cơ sở dữ liệu và hiển thị thông báo thành công |

---

## 4. LUỒNG PHỤ / LUỒNG THAY THẾ (ALTERNATIVE FLOWS)

### 4.1. Luồng phụ A: [Tên luồng phụ - VD: Chọn dự án tự động điền danh mục]
* **Điều kiện kích hoạt:** [VD: Người dùng chọn loại hoạt động là "Dự án"]
* **Các bước thực hiện:**
  1. Hệ thống truy vấn thông tin dự án đã chọn từ `LST_Projects`.
  2. Tự động điền các trường `Technologies`, `Milestone`, `Status` vào form.
  3. Khóa các trường này (chỉ đọc) hoặc cho phép sửa tùy theo cấu hình Business Rule.

---

## 5. LUỒNG NGOẠI LỆ (EXCEPTION FLOWS)

### 5.1. Luồng ngoại lệ A: Dữ liệu không hợp lệ (Validation Failure)
* **Điều kiện kích hoạt:** [VD: Thiếu trường bắt buộc hoặc Effort vượt quá giới hạn]
* **Các bước thực hiện:**
  1. Hệ thống dừng lưu dữ liệu.
  2. Đánh dấu đỏ các trường bị lỗi trên giao diện.
  3. Hiển thị thông báo lỗi chi tiết tương ứng từ [Danh mục thông điệp lỗi].
  4. Cho phép người dùng chỉnh sửa lại dữ liệu hoặc bấm "Hủy" để thoát.

---

## 6. CÁC QUY TẮC NGHIỆP VỤ ÁP DỤNG (BUSINESS RULES)
* **[Mã BR - Tên BR]:** [Tóm tắt nội dung quy tắc - VD: REP-BR-10: Thời lượng effort giới hạn từ 0.5 đến 7 ngày]
