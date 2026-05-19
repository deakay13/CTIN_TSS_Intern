# Kiến Trúc Kỹ Thuật: Centralized Import Hub (System Sync)

Dựa trên phân tích toàn diện codebase của dự án CTIN-SRM (SPFx v1.20, MVVM Pattern, Không dùng PnP JS), đây là bản thiết kế cho module **System Sync**.

## 1. Vị trí & Cấu trúc Thư mục
Tính năng này mang tính chất Admin toàn hệ thống, không thuộc riêng rẽ Dự án hay Nhật ký. Do đó, sẽ tạo một Feature mới hoàn toàn:

```text
src/features/systemSync/
├── components/
│   ├── ImportStepper/       # UI điều hướng các bước (Upload -> Preview -> Sync)
│   ├── LevelPreviewTab/     # Render data của từng Level kèm Error Highlighting
├── pages/
│   └── ImportHubPage/       # Page chính (Routing: /system-sync)
├── services/
│   ├── ExcelParserService.ts # Chuyên đọc multi-sheet bằng exceljs
│   ├── ValidatorService.ts   # Chuyên logic cross-check giữa các sheet
│   └── SyncExecutionService.ts # Quản lý thứ tự import và cache in-memory Map
├── viewmodels/
│   └── useImportHubVM.ts    # Quản lý state của quá trình import
└── index.ts
```

## 2. Nâng cấp Core (Không dùng PnP JS)
Do dự án đang bám sát `SPHttpClient`, việc bulk insert 1000 dòng nếu gọi từng API sẽ sập mạng (Throttling) hoặc rất chậm. Ta sẽ mở rộng `ListRepository.ts`:

- **Bổ sung `executeBatch`**: Sử dụng `SPHttpClientBatch` (từ `@microsoft/sp-http`).
- **Thuật toán Chunking**: Cắt nhỏ mỗi batch tối đa `100 requests` theo chuẩn OData Batch của SharePoint.
- **Cơ chế Upsert**: Trong mỗi batch, payload sẽ được chia làm 2 loại:
  - Nếu đã tồn tại ID (dựa trên email/mã nội bộ) ➔ Method `MERGE` (Update).
  - Nếu chưa tồn tại ➔ Method `POST` (Insert).

## 3. Data Flow & Validation

1. **Client Parsing**: `ExcelParserService` đọc file, bóc tách thành các mảng JSON `rawEmployees`, `rawProjects`, `rawWorklogs`.
2. **Cross-Sheet Validation**:
   - Duyệt `rawProjects`: Kiểm tra `PM_Email` có nằm trong `rawEmployees` không? Nếu không ➔ Flag lỗi dòng dự án đó.
3. **SharePoint Resolution (Validation cấp 2)**:
   - Gom toàn bộ mảng Email lại, gọi hàm `this.ensureUser(email)` (đã có sẵn trong `ListRepository`) để lấy `SharePoint User ID` thực tế.
   - Cache lại thành `Map<string, number>`. Nếu email nào `ensureUser` fail ➔ Flag lỗi.
4. **Execution (Chạy theo thứ tự nghiêm ngặt)**:
   - **Level 1 (Nhân sự)**: Batch Upsert Employees. Thành công ➔ Cache lại mảng `Employee Item ID` (để dùng cho LookUp ở các list khác).
   - **Level 3 (Dự án)**: Tự động map `LeaderId` từ `SharePoint User ID` đã cache, map `BusinessUnit` dựa trên Master Data. Batch Upsert Projects. Thành công ➔ Cache lại `Project Item ID`.
   - **Level 4 (Nhật ký)**: Tự động map `ProjectId` và `EmployeeId` từ Cache. Batch Upsert WorkLogs.

## 4. Xử lý Lỗi & Edge Cases (Rollback Strategy)
SharePoint REST API Batch **không hỗ trợ** Transactional Rollback (Lỗi 1 dòng thì các dòng khác vẫn insert).
- **Chiến lược:** 
  1. Catch lỗi trả về từ từng request trong Batch.
  2. Map ngược lỗi đó lại dòng Excel ban đầu.
  3. Sau khi chạy xong, UI hiển thị số lượng Thành công / Thất bại.
  4. Cho phép Admin **"Xuất file báo lỗi"** (file Excel chỉ chứa các dòng thất bại kèm 1 cột ghi rõ lý do lỗi) để họ sửa và upload lại chính file đó (cơ chế Upsert sẽ đảm bảo không bị duplicate các dòng đã thành công trước đó).

---
*(Xem chi tiết phản biện 20 điểm ở khung chat để hiểu rõ tại sao bản thiết kế này phù hợp 100% với codebase hiện tại).*
