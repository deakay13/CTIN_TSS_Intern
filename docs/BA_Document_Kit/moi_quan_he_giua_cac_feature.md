# Phân tích mối liên hệ và ràng buộc giữa các Feature

Tài liệu này đi sâu vào **mối quan hệ chức năng, ràng buộc dữ liệu, và tác động chéo (side-effects)** giữa các module trong hệ thống **CTIN-SRM**. Đây là phần tối quan trọng đối với tài liệu BA nhằm đảm bảo lập trình viên và QA hiểu được cách các thực thể tương tác với nhau trong thực tế.

---

## 1. SƠ ĐỒ MỐI QUAN HỆ VÀ KÍCH HOẠT SỰ KIỆN (EVENT-TRIGGER DIAGRAM)

Sơ đồ dưới đây mô tả cách dữ liệu và sự kiện chảy từ module danh mục (CAT), kế hoạch (PLN), dự án (PRJ) qua nhật ký công việc (REP) để tổng hợp lên Dashboard (HOME):

```mermaid
flowchart TD
    %% Features
    subgraph CAT [1. CAT - Quản lý Danh mục]
        CatItems[(LST_CategoryProject)]
    end

    subgraph PRJ [2. PRJ - Quản lý Dự án]
        Projects[(LST_Projects)]
    end

    subgraph PLN [3. PLN - Quản lý Kế hoạch]
        Plans[(LST_Plan)]
    end

    subgraph REP [4. REP - Nhật ký & Báo cáo]
        Worklog[(LST_WorkLog)]
        Reports[(LST_Reports)]
    end

    subgraph HOME [5. HOME - Dashboard]
        DashboardView[Executive Dashboard]
    end

    subgraph SYNC [6. SYNC - Import Hub]
        ExcelFile[File Excel Tải lên]
    end

    %% Mối liên hệ 1: Danh mục tác động
    CatItems -->|Liên kết Lookup Giai đoạn/Công nghệ/Kết quả| Projects
    CatItems -->|Liên kết Lookup Công nghệ/Giai đoạn/Kết quả| Plans
    CatItems -->|Liên kết Lookup Giai đoạn/Kết quả/Phạm vi| Worklog
    CatItems -->|Sự kiện Xóa danh mục: Tự động gỡ liên kết & ghi lịch sử| Projects
    CatItems -->|Sự kiện Xóa danh mục: Tự động gỡ liên kết| Worklog
    CatItems -->|Sự kiện Xóa danh mục: Tự động gỡ liên kết| Plans

    %% Mối liên hệ 2: Dự án & Kế hoạch vào Worklog
    Projects -->|Chọn dự án: Tự động điền Công nghệ/Giai đoạn/Kết quả| Worklog
    Plans -->|Chọn kế hoạch: Bắt buộc khi không chọn dự án| Worklog

    %% Mối liên hệ 3: Nghiệp vụ mềm khi Xóa
    Projects -->|Xóa mềm IsDeleted=true: Giữ nguyên worklog lịch sử để báo cáo cân đối| Worklog

    %% Mối liên hệ 4: Tổng hợp tự động
    Worklog -->|Mỗi hành động CRUD: Kích hoạt tổng hợp tuần W-Y-Email| Reports
    Reports -->|Truy vấn dữ liệu thời gian thực| DashboardView
    Worklog -->|Truy vấn ý kiến tuần chi tiết| DashboardView

    %% Mối liên hệ 5: Đồng bộ hàng loạt
    ExcelFile -->|1. Import Dự án| Projects
    Projects -->|2. Trả về ProjectId để map| Worklog
    ExcelFile -->|3. Dọn dẹp & Import Worklog| Worklog
    Worklog -->|4. Kích hoạt tổng hợp tuần| Reports
```

---

## 2. CHI TIẾT CÁC MỐI LIÊN HỆ GIAO THOÀ TRONG HỆ THỐNG

