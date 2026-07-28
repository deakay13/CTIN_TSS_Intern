# CTIN-TSS Selected HRM Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bổ sung vào `AGENTS.md` các rule SPFx, SharePoint và React dùng chung đã được chọn lọc từ CTIN-HRM.

**Architecture:** Tiếp tục dùng một file `AGENTS.md` duy nhất tại thư mục gốc. Các rule mới được viết ngắn gọn theo ngữ cảnh TSS; không sao chép rule nghiệp vụ HRM, không thêm cấu trúc `.agents/rules/`, và không bổ sung yêu cầu bắt buộc đọc tài liệu, chạy test hoặc build.

**Tech Stack:** Markdown, SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Gulp/SPFx build pipeline

## Global Constraints

- `AGENTS.md` tiếp tục viết bằng tiếng Việt và áp dụng cho toàn repository.
- Không sao chép các rule nghiệp vụ nhân sự, chấm công, chứng chỉ, `LĐCT`, `LST_Resources` hoặc lookup riêng của HRM.
- Không thêm quy định dùng `pnpm`.
- Không thêm rule PDF/Excel.
- Không thêm quy tắc cấm sửa `src/core` hoặc bắt buộc sao chép component.
- Không thêm yêu cầu bắt buộc đọc tài liệu, chạy test hoặc chạy build.
- Không thay đổi dependency, lockfile, source code hoặc cấu hình runtime.

---

### Task 1: Bổ sung rule dùng chung vào AGENTS.md

**Files:**
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: Thiết kế tại `docs/superpowers/specs/2026-07-28-agents-md-design.md`.
- Produces: Một `AGENTS.md` ngắn gọn với các rule TSS đã được chọn lọc từ CTIN-HRM.

- [ ] **Step 1: Chạy kiểm tra để xác nhận các rule mới chưa tồn tại đầy đủ**

Run:

```powershell
$content = Get-Content -LiteralPath AGENTS.md -Raw
$newRules = @(
  'Fluent UI v8',
  'src/config/EnvConfig.ts',
  'internal field name',
  '$top >= 5000',
  'React 18/19'
)
$present = @($newRules | Where-Object { $content.Contains($_) })
if ($present.Count -eq $newRules.Count) {
  throw 'AGENTS.md đã chứa toàn bộ rule mới; không còn thay đổi để triển khai.'
}
Write-Output "Thiếu $($newRules.Count - $present.Count) nhóm rule đã duyệt."
```

Expected: Lệnh thành công và báo còn thiếu ít nhất một nhóm rule.

- [ ] **Step 2: Cập nhật AGENTS.md bằng nội dung đã duyệt**

Thay toàn bộ nội dung `AGENTS.md` bằng:

```markdown
# Hướng dẫn làm việc trong CTIN-TSS

## Phạm vi

File này áp dụng cho toàn bộ repository.

## Tổng quan

- Hệ thống sử dụng SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8 và Gulp/SPFx build pipeline.
- `src/core` chứa thành phần và hạ tầng dùng chung.
- `src/features` chứa mã nguồn theo từng nghiệp vụ.
- `src/webparts` là điểm khởi tạo và tích hợp SPFx.

## Kiến trúc

- Tuân theo luồng trách nhiệm `Page/Component → ViewModel → Service → Repository`.
- Tránh tạo phụ thuộc trực tiếp giữa các feature.
- Chỉ đặt mã dùng chung thực sự trong `src/core`.
- Ưu tiên tái sử dụng `src/core/ui`, hooks và helpers trước khi tạo thành phần tương đương.

## React và giao diện

- Giữ tương thích React 17 và Fluent UI v8.
- Không đưa pattern React 18/19 hoặc UI/state library mới vào khi chưa được yêu cầu.
- Không khai báo React component bên trong một React component khác.

## Cấu hình môi trường

- Được phép chỉnh sửa `.env` và `.env.staging` khi cấu hình tên bảng hoặc SharePoint List.
- Giữ tên biến đồng bộ giữa hai file; giá trị có thể khác theo môi trường.
- Không lưu mật khẩu, token, client secret hoặc thông tin nhạy cảm trong hai file.
- Khi đổi tên biến môi trường, cập nhật toàn bộ nơi sử dụng tương ứng.
- Không sửa trực tiếp `src/config/EnvConfig.ts`; chỉnh file môi trường rồi để Gulp sinh lại file này.

## SharePoint

- Xác minh internal field name thay vì suy ra từ display name.
- Xác minh payload cho lookup, person, date và choice trước khi ghi dữ liệu.
- Với list lớn, tránh truy vấn không giới hạn và không dùng toán tử OData `ne`.
- Không đặt `$top >= 5000`; dùng kích thước trang nhỏ hơn và đi tiếp bằng `nextLink`.

## Quy tắc thay đổi

- Đọc file liên quan trước khi sửa; giữ cấu trúc thư mục, cách đặt tên và pattern hiện có.
- Không làm mất hoặc ghi đè thay đổi có sẵn trong worktree.
- Không refactor ngoài phạm vi yêu cầu.
- Không thêm dependency khi không cần thiết.
- Không cập nhật lockfile nếu dependency không thay đổi.
- Không thay build tool, package manager, phiên bản Node hoặc file đóng gói khi chưa có yêu cầu rõ ràng.
- Không xóa file hoặc thêm tính năng, abstraction hay fallback mang tính phỏng đoán.
- Khi bàn giao, nêu các file đã sửa và rủi ro còn lại nếu có.
```

- [ ] **Step 3: Kiểm tra rule bắt buộc và rule bị loại**

Run:

```powershell
$content = Get-Content -LiteralPath AGENTS.md -Raw
$required = @(
  'Fluent UI v8',
  'Gulp/SPFx build pipeline',
  'src/config/EnvConfig.ts',
  'internal field name',
  'lookup, person, date và choice',
  'OData `ne`',
  '$top >= 5000',
  'nextLink',
  'React 18/19',
  'Không khai báo React component bên trong một React component khác',
  'Đọc file liên quan trước khi sửa'
)
$excluded = @(
  'LĐCT',
  'LST_Resources',
  'pnpm',
  'PDF',
  'Excel',
  'bắt buộc đọc tài liệu',
  'bắt buộc chạy test',
  'bắt buộc chạy build'
)
$missing = @($required | Where-Object { -not $content.Contains($_) })
$unexpected = @($excluded | Where-Object { $content.Contains($_) })
if ($missing.Count -gt 0) { throw "Thiếu rule: $($missing -join ', ')" }
if ($unexpected.Count -gt 0) { throw "Có rule bị loại: $($unexpected -join ', ')" }
Write-Output 'AGENTS.md chứa đúng bộ rule đã duyệt.'
```

Expected: `AGENTS.md chứa đúng bộ rule đã duyệt.`

- [ ] **Step 4: Kiểm tra diff chỉ sửa AGENTS.md**

Run:

```powershell
git diff --check -- AGENTS.md
git diff -- AGENTS.md
```

Expected: Không có lỗi whitespace; diff chỉ bổ sung hoặc sắp xếp lại các rule đã duyệt trong `AGENTS.md`.

- [ ] **Step 5: Commit thay đổi**

```powershell
git add -- AGENTS.md
git commit -m "docs: add selected SPFx and SharePoint agent rules"
```

Expected: Commit chỉ chứa `AGENTS.md`.
