# MẪU ĐẶC TẢ TÍCH HỢP HỆ THỐNG (SYSTEM INTEGRATION SPECIFICATION)

---

## 1. TỔNG QUAN TÍCH HỢP
* **Tên tích hợp:** [Tên kết nối - VD: Đồng bộ thông tin dự án từ PMS]
* **Hệ thống liên kết:** [Hệ thống nguồn/đích - VD: PMS (Project Management System)]
* **Giao thức:** [API REST / Webhook / DB Sync / File Import]
* **Tần suất (Trigger):** [Thời điểm chạy - VD: Mỗi khi tải danh sách dự án (Realtime) hoặc Job chạy lúc 2h sáng hàng ngày]

---

## 2. KIẾN TRÚC & SƠ ĐỒ KẾT NỐI (SEQUENCE DIAGRAM)

```mermaid
sequenceDiagram
    participant SRM as Hệ thống SRM
    participant APC as Hệ thống APC (PMS)
    
    SRM->>APC: Request lấy trạng thái mã dự án (Gửi mã tham chiếu)
    APC-->>SRM: Response trả về trạng thái phê duyệt (Draft/Pending/Approved)
    Note over SRM: Nếu Approved, tự động cập nhật mã dự án chính thức
```

---

## 3. BẢNG ÁNH XẠ DỮ LIỆU (DATA MAPPING TABLE)

| Trường nguồn (PMS) | Kiểu dữ liệu | Trường đích (SRM) | Kiểu dữ liệu | Quy tắc ánh xạ / Chuyển đổi (Rules) |
|---|---|---|---|---|
| `Project_ID` | String | `ProjectCode` | String | Mã dự án chính thức từ APC |
| `Title` | String | `ProjectName` | String | Chuẩn hóa viết hoa chữ cái đầu, cắt khoảng trắng thừa |
| `Status` | Integer | `StatusId` | Lookup | 1 -> Mới tạo, 2 -> Đang thực hiện, 3 -> Hoàn thành |
| `PM_Email` | String | `LeaderId` | Person | Phân giải email thành SharePoint User ID |

---

## 4. QUY TẮC THỰC THI & XỬ LÝ LỖI (RULES & ERROR HANDLING)

### 4.1. Quy tắc ghi đè dữ liệu (Data Override)
* **Quy tắc:** [Ví dụ: Các trường đồng bộ từ PMS như Mã dự án chính thức, BU, AM sẽ ở trạng thái Read-Only trên giao diện SRM. Người dùng không được phép chỉnh sửa thủ công để đảm bảo tính nhất quán dữ liệu].

### 4.2. Xử lý lỗi kết nối & Rollback
* **Khi API gặp lỗi HTTP 429 (Too Many Requests):** Hệ thống thực hiện retry tối đa 3 lần với khoảng chờ (jitter) tăng dần (500ms -> 1000ms -> 2000ms).
* **Khi dữ liệu validate thất bại:** Hệ thống ghi nhận log lỗi chi tiết vào bảng lịch sử và giữ nguyên trạng thái cũ (rollback), không cập nhật nửa chừng làm sai lệch dữ liệu.
