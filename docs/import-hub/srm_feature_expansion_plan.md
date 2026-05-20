# KẾ HOẠCH TRIỂN KHAI: MỞ RỘNG TÍNH NĂNG VÀ TỐI ƯU HÓA HỆ THỐNG SRM

> **Ngày tạo:** 2026-05-20  
> **Phiên bản:** 1.0  
> **Trạng thái:** Chờ duyệt

Kế hoạch này trình bày giải pháp kỹ thuật chi tiết để nghiên cứu và hiện thực hóa 6 yêu cầu mở rộng tính năng mới của hệ thống SRM theo phản hồi của đội ngũ.

---

## 1. MỤC TIÊU VÀ PHẠM VI THAY ĐỔI

Giải quyết các bài toán về:

| # | Lĩnh vực | Mô tả tóm tắt |
|---|----------|---------------|
| 1 | **Đồng bộ dữ liệu** | Nhập dữ liệu lịch sử của cả đội ngũ lên SRM (Nhân viên, Dự án, Nhật ký) |
| 2 | **Trải nghiệm UX** | Nâng cấp Side panel dự án tự động mở rộng khi xem tab Báo cáo |
| 3 | **Quản lý Dashboard** | Theo dõi nhân sự chưa nộp báo cáo tuần theo từng phòng ban |
| 4 | **Cảnh báo tiến độ** | Cảnh báo dự án bị "bỏ quên" (không có cập nhật) lâu ngày |
| 5 | **Báo cáo tuần** | Thêm tab dự án không có cập nhật trong trang Nhật ký công việc |
| 6 | **Đồng nhất vai trò** | Cho phép Quản lý/Lãnh đạo ghi nhận Kế hoạch & Nhật ký cá nhân |

---

## 2. ĐỀ XUẤT PHƯƠNG ÁN CHI TIẾT CHO TỪNG TASK

### Task 1: Đồng bộ dữ liệu cũ của team lên SRM (Centralized Import Hub)

**Phương án thiết kế:**
- Xây dựng một Feature mới mang tên `systemSync` đặt tại `src/features/systemSync`.
- Tạo trang chính `/system-sync` (chỉ hiển thị với vai trò quản trị viên - Admin/Manager) bao gồm giao diện Upload file Excel mẫu (gồm 3 sheets: Nhân sự, Dự án, Nhật ký tuần).
- Sử dụng thư viện `exceljs` để phân tích file Excel ngay tại Client thông qua lớp `ExcelParserService`.
- Lớp `ValidatorService` thực hiện cross-check dữ liệu giữa các sheets và kiểm tra email thực tế tồn tại trên SharePoint bằng `ensureUser`.
- Sử dụng `SPHttpClientBatch` trong `ListRepository` để thực hiện Bulk Upsert (Batch tối đa 100 requests theo chuẩn OData Batch) nhằm tránh bị nghẽn mạng (Throttling).

**Cơ chế Rollback & Xử lý lỗi:**
> Do SharePoint Batch không hỗ trợ transaction rollback, hệ thống sẽ trả về báo cáo kết quả gồm danh sách dòng lỗi. Cho phép Admin tải xuống file Excel chứa riêng các dòng bị lỗi để chỉnh sửa và upload lại. Cơ chế Upsert dựa trên Email và Mã dự án đảm bảo không ghi trùng lặp dữ liệu thành công trước đó.

---

### Task 2: Mở rộng Side panel thông tin dự án trong tab Báo cáo (Tổng hợp Dự án)

**Mô tả yêu cầu:**
Khi người dùng ở trang **Tổng hợp Dự án**, nhấp vào một dự án để mở Side panel chi tiết. Khi chuyển sang tab **Báo cáo** (để xem danh sách worklog chi tiết của dự án), Side panel cần tự động mở rộng bề ngang để hiển thị rõ ràng thông tin (do tab này chứa nhiều thông tin chi tiết như nỗ lực, mô tả công việc, rủi ro, kiến nghị).

