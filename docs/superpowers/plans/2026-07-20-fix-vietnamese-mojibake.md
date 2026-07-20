# Fix Vietnamese Mojibake Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Loại bỏ toàn bộ chuỗi tiếng Việt bị mojibake trong `src` mà không thay đổi logic hoặc dữ liệu SharePoint.

**Architecture:** Dùng một phép quét ký tự đáng ngờ làm regression check cho toàn bộ source, sau đó sửa có chọn lọc các literal/comment bị hỏng tại nguồn. Không tự động chuyển mã toàn file; giữ UTF-8 và xác nhận bằng quét lại cùng TypeScript compiler.

**Tech Stack:** TypeScript 4.7, React 17, SPFx 1.20, PowerShell, ripgrep.

## Global Constraints

- Chỉ sửa chuỗi mojibake có bằng chứng trong `src`.
- Không thay đổi biểu thức, điều kiện, payload hoặc luồng nghiệp vụ.
- Không migration hay cập nhật dữ liệu SharePoint hiện có.
- Không chạy hoặc đề xuất lệnh Git.

---

### Task 1: Thiết lập regression check cho mojibake

**Files:**
- Inspect: `src/**/*.{ts,tsx,scss,json}`

**Interfaces:**
- Consumes: source UTF-8 hiện tại.
- Produces: danh sách chính xác các dòng cần sửa.

- [ ] **Step 1: Chạy phép kiểm tra đang thất bại**

```powershell
rg -n -P "\x{00C3}[\x{0080}-\x{00BF}]|\x{00C2}[\x{0080}-\x{00BF}]|\x{00C4}[\x{0080}-\x{00BF}]|\x{00E2}[\x{0080}-\x{00BF}]" src -g "*.ts" -g "*.tsx" -g "*.scss" -g "*.json"
```

Expected before fix: exit code `0` và các kết quả đều trỏ tới `src/features/projects/viewmodels/useProjectFormVM.ts`.

- [ ] **Step 2: Xác nhận encoding của file lỗi**

```powershell
$bytes = [System.IO.File]::ReadAllBytes("src\features\projects\viewmodels\useProjectFormVM.ts")
($bytes[0..2] | ForEach-Object { $_.ToString("X2") }) -join " "
```

Expected: `EF BB BF`, chứng minh file là UTF-8 BOM và lỗi nằm trong nội dung literal, không phải cấu hình font.

### Task 2: Sửa các chuỗi tiếng Việt tại nguồn

**Files:**
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:18`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:191`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:288`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:305`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:331`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:342`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:364`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:371`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:396`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:420`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:440`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:463`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:469`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:486`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:506`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:516`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:521`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:531`

**Interfaces:**
- Consumes: cùng biến nội suy và cùng điều kiện hiện có.
- Produces: thông báo UI và lịch sử mới bằng tiếng Việt UTF-8 đúng.

- [ ] **Step 1: Sửa comment bị mojibake, không đổi code thực thi**

Các comment sau phải đọc đúng:

```ts
// 1. Khớp chính xác tiền tố email
// 2. Khớp bỏ chữ số cuối
// 3. Khớp theo tên nhân viên bỏ dấu
// memberOptions: giống personOptions nhưng Manager bị loại khỏi danh sách thành viên
// Manager / UnitManager: toàn bộ nhân viên TVGP + phòng con
// Manager không được tự add mình vào Members — loại email của họ ra khỏi memberOptions
// Guard: nếu đã theo dõi APC thì lock 3 field matching criteria
```

- [ ] **Step 2: Sửa thông báo tải dữ liệu và validation**

Các literal phải là:

```ts
"Tải danh sách khách hàng"
"Không tìm thấy dự án hoặc bạn không có quyền truy cập."
"Không thể tải dữ liệu form."
"Trống"
"Tên dự án là bắt buộc."
"Vui lòng chọn ít nhất một công nghệ."
"Vui lòng chọn giai đoạn dự án."
"Vui lòng chọn kết quả dự án."
"Thông tin khách hàng là bắt buộc."
"Vui lòng chọn Business Unit."
"Vui lòng nhập email Account Manager."
```

