# Task List: Phát triển Centralized Import Hub

- [x] **Step 1: Hạ tầng Core (Batching)**
  - [x] Nghiên cứu và import `SPHttpClientBatch` vào `ListRepository.ts`.
  - [x] Bổ sung hàm `executeBatch(listTitle: string, items: any[])`.
  - [x] Xử lý logic chia nhỏ chunk (mỗi 100 requests / batch) để tránh throttling.
  - [x] Xử lý gom lỗi (nếu có dòng insert fail).

- [ ] **Step 2: Khởi tạo Module & Routing (`systemSync`)**
  - [ ] Tạo folder cấu trúc cho `src/features/systemSync`.
  - [ ] Tạo UI trang `ImportHubPage` cơ bản.
  - [ ] Đăng ký route `/system-sync` trong `Srm.tsx`.
  - [ ] Thêm nút "Import Data" vào `Sidebar.tsx`, phân quyền chỉ hiển thị cho `SRMRole.Manager`.

- [ ] **Step 3: UI Component & UX**
  - [ ] Xây dựng Component kéo thả file Excel (Drag & Drop).
  - [ ] Xây dựng 2 Tabs Preview (Tab Dự án, Tab Nhật ký) sử dụng `DetailsList` của FluentUI.
  - [ ] Thiết kế thanh Progress Bar báo cáo tiến độ Import.

- [ ] **Step 4: Logic Validation & Mapping (Client-side)**
  - [ ] Viết `ExcelParserService` sử dụng thư viện `exceljs`.
  - [ ] Viết `ValidatorService` để map email với mảng `LST_Employees`.
  - [ ] Viết logic đối chiếu Danh mục.
  - [ ] Bôi đỏ các dòng dữ liệu không hợp lệ trên UI Preview.

- [ ] **Step 5: Tích hợp & Hoàn thiện**
  - [ ] Đấu nối UI với `executeBatch` của Step 1.
  - [ ] Xử lý tính năng "Xuất Excel báo lỗi" nếu batch chạy có dòng thất bại.
  - [ ] Test tổng thể và bàn giao.