**Phương án thiết kế:**

**Bước 1 — Nâng cấp Component `SidePanel` chung (`src/core/ui/SidePanel/`):**
- Cập nhật `SidePanelWidth` để hỗ trợ thêm hai mốc độ rộng mới:
  - `"extraWide"` → 900px (hoặc 80vw trên màn hình nhỏ)
  - `"full"` → 100vw
- Thêm class `.extraWide` và `.full` vào file `SidePanel.module.scss`.
- Thêm thuộc tính `transition: width 0.25s ease-in-out;` vào lớp `.panel` để khi thay đổi độ rộng, Side panel sẽ co giãn mượt mà.

**Bước 2 — Áp dụng vào `ProjectListPage` (`src/features/projects/pages/listPage/ListPage.tsx`):**
- Điều chỉnh thuộc tính `width` của `SidePanel` thành **động**:
  ```tsx
  width={projectPanelActiveTab === "report" ? "extraWide" : "wide"}
  ```
- Khi người dùng click vào tab "Báo cáo", panel tự động mở rộng sang `extraWide` (900px) giúp hiển thị danh sách worklog tuần đầy đủ và trực quan hơn.
- Khi chuyển lại các tab khác (Chi tiết, Đồng bộ, Lịch sử), panel co lại về `wide` (600px) như mặc định.

---

**Bước 3 — Trình bày cập nhật của nhóm nhân sự theo cột (Column View):**

Đây là yếu tố then chốt giúp Quản lý **so sánh nhanh tiến độ** giữa các thành viên trong cùng dự án thay vì đọc từng dòng timeline.

#### 3a. Vấn đề của layout hiện tại (Timeline View)

Layout hiện tại hiển thị tất cả worklog theo **thứ tự thời gian đảo ngược** (tuần gần nhất trên đầu), mỗi dòng là một báo cáo của một nhân sự. Để so sánh tiến độ tuần 20 của Nhân sự A và Nhân sự B, người dùng phải cuộn và lọc thủ công.

```
── Tuần 20/2026 ──────────────────────
  [Nguyễn A] Viết spec module X | 3 ngày
  [Trần B]   Meeting khách hàng | 1 ngày
  [Lê C]     Coding API Gateway  | 4 ngày

── Tuần 19/2026 ──────────────────────
  [Nguyễn A] Review thiết kế    | 2 ngày
  [Trần B]   Không có báo cáo   ← khó phát hiện
  ...
```

#### 3b. Thiết kế layout mới: Xem theo Cột nhân sự

Thêm nút toggle **"Xem theo người"** / **"Xem theo tuần"** ở đầu tab Báo cáo.

**Khi bật "Xem theo người" (Column View):**

```
           │ Nguyễn A        │ Trần B          │ Lê C            │
───────────┼─────────────────┼─────────────────┼─────────────────┤
T20/2026   │ Spec module X   │ Meeting KH      │ API Gateway     │
           │ 📊 3 ngày       │ 📊 1 ngày       │ 📊 4 ngày       │
───────────┼─────────────────┼─────────────────┼─────────────────┤
T19/2026   │ Review TK       │ ⚠️ Chưa BC      │ Nghiên cứu     │
           │ 📊 2 ngày       │ (không có)      │ 📊 3 ngày       │
───────────┼─────────────────┼─────────────────┼─────────────────┤
T18/2026   │ Kickoff         │ Kickoff          │ Kickoff         │
           │ 📊 1 ngày       │ 📊 1 ngày       │ 📊 1 ngày       │
```

**Quy tắc hiển thị từng ô (cell):**
- **Có báo cáo:** Hiển thị `phaseTitle` + `effort` tóm tắt. Click để xem chi tiết (popover).
- **Không có báo cáo:** Ô màu cam nhạt + icon ⚠️ → đánh dấu rõ ai chưa cập nhật tuần đó.
- **Mức nỗ lực thấp (< 1 ngày):** Badge màu xám để cảnh báo báo cáo thiếu thực chất.

