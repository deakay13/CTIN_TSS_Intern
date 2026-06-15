# HƯỚNG DẪN TỐI ƯU HÓA HÌNH ẢNH & TRẢI NGHIỆM MOBILE (MOBILE OPTIMIZATION & RESPONSIVENESS GUIDE)
## Hệ thống CTIN-SRM – Status & Report Management

Tài liệu này tổng hợp toàn bộ các kỹ thuật tối ưu giao diện, chống rung lắc, xử lý tương tác chạm (touch) và tối ưu hóa hiệu năng render trên các thiết bị di động (Mobile/Tablet) cũng như ứng dụng Microsoft Teams Mobile trong dự án CTIN-SRM.

---

## 1. ỔN ĐỊNH VIEWPORT & TRÁNH RUNG LẮC CHIỀU CAO (VIEWPORT STABILIZATION)

### 🔍 Vấn đề trên trình duyệt di động:
*   Đơn vị `100vh` (Viewport Height) truyền thống trên trình duyệt Safari (iOS) hay Chrome (Android) sẽ bị thay đổi liên tục khi thanh địa chỉ (Address Bar) ẩn hoặc hiện trong quá trình cuộn trang. Điều này gây ra hiện tượng giao diện bị giật, rung lắc hoặc lệch vị trí các nút cố định.

### 🛠️ Giải pháp triển khai tại [Srm.module.scss](file:///d:/CTIN-SRM/ctin-srm/src/webparts/srm/Srm.module.scss#L421-L436):
*   **Sử dụng đơn vị `svh` (Small Viewport Height):** Đơn vị chiều cao tĩnh, không đổi khi thanh địa chỉ di chuyển.
*   **Hạn chế `100vh` trên Mobile:** Thiết lập lại chiều cao tự động `height: auto` và vô hiệu hóa cuộn ngoài ý muốn:
```scss
@media (max-width: 768px) {
  .srm {
    min-height: 0;
    overflow-x: hidden;
  }
  .contentArea {
    height: auto;
    min-height: calc(100svh - 56px); // Sử dụng svh để ổn định giao diện
    overflow: visible;
    overscroll-behavior: none; // Ngăn chặn hiệu ứng nảy (pull-to-refresh) gây rung lắc
  }
}
```

---

## 2. CƠ CHẾ PHẢN HỒI ĐỘNG CHẠM CẢM ỨNG (TOUCH INTERACTIVE FEEDBACK)

### 🔍 Vấn đề với sự kiện Hover:
*   Thiết bị di động không có con trỏ chuột. Khi người dùng chạm (tap) vào một phần tử có thuộc tính `:hover`, trình duyệt di động sẽ giả lập trạng thái hover đó và giữ nguyên (bị kẹt trạng thái hover) cho đến khi người dùng chạm vào một nơi khác. Điều này làm giao diện trông rất thiếu tự nhiên.

### 🛠️ Giải pháp tách biệt Hover bằng Media Query tại [Srm.module.scss](file:///d:/CTIN-SRM/ctin-srm/src/webparts/srm/Srm.module.scss#L195-L207):
*   Sử dụng `@media (hover: none)` để nhận diện thiết bị màn hình cảm ứng không hỗ trợ hover.
*   Tắt hoàn toàn hiệu ứng chuyển màu hoặc phóng to khi hover trên mobile.
*   Sử dụng sự kiện trạng thái `:active` để tạo hiệu ứng đàn hồi (Tactile Feedback) tức thì khi ngón tay chạm xuống:
```scss
@media (hover: none) {
  .featureCard:hover {
    transform: none;
    border-color: transparent;
  }
  .featureCard:active {
    transform: scale(0.97); // Hiệu ứng co lại nhẹ khi nhấn giữ ngón tay
    box-shadow: 0 2px 4px -1px rgba(0, 0, 0, 0.08);
    transition: transform 0.1s ease;
  }
}
```

---

## 3. CÔ LẬP VÙNG THAY ĐỔI BỐ CỤC (LAYOUT ISOLATION FOR CHARTS & TABLES)

### 🔍 Vấn đề hiệu năng:
*   Màn hình Mobile thường có tài nguyên phần cứng hạn chế. Các biểu đồ lớn (ApexCharts) và bảng dữ liệu cuộn ngang khi hiển thị lại (re-render) hoặc thay đổi kích thước sẽ bắt trình duyệt tính toán lại toàn bộ Layout của trang (Reflow/Repaint), gây đơ giật khi cuộn trang.

### 🛠️ Giải pháp cô lập bằng thuộc tính `contain` tại [Srm.module.scss](file:///d:/CTIN-SRM/ctin-srm/src/webparts/srm/Srm.module.scss#L437-L442):
*   Sử dụng thuộc tính CSS CSS Containment để thông báo cho trình duyệt biết khu vực nội dung chính độc lập hoàn toàn với phần còn lại của ứng dụng:
```scss
.mainContent {
  overflow: visible;
  contain: layout style; // Chỉ dẫn trình duyệt không tính toán lại layout toàn bộ trang khi chart re-render
  overflow-x: hidden;
}
```

---

## 4. DESIGN SYSTEM THÍCH ỨNG TRÊN MOBILE (RESPONSIVE COMPONENTS)

Hệ thống SRM áp dụng các quy chuẩn thiết kế Responsive đồng bộ trên tất cả các trang:

### A. Sidebar dạng Off-Canvas
*   Trên màn hình Desktop, Sidebar hiển thị cố định bên trái màn hình.
*   Trên Mobile (`< 768px`), Sidebar tự động thu gọn thành menu trượt (Off-canvas) trồi lên trên cùng, đi kèm một lớp làm mờ phía sau (`.sidebarOverlay`) có hiệu ứng blur kính mờ (`backdrop-filter: blur(4px)`) để tập trung sự chú ý của người dùng. Chạm vào vùng mờ này sẽ tự động đóng menu.

### B. Tự động thu gọn bảng dữ liệu (Data Table Scrolling)
*   Để tránh làm vỡ khung màn hình, các bảng chấm công (Worklog List) và báo cáo tuần được bọc trong một thẻ container có cơ chế cuộn ngang thông minh (`overflow-x: auto`) kết hợp các cột cố định (Sticky Columns) cho các trường thông tin cốt lõi (nhu Tên nhân sự).

### C. Co giãn lưới linh hoạt (Responsive Grid)
*   Bố cục 3 cột ở màn hình chính được tự động chuyển thành lưới co giãn hoặc xếp chồng 1 cột tùy kích thước thiết bị:
```scss
.featureGrid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  @media (max-width: 768px) {
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: 14px;
  }
}
```

---

## 5. TỐI ƯU HÓA HOẠT ĐỘNG TRÊN TEAMS MOBILE

Khi chạy bên trong ứng dụng **Microsoft Teams Mobile Client**:
*   Ứng dụng nhận diện ngữ cảnh thông qua thư viện `@microsoft/teams-js` và gán class `.inTeams` lên thẻ bao ngoài cùng.
*   Các vùng đệm trống (margins/paddings) thừa của SPFx Web Part bị loại bỏ hoàn toàn, giao diện chuyển sang chế độ tràn viền (Full Screen) để khớp hoàn toàn với giao diện bản địa của Teams di động.
