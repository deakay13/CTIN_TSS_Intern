# Hướng dẫn viết tài liệu BA từ thư mục `/docs`

Tài liệu này hướng dẫn cách khai thác tối đa các dữ liệu hiện có trong thư mục [`docs/`](file:///d:/CTIN-SRM/ctin-srm/docs) và đề xuất các cấu phần cần bổ sung để bạn có thể biên soạn một tài liệu **BA hoàn chỉnh** (như tài liệu Đặc tả yêu cầu phần mềm - SRS, hoặc Đặc tả yêu cầu nghiệp vụ - BRD/URD).

---

## 1. Bản đồ tài nguyên hiện tại (Hiện trạng thư mục `/docs`)

Thư mục `/docs` hiện đã có gần như đầy đủ "nguyên liệu thô" được dịch ngược từ code thực tế:

| Tệp tin hiện tại | Nội dung sẵn có | Cách dùng để viết tài liệu BA |
|---|---|---|
| [`srm_srs_specification.md`](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/srm_srs_specification.md) | **Khung xương SRS chính thức** (Gồm: Mô tả hệ thống, Actors, Phân quyền, Danh sách FR, Business Rules, Luồng nghiệp vụ chi tiết dạng Mermaid, Data Dictionary của 7 bảng SharePoint). | **Đây là phần cốt lõi của tài liệu BA.** Bạn có thể sao chép trực tiếp nội dung các Feature CAT, PRJ, REP, PLN, SYNC từ đây vào tài liệu Word/Wiki của mình. |
| [`srm_permission_matrix.md`](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/srm_permission_matrix.md) | Ma trận phân quyền chi tiết của từng chức năng theo vai trò. | Copy trực tiếp vào mục **Phân quyền và Bảo mật (Security & Authorization)**. |
| [`architecture/srm_architecture_guide.md`](file:///d:/CTIN-SRM/ctin-srm/docs/architecture/srm_architecture_guide.md) | Kiến trúc tổng thể và cấu trúc mã nguồn. | Dùng nếu bạn cần viết thêm phần **Yêu cầu kỹ thuật phi chức năng (Non-Functional Technical Requirements)**. |

---

## 2. Cấu trúc tài liệu BA chuẩn (SRS) đề xuất

Để tạo ra một file BA hoàn chỉnh từ các tài liệu trên, bạn hãy ghép nối chúng theo cấu trúc dưới đây:

### Chương 1: Giới thiệu chung (Introduction)
* **1.1. Mục đích tài liệu** (Lấy từ phần `1.1` của `srm_srs_specification.md`).
* **1.2. Phạm vi dự án (Scope)** (In-Scope và Out-of-Scope của từng module).
* **1.3. Thuật ngữ & Định nghĩa (Glossary)** (Lấy từ bảng Glossary đề xuất ở cuối file `rep.md` và `prj.md`).

### Chương 2: Mô tả tổng quan (Overall Description)
* **2.1. Tác nhân hệ thống (Actors)** (Lấy từ phần `1.2` của `srm_srs_specification.md`).
* **2.2. Ma trận phân quyền truy cập dữ liệu** (Lấy từ tệp `srm_permission_matrix.md`).

### Chương 3: Đặc tả yêu cầu chức năng (Detailed Functional Requirements)
*Đối với mỗi Feature (HOME, CAT, PRJ, REP, PLN, SYNC), bạn hãy copy cấu trúc sau từ `srm_srs_specification.md`:*
* **3.x.1. Mô tả chức năng**
* **3.x.2. Danh sách yêu cầu chức năng (Functional Requirements - FR)**
* **3.x.3. Quy tắc nghiệp vụ liên quan (Business Rules - BR)**
* **3.x.4. Luồng xử lý nghiệp vụ (Business Flows)** (Sử dụng biểu đồ Mermaid hiển thị luồng).

### Chương 4: Đặc tả tích hợp hệ thống và giao thoa nghiệp vụ (System Integration & Feature Relationships)
* **4.1. Tích hợp PMS (APC Project Sync)** (Lấy từ phần `3.5` và `3.6` của `srm_srs_specification.md`).
* **4.2. Tích hợp HRM (Department/Employee Sync)** (Lấy từ mô tả repository của HRM).
* **4.3. Mối liên hệ, ràng buộc và tác động chéo giữa các Feature** (Lấy từ tệp **[moi_quan_he_giua_cac_feature.md](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/moi_quan_he_giua_cac_feature.md)**).

### Chương 5: Từ điển dữ liệu (Data Dictionary)
* Sao chép toàn bộ phần `7` (Data Dictionary) của `srm_srs_specification.md` cho các danh sách SharePoint (`LST_CategoryProject`, `LST_Projects`, `LST_WorkLog`, v.v.).

---

## 3. Những gì nên bổ sung vào `/docs` để viết tài liệu BA tốt hơn?

Mặc dù tài liệu hiện tại rất chi tiết về mặt kỹ thuật, một tài liệu BA chuẩn chỉnh bàn giao cho khách hàng hoặc QA thường cần bổ sung các khía cạnh nghiệp vụ và trải nghiệm người dùng sau:

### 3.1. Các Mẫu Tài Liệu (BA Templates)
Để bạn dễ dàng soạn thảo các tài liệu thành phần, hệ thống đề xuất bổ sung thư mục [`docs/BA_Document_Kit/Templates/`](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates) chứa các biểu mẫu Markdown tiêu chuẩn:
1. **[`use_case_template.md`](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates/use_case_template.md)**: Mẫu đặc tả Use Case chi tiết (luồng chính, luồng phụ, ngoại lệ).
2. **[`integration_spec_template.md`](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates/integration_spec_template.md)**: Mẫu mô tả đặc tả tích hợp API và ánh xạ dữ liệu (Data Mapping).
3. **[`uat_test_case_template.md`](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates/uat_test_case_template.md)**: Mẫu kịch bản kiểm thử chấp nhận người dùng (UAT) giúp BA nghiệm thu phần mềm.

### 3.2. Sơ đồ dòng màn hình (Screen Flow / User Journey) - [ĐÃ BỔ SUNG]
* **Chi tiết:** Xem tại tệp **[screen_flow.md](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/screen_flow.md)**.
* Bản đồ Mermaid thể hiện đầy đủ luồng di chuyển và kích hoạt giữa màn Dashboard chính, các Modal phụ lục, và các tính năng quản lý Dự án, Nhật ký công việc, Import Hub.

### 3.3. Đặc tả thông điệp hệ thống (System Message Catalog) - [ĐÃ BỔ SUNG]
* **Chi tiết:** Xem tại tệp **[system_messages.md](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/system_messages.md)**.
* Quản lý tập trung toàn bộ mã thông điệp (Confirm dialogs, Form validations, Success alerts, Import logs) đồng bộ với mã nguồn.

---

*Tôi đã tạo sẵn bộ thư mục và các tệp mẫu tại [`docs/BA_Document_Kit/Templates/`](file:///d:/CTIN-SRM/ctin-srm/docs/BA_Document_Kit/Templates), cũng như đặc tả dòng màn hình và thông điệp hệ thống. Bạn có thể mở ra xem và điền thông tin để hoàn thiện hồ sơ BA.*

---

## 4. Hướng dẫn khai thác mã nguồn và ánh xạ nghiệp vụ (Reverse-Engineering BA Guide)

Để duy trì tài liệu BA luôn khớp 1:1 với mã nguồn khi hệ thống phát triển thêm tính năng mới, bạn có thể thực hiện khai thác code theo các bước sau:

### 4.1. Khai thác Đặc tả Báo cáo Excel từ Services
Khi hệ thống có chức năng xuất báo cáo Excel, BA cần bóc tách các file xuất (ví dụ: [`ProjectExportService.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/projects/services/ProjectExportService.ts) hay [`ExcelExportService.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/services/ExcelExportService.ts)):
* **Cách xác định cấu trúc sheet:** Tìm kiếm lệnh `wb.addWorksheet("Tên Sheet")` và định nghĩa `sheet.columns` để xác định danh sách các cột, độ rộng và tiêu đề cột.
* **Cách xác định thuật toán gộp ô (Merged Cells):** Rà soát lệnh `sheet.mergeCells(startRow, startCol, endRow, endCol)` để mô tả quy tắc hiển thị (ví dụ: gộp ô dọc metadata cho từng nhân viên đóng góp).
* **Cách bóc tách chèn biểu đồ:** Tìm hàm vẽ biểu đồ (như `renderBarChart`, `renderPieChart`) và lệnh `wb.addImage` để mô tả cách chèn biểu đồ động dạng ảnh base64 vào báo cáo Excel.

### 4.2. Khai thác Đặc tả Đồng bộ / Import từ Excel
Để mô tả chi tiết chức năng Import Hub, rà soát các tệp [`ExcelParserService.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/systemSync/services/ExcelParserService.ts) và [`SyncExecutionService.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/systemSync/services/SyncExecutionService.ts):
* **Cấu trúc cột Excel đầu vào:** Tìm các hàm `rowScope.getCell(colIndex)` để ánh xạ thứ tự cột trong file Excel sang các trường dữ liệu hệ thống.
* **Quy tắc khớp mã nhân viên:** Rà soát hàm `matchEmployeeEmail` để ghi nhận thứ tự ưu tiên đối chiếu email (ví dụ: khớp email chính xác -> loại bỏ số cuối -> khớp theo tên không dấu).
* **Throttling protection & Retry:** Rà soát hàm `executeBatchChunk` để đặc tả các ràng buộc về mặt kỹ thuật nhưng ảnh hưởng đến hiệu năng (ví dụ: chia nhỏ batch 5 request/lần, delay 200ms để tránh SharePoint throttle và retry tự động khi gặp lỗi 429/503).

### 4.3. Ví dụ Ánh xạ Quy tắc nghiệp vụ (BR) từ Code sang Đặc tả
Dưới đây là cách chuyển dịch trực tiếp từ các đoạn code kiểm tra điều kiện sang Quy tắc nghiệp vụ (Business Rules) trong tài liệu BA:

* **Ví dụ 1: Ràng buộc validate khoảng giá trị (`WorklogService.ts`)**
  ```typescript
  if (!payload.effort || payload.effort < EFFORT_MIN || payload.effort > EFFORT_MAX)
    errors.push(`Thời lượng phải từ ${EFFORT_DAY_MIN} đến ${EFFORT_DAY_MAX} ngày.`);
  if (payload.effort && payload.effort % 0.5 !== 0)
    errors.push("Thời lượng phải là bội số của 0.5 ngày...");
  ```
  *➔ Chuyển thành quy tắc đặc tả:* **REP-BR-07:** Thời lượng nỗ lực (`Effort`) bắt buộc phải nhập, có giá trị trong khoảng từ 0.5 đến 7.0 ngày, và phải là bội số của 0.5 ngày (0.5, 1.0, 1.5...).
  
* **Ví dụ 2: Khóa chỉnh sửa trạng thái kết thúc (`ProjectService.ts`)**
  ```typescript
  const milestone = this.categoriesCache.find((c) => c.id === project.milestoneId);
  const status = this.categoriesCache.find((c) => c.id === project.statusId);
  if (milestone?.isFinish || status?.isFinish) {
    return false; // Only Manager can edit finished projects
  }
  ```
  *➔ Chuyển thành quy tắc đặc tả:* **PRJ-BR-14:** Khi dự án có giai đoạn hoặc kết quả được đánh dấu là `isFinish = true` trong danh mục, dự án sẽ bị khóa chỉnh sửa đối với tất cả người dùng, ngoại trừ `Manager`.