#### 3c. Cấu trúc dữ liệu để render Column View

```typescript
// Từ projectReports: IWorklog[] đã tải sẵn
// Nhóm theo (weekKey, employeeEmail)
interface IColumnCell {
  weekKey: string;      // "2026-W20"
  weekLabel: string;    // "Tuần 20 (12/05 – 18/05)"
  reports: IWorklog[];  // 0 = chưa báo cáo, ≥1 = có báo cáo
}

interface IEmployeeColumn {
  email: string;
  name: string;
  weeks: IColumnCell[];
}
```

Hàm `buildColumnView(reports: IWorklog[]): IEmployeeColumn[]` sẽ:
1. Xác định danh sách tuần duy nhất từ tất cả worklogs.
2. Xác định danh sách nhân sự duy nhất (theo `employeeEmail`).
3. Với mỗi cặp `(nhân sự, tuần)`, tập hợp các worklog tương ứng (có thể rỗng).
4. Trả về mảng cột, mỗi cột là một nhân sự với đủ dữ liệu cho mọi tuần.

#### 3d. Tóm tắt thay đổi file cho tính năng Column View

| Thao tác | File | Nội dung |
|----------|------|----------|
| `[MODIFY]` | `panels/ProjectReportTab.tsx` | Thêm toggle button `"Xem theo người" / "Xem theo tuần"` và render `ColumnView` |
| `[NEW]` | `panels/ProjectReportColumnView.tsx` | Component bảng cột nhân sự × tuần |
| `[MODIFY]` | `panels/ProjectPanelShared.tsx` | Thêm hàm `buildColumnView()` |

---


### Task 3: Hiển thị nhân sự CHƯA báo cáo tuần lên Dashboard theo Phòng ban

**Thuật toán xác định:**
1. Tại `useHomePageVM.ts`, khi lấy thông tin vai trò là Manager/UnitManager, hệ thống lấy danh sách toàn bộ email nhân sự thuộc phạm vi quản lý (`getCenterEmails` hoặc `getEmailsByDeptCode`).
2. Hệ thống cũng tải toàn bộ thông tin `weeklyReports` của tuần hiện tại.
3. Thực hiện **so sánh hiệu (Set Difference):** Những email có trong danh sách nhân sự nhưng **không có** bản ghi báo cáo tuần tương ứng (hoặc có bản ghi nhưng `totalWorklog === 0` và `totalEffort === 0`) → coi là **Chưa báo cáo**.

**Giao diện Dashboard — Widget mới `MissingReportsWidget`:**
- Trình bày giao diện trực quan gồm 2 nhóm:
  - ✅ **Đã hoàn thành:** Số lượng nhân sự đã ghi nhận worklog tuần
  - ❌ **Chưa hoàn thành:** Danh sách nhân sự chưa báo cáo, **nhóm theo Phòng ban** (phân cấp Level 2 từ hồ sơ nhân viên), có hiển thị email/tên để Quản lý tiện nhắc nhở.

---

### Task 4: Cảnh báo/Báo động (Notification & Alarm) cho dự án không có cập nhật lâu ngày

**Phương án thiết kế:**
- **Xác định Inactive Projects:** Trong `ProjectService`, khi truy vấn danh sách dự án hoạt động, kiểm tra ngày ghi nhận Worklog gần nhất (`LatestWorklogDate`) hoặc ngày sửa đổi gần nhất của dự án.
- **Ngưỡng cảnh báo (Threshold):** Định nghĩa một mốc thời gian, ví dụ:
  - ⚠️ **Cảnh báo nhẹ:** 14 ngày không có cập nhật → hiển thị icon màu vàng
  - 🔴 **Cảnh báo nghiêm trọng:** 30 ngày không có cập nhật → hiển thị badge đỏ + pulse animation