### 2.1. Feature CAT ➔ Các Feature Khác: Cơ chế cascade nghiệp vụ (Business Cascade)
Danh mục (CAT) là nguồn định nghĩa cho 4 nhóm dữ liệu dùng chung: **Giai đoạn, Kết quả dự án, Công nghệ, Phạm vi công việc**. Khi một danh mục bị thay đổi, hệ thống xử lý các tác động chéo tại [`CategoryService.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/categories/services/CategoryService.ts):
* **Tác động lên Dự án (PRJ):** 
  * Khi danh mục bị xoá, hệ thống tự động quét qua tất cả dự án trong `LST_Projects`. Trường nào liên kết với ID danh mục bị xoá (`MilestoneId`, `ProgressId`, `StatusId`, hoặc mảng `TechnologiesId`) sẽ bị gỡ liên kết (set về `null` hoặc loại bỏ khỏi mảng).
  * **Ghi lịch sử tự động:** Hệ thống tự động ghi nhận một sự kiện vào lịch sử thay đổi của dự án (`Histories`) dạng: `"[Hành động]: Cập nhật tự động do thay đổi danh mục. [Chi tiết]: Gỡ liên kết danh mục X"`.
* **Tác động lên Kế hoạch (PLN) & Nhật ký (REP):**
  * Tự động quét và đặt giá trị `null` cho các trường tương ứng trên `LST_Plan` và `LST_WorkLog` để tránh lỗi dữ liệu tham chiếu mồ côi (foreign key constraints).

### 2.2. Feature PRJ (Dự án) & PLN (Kế hoạch) ➔ Feature REP (Nhật ký)
Khi viết nhật ký công việc (Worklog), người dùng phải tuân theo cấu trúc phụ thuộc logic tại [`WorklogForm.tsx`](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/components/WorklogForm/WorklogForm.tsx):
* **Loại hoạt động = Dự án (`Project`):**
  * Bắt buộc chọn dự án từ `LST_Projects`.
  * **Cơ chế điền tự động (Auto-fill mapping):** Hệ thống tự động lấy `TechnologiesId` (Công nghệ), `MilestoneId` (Giai đoạn), `StatusId` (Kết quả) của dự án để gán trực tiếp vào các trường tương ứng của Worklog. Điều này đảm bảo công việc của nhân sự đồng bộ hoàn toàn với trạng thái dự án thực tế.
  * Bắt buộc chọn **Phạm vi công việc** (Scope).
* **Loại hoạt động ≠ Dự án (`Learning`/`Seminar`/`Other`):**
  * Bắt buộc chọn Kế hoạch (Plan) tương ứng của bản thân ở `LST_Plan`.
  * Hệ thống tự động kế thừa thông tin Công nghệ, Giai đoạn, Kết quả từ Kế hoạch đó.
* **Cơ chế bảo vệ dữ liệu khi xóa (Soft-delete vs Hard-delete):**
  * Khi một dự án bị xóa (thực tế là xóa mềm `IsDeleted = true`), hệ thống **cố tình không xóa** các Worklog liên quan của nhân sự. 
  * **Lý do nghiệp vụ:** Để đảm bảo các chỉ số ngày công (effort), phân bổ công việc của các tháng cũ vẫn được bảo toàn nguyên vẹn trên biểu đồ Dashboard và các file báo cáo xuất Excel đã phát hành.

### 2.3. Feature REP (Nhật ký) ➔ Feature HOME (Dashboard): Cơ chế xếp hàng tổng hợp tuần (Concurrency Locking)
Mỗi khi nhân viên thực hiện thao tác **Tạo mới, Chỉnh sửa, hoặc Xóa** một dòng nhật ký, hệ thống sẽ tự động kích hoạt tiến trình cập nhật dữ liệu tổng hợp tại [`WeeklyReportRepository.ts`](file:///d:/CTIN-SRM/ctin-srm/src/features/reports/repositories/WeeklyReportRepository.ts):
* **Cơ chế Concurrency Lock:** 
  * Để ngăn ngừa tình trạng hai hay nhiều luồng cập nhật đồng thời vào cùng một dòng tuần của nhân viên (`W[Week]-[Year]-[Email]`) trên bảng `LST_Reports` dẫn đến sai lệch số liệu (Race Condition), hệ thống sử dụng một cơ chế hàng đợi Promise (`Promise Queue`) để tuần tự hóa các yêu cầu cập nhật.
* **Quy trình tổng hợp:**
  1. Đếm lại toàn bộ số dòng worklog theo 4 nhóm hoạt động của nhân viên đó trong tuần.
  2. Cộng dồn tổng effort (nỗ lực).
  3. Thực hiện cập nhật (Upsert) một bản ghi duy nhất lên `LST_Reports`.
  4. Nhờ đó, các widget quản lý trên **Dashboard** và biểu đồ **Phân bổ nhân sự** luôn đọc được số liệu chính xác và đồng bộ theo thời gian thực mà không cần chạy quét toàn bộ cơ sở dữ liệu `LST_WorkLog` (vốn có thể lên tới hàng chục nghìn dòng, gây chậm hệ thống).

### 2.4. Feature SYNC (Import Hub) ➔ Toàn bộ Hệ thống: Ràng buộc thứ tự (Cascading Dependency)
Tính năng Import từ file Excel có mức độ giao thoa phức tạp nhất vì nó ghi đè dữ liệu hàng loạt. Quy trình thực thi bắt buộc phải chạy theo thứ tự phụ thuộc chặt chẽ:
1. **Phân giải Nhân sự:** Đọc email và đối chiếu danh bạ HRM để lấy `SharePoint User ID` của nhân viên viết báo cáo và AM/Leader dự án.
2. **Đồng bộ Dự án trước (Level 1):** Tạo hoặc cập nhật dự án trong `LST_Projects` -> Hệ thống sinh ra và trả về danh sách `ProjectId` mới và cũ.
3. **Đồng bộ Worklog sau (Level 2):** Sử dụng danh sách `ProjectId` ở bước 2 để ánh xạ chính xác cột "Mã dự án" trong file Excel thành khóa ngoại `ProjectId` trong bảng `LST_WorkLog`.
4. **Dọn dẹp & Ghi đè:** Trước khi ghi dữ liệu worklog mới, hệ thống thực hiện dọn dẹp các worklog cũ có cùng tuần/năm của nhân viên đó để tránh nhân bản dữ liệu.
5. **Kích hoạt tổng hợp Dashboard:** Chạy cơ chế tổng hợp tuần lên `LST_Reports` để làm mới biểu đồ Dashboard.
6. **Lọc thông tin ý kiến tuần:** Các trường text mở rộng (`NextPlan`, `Risk`, `Recommendation`) chỉ được lấy từ dòng worklog mới nhất của dự án (Year * 100 + Week lớn nhất) để đưa lên các tab tổng hợp ý kiến trên Dashboard, tránh việc hiển thị trùng lặp ý kiến cũ.