- [ ] **Step 3: Sửa toast và cảnh báo xác nhận**

```ts
toast.error("Xung đột dữ liệu: Dự án này vừa được chỉnh sửa bởi người khác. Vui lòng sao lưu thay đổi và tải lại trang.");
setPendingWarning(`Bạn đang gỡ người quản lý (Trưởng phòng / Lãnh đạo Trung tâm) "${names}" ra khỏi dự án. Bạn có chắc chắn muốn thực hiện thay đổi này?`);
specialHistoryMsg = `\n• Cảnh báo gỡ quản trị viên: Đã gỡ người quản lý (${names}) ra khỏi dự án.`;
toast.success(projectId ? "Cập nhật dự án thành công!" : "Tạo dự án thành công!");
```

- [ ] **Step 4: Sửa nội dung lịch sử, giữ nguyên biến nội suy**

Mỗi dòng lịch sử tiếp tục dùng đúng điều kiện hiện tại và các nhãn sau:

```text
• Tên dự án: <cũ> ➔ <mới>
• Mô tả: <cũ> ➔ <mới>
• Ngày bắt đầu: <cũ> ➔ <mới>
• Giai đoạn: <cũ> ➔ <mới>
• Tiến độ hiện tại: <cũ> ➔ <mới>
• Kết quả dự án: <cũ> ➔ <mới>
• Ngân sách: <cũ> ➔ <mới>
• Khách hàng: <cũ> ➔ <mới>
• BU: <cũ> ➔ <mới>
• AM: <cũ> ➔ <mới>
• Phụ trách: <cũ> ➔ <mới>
• Thành viên: <cũ> ➔ <mới>
• Công nghệ: <cũ> ➔ <mới>
```

Các action/detail phải là:

```ts
"Chi tiết cập nhật:\n"
"Cập nhật dự án"
"Tạo dự án"
```

### Task 3: Kiểm chứng toàn bộ source

**Files:**
- Verify: `src/**/*.{ts,tsx,scss,json}`
- Verify: `src/features/projects/viewmodels/useProjectFormVM.ts`

**Interfaces:**
- Consumes: source sau khi sửa.
- Produces: bằng chứng không còn mojibake và TypeScript hợp lệ.

- [ ] **Step 1: Chạy lại regression check**

```powershell
rg -n -P "\x{00C3}[\x{0080}-\x{00BF}]|\x{00C2}[\x{0080}-\x{00BF}]|\x{00C4}[\x{0080}-\x{00BF}]|\x{00E2}[\x{0080}-\x{00BF}]" src -g "*.ts" -g "*.tsx" -g "*.scss" -g "*.json"
```

Expected after fix: exit code `1` với output rỗng, nghĩa là không còn kết quả khớp.

- [ ] **Step 2: Kiểm tra các chuỗi quan trọng**

```powershell
rg -n "Vui lòng chọn Business Unit|Vui lòng nhập email Account Manager|Cập nhật dự án thành công|Chi tiết cập nhật" src/features/projects/viewmodels/useProjectFormVM.ts
```

Expected: các dòng hiển thị tiếng Việt đúng.

- [ ] **Step 3: Chạy TypeScript compiler**

```powershell
npx tsc -p tsconfig.json --noEmit
```

Expected: exit code `0`.

- [ ] **Step 4: Chạy test hiện có**

```powershell
npm test -- --runInBand
```

Expected: test pass; nếu Jest vẫn lỗi thiếu `jest-util`, ghi nhận đó là lỗi dependency hiện có và không tự ý sửa dependency ngoài phạm vi.

- [ ] **Step 5: Bàn giao**

Báo file đã sửa, kết quả quét, TypeScript và Jest. Không chạy Git và không khẳng định test pass nếu Jest không khởi động được.