**Hiển thị Alarm trên UI:**
- Trên widget `ProjectListWidget` ở trang chủ và trang quản lý dự án, hiển thị icon chuông cảnh báo kèm tooltip: `"Cảnh báo: Dự án không có cập nhật trong X ngày"`.
- Tích hợp mục "Cảnh báo tiến độ" ở khu vực Header Dashboard của Quản lý để hiển thị danh sách các dự án đang bị đình trệ báo cáo.
- *(Tùy chọn)* Tích hợp nút "Gửi nhắc nhở" để tự động gửi email nhắc PM/Thành viên cập nhật tiến độ dự án.

---

### Task 5: Thêm Tab "Dự án không có cập nhật" trong phần Báo cáo tuần

**Phương án thiết kế:**

Tại trang Nhật ký công việc (`ReportPage.tsx`), bổ sung hệ thống Tab điều hướng (Pivot) phía trên bảng danh sách báo cáo tuần:

| Tab | Nội dung |
|-----|----------|
| **Tab 1: Báo cáo nhân sự** | Bảng hiện tại — danh sách nhân viên và nỗ lực của họ |
| **Tab 2: Dự án không có cập nhật** *(Mới)* | Danh sách dự án active không có worklog trong tuần |

**Nghiệp vụ Tab 2:**
1. Nạp danh sách tất cả các dự án đang hoạt động (`Active`).
2. Nạp toàn bộ worklog phát sinh trong tuần đang chọn.
3. Lọc ra những dự án **không xuất hiện** trong bất kỳ dòng worklog nào của tuần đó.
4. Hiển thị danh sách dự án này kèm theo thông tin: Mã dự án, Tên dự án, Trưởng dự án (PM), Ngày cập nhật cuối cùng.

→ Giúp Lãnh đạo nhìn ra ngay dự án nào đang không được khai báo hoạt động trong tuần, từ đó chủ động hỏi thăm tiến độ.

---

### Task 6: Cấp quyền ghi nhận Kế hoạch & Nhật ký cá nhân cho Quản lý/Lãnh đạo

**Vấn đề hiện tại:**
Trong `Srm.tsx`, vai trò quản lý (Manager/UnitManager) bị ẩn hoàn toàn menu "Kế hoạch" (`setHiddenSidebarItems(["plans"])`). Điều này khiến Lãnh đạo khi được cấp trên giao việc không thể tự ghi kế hoạch công việc của mình.

**Phương án sửa đổi:**
- Điều chỉnh logic sidebar để **không ẩn** menu `plans` đối với Quản lý. Quản lý cũng có quyền truy cập trang Kế hoạch để lập kế hoạch cá nhân.
- Đảm bảo trên giao diện ghi nhận Nhật ký tuần (`reports`), vai trò Quản lý vẫn có thể truy cập tab "Nhật ký của tôi" và nhập liệu tương tự như một nhân viên thông thường.
- Quyền hạn quản lý **chỉ mở rộng thêm** các tính năng xem báo cáo của phòng/trung tâm, **không tước đi** quyền làm việc cá nhân của họ.

> **Nguyên tắc thiết kế vai trò:**
> LĐ TT (Lãnh đạo trung tâm) = Nhân viên + Quyền quản lý
> → Khác nhau chỉ ở vai trò xem báo cáo tổng hợp, còn lại vẫn có thể ghi nhật ký, kế hoạch như nhân viên bình thường.

---

## 3. THAY ĐỔI DỰ KIẾN TRÊN FILE

### Core UI Components

| Thao tác | File | Nội dung thay đổi |
|----------|------|-------------------|
| `[MODIFY]` | `src/core/ui/SidePanel/SidePanel.tsx` | Thêm `"extraWide" \| "full"` vào `SidePanelWidth` |
| `[MODIFY]` | `src/core/ui/SidePanel/SidePanel.module.scss` | Thêm class `.extraWide` (900px), `.full` (100vw) và `transition` cho `.panel` |

### Feature: projects

| Thao tác | File | Nội dung thay đổi |
|----------|------|-------------------|
| `[MODIFY]` | `src/features/projects/pages/listPage/ListPage.tsx` | Dùng width động `"extraWide"` khi tab là `"report"`, ngược lại `"wide"` |
| `[MODIFY]` | `src/features/projects/pages/listPage/panels/ProjectReportTab.tsx` | Thêm toggle "Xem theo người / Xem theo tuần", tích hợp `ProjectReportColumnView` |
| `[NEW]` | `src/features/projects/pages/listPage/panels/ProjectReportColumnView.tsx` | Component bảng cột nhân sự × tuần — hiển thị ô theo trạng thái báo cáo |
| `[MODIFY]` | `src/features/projects/pages/listPage/panels/ProjectPanelShared.tsx` | Thêm hàm `buildColumnView()`, interface `IEmployeeColumn`, `IColumnCell` |

### Feature: home (Dashboard)

| Thao tác | File | Nội dung thay đổi |
|----------|------|-------------------|
| `[NEW]` | `src/features/home/components/widgets/MissingReportsWidget/MissingReportsWidget.tsx` | Widget mới liệt kê nhân sự chưa báo cáo tuần theo phòng ban |
| `[MODIFY]` | `src/features/home/components/ui/HomeDashboardGrid/homeDashboardLayout.ts` | Đăng ký `MissingReportsWidget` vào layout Dashboard cho vai trò Manager |
| `[MODIFY]` | `src/features/home/viewmodels/useHomePageVM.ts` | Bổ sung logic tính danh sách nhân sự chưa báo cáo |
| `[MODIFY]` | `src/features/home/context/HomeDashboardContext.tsx` | Expose `missingReporters` qua context |

### Feature: reports

| Thao tác | File | Nội dung thay đổi |
|----------|------|-------------------|
| `[MODIFY]` | `src/features/reports/pages/reportPage/ReportPage.tsx` | Thêm Pivot 2 tabs: "Báo cáo nhân sự" và "Dự án không có cập nhật" |

### Webpart

| Thao tác | File | Nội dung thay đổi |
|----------|------|-------------------|
| `[MODIFY]` | `src/webparts/srm/Srm.tsx` | Bỏ logic ẩn tab `plans` đối với Manager/UnitManager |

---

## 4. KẾ HOẠCH XÁC MINH (VERIFICATION PLAN)

### Kiểm thử Tự động
- Test case kiểm tra hàm lọc dự án không cập nhật trong tuần (so khớp danh sách dự án active và danh sách worklog của tuần).
- Test case kiểm tra logic tính danh sách nhân sự chưa báo cáo tuần (phép trừ tập hợp email).

### Kiểm thử Thủ công

| # | Kịch bản | Kết quả mong đợi |
|---|----------|-----------------|
| 1 | **Side panel co giãn** — Vào Tổng hợp Dự án, click xem chi tiết dự án → click tab "Báo cáo" → click lại tab "Chi tiết" | Panel mở 600px → giãn 900px mượt → co lại 600px mượt |
| 2 | **Vai trò Manager** — Đăng nhập bằng tài khoản Manager, kiểm tra Sidebar | Tab "Kế hoạch" hiển thị, có thể tạo kế hoạch cá nhân |
| 3 | **Widget nhân sự chưa báo cáo** — Thay đổi tuần kiểm tra trên Dashboard | Widget hiển thị đúng danh sách và phân nhóm chính xác theo phòng ban |
| 4 | **Tab dự án không cập nhật** — Chọn tuần bất kỳ, chuyển sang tab mới | Danh sách dự án active không có worklog trong tuần đó, không bỏ sót dự án nào có worklog |
