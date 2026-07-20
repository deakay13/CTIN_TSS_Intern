# Project Internal Code Inline Action Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hiển thị hành động sinh lại mã nội bộ bên trong ô nhập mã mà không làm thay đổi hành vi của các `CustomTextField` khác.

**Architecture:** Thêm prop tùy chọn `trailingAction?: React.ReactNode` cho `CustomTextField`. Chỉ input một dòng có action mới dùng khung `inputWithTrailingAction`; `ProjectForm` chịu trách nhiệm tạo nút và nội dung trạng thái, còn component dùng chung chỉ chịu trách nhiệm bố cục.

**Tech Stack:** React 17, TypeScript 4.7, SCSS Modules, Jest 29, react-test-renderer.

## Global Constraints

- Không thay đổi payload, service, quyền, quy tắc sinh mã, lịch sử thay đổi hoặc cấu trúc SharePoint.
- Không dùng `position: absolute` cho nút trong input.
- Các `CustomTextField` không truyền `trailingAction` phải giữ nguyên cấu trúc và hành vi hiện tại.
- Không chạy bất kỳ lệnh Git nào; người dùng tự quản lý Git.

---

### Task 1: Hỗ trợ trailing action trong CustomTextField

**Files:**
- Create: `test/core/ui/fields/CustomTextField.test.ts`
- Modify: `src/core/ui/fields/CustomTextField.tsx`
- Modify: `src/core/ui/styles/FormControls.module.scss`
- Modify: `src/core/ui/styles/FormControls.module.scss.ts`

**Interfaces:**
- Consumes: `React.ReactNode`, các prop hiện có của `ICustomTextFieldProps`.
- Produces: `trailingAction?: React.ReactNode`; class `inputWithTrailingAction`, `inputWithTrailingActionError`, `inputControlEmbedded`, `inputTrailingAction`.

- [ ] **Step 1: Viết test thất bại cho trailing action**

Tạo `test/core/ui/fields/CustomTextField.test.ts` với hai test dùng `react-test-renderer`: một test truyền button có `data-testid="trailing-action"` và xác nhận button nằm trong cùng input shell; một test không truyền action và xác nhận input cũ vẫn render trực tiếp dưới field group.

```ts
import * as React from "react";
import { create } from "react-test-renderer";
import CustomTextField from "../../../../src/core/ui/fields/CustomTextField";

describe("CustomTextField trailingAction", () => {
  it("renders a trailing action inside the input shell", () => {
    const renderer = create(
      React.createElement(CustomTextField, {
        label: "Mã nội bộ",
        value: "DHR22",
        trailingAction: React.createElement(
          "button",
          { type: "button", "data-testid": "trailing-action" },
          "Sinh lại tự động",
        ),
      }),
    );

    const shell = renderer.root.findByProps({ "data-input-with-trailing-action": true });
    expect(shell.findByProps({ "data-testid": "trailing-action" })).toBeDefined();
    expect(shell.findByType("input").props.value).toBe("DHR22");
    renderer.unmount();
  });

  it("keeps the existing direct input structure without a trailing action", () => {
    const renderer = create(
      React.createElement(CustomTextField, { label: "Tên", value: "SRM" }),
    );

    const input = renderer.root.findByType("input");
    expect(input.parent?.type).toBe("div");
    expect(input.parent?.findAllByProps({ "data-input-with-trailing-action": true })).toHaveLength(0);
    renderer.unmount();
  });
});
```

- [ ] **Step 2: Chạy test để xác nhận RED**

Run:

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npm test -- --runInBand test/core/ui/fields/CustomTextField.test.ts
```

Expected: FAIL vì `trailingAction` chưa tồn tại trong `ICustomTextFieldProps` hoặc action chưa được render.

- [ ] **Step 3: Thêm API và cấu trúc input shell tối thiểu**

Trong `CustomTextField.tsx`, thêm:

```ts
trailingAction?: React.ReactNode;
```

Khi trường là input một dòng và có `trailingAction`, render:

```tsx
<div
  className={`${styles.inputWithTrailingAction} ${error ? styles.inputWithTrailingActionError : ""}`.trim()}
  data-input-with-trailing-action
>
  <input className={`${controlClassName} ${styles.inputControlEmbedded}`} {...inputProps} />
  <div className={styles.inputTrailingAction}>{trailingAction}</div>
</div>
```

Nhánh không có action giữ nguyên thẻ `<input>` hiện tại. `select` và `multiline` không dùng biến thể action.

- [ ] **Step 4: Thêm style không dùng absolute**

Trong `FormControls.module.scss`, thêm khung flex có cùng border/background/radius với `.inputControl`, hiệu ứng `:focus-within`, biến thể lỗi, input nhúng không border/box-shadow và vùng action có `border-left`. Đồng bộ bốn class mới vào `FormControls.module.scss.ts` để TypeScript nhận diện.

- [ ] **Step 5: Chạy test để xác nhận GREEN**

Run:

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npm test -- --runInBand test/core/ui/fields/CustomTextField.test.ts
```

Expected: 2 tests PASS.

---

### Task 2: Đưa hành động sinh lại mã vào ô Mã nội bộ

**Files:**
- Modify: `src/features/projects/components/ProjectForm/ProjectForm.tsx`
- Modify: `src/features/projects/components/ProjectForm/ProjectForm.module.scss`
- Modify: `src/features/projects/components/ProjectForm/ProjectForm.module.scss.ts`
- Test: `test/core/ui/fields/CustomTextField.test.ts`

**Interfaces:**
- Consumes: `CustomTextField.trailingAction`, `requestInternalCodeRegeneration`, `cancelInternalCodeRegeneration`, `form.regenerateInternalCode`.
- Produces: nút nội tuyến `Sinh lại tự động`/`Hủy` và dòng trạng thái dưới ô.

- [ ] **Step 1: Đặt action hiện có vào prop trailingAction**

Trong `ProjectForm.tsx`, truyền button qua `trailingAction` chỉ khi `isEdit && canEditInternalCode`. Nút bình thường gọi `requestInternalCodeRegeneration`; nút `Hủy` gọi `cancelInternalCodeRegeneration`. Giữ nguyên toàn bộ điều kiện disabled hiện có.

```tsx
trailingAction={isEdit && canEditInternalCode ? (
  <button
    type="button"
    className={styles.internalCodeAction}
    onClick={form.regenerateInternalCode
      ? cancelInternalCodeRegeneration
      : requestInternalCodeRegeneration}
    disabled={form.regenerateInternalCode
      ? isFormReadOnly || saving
      : !form.businessUnitCode || !form.am || isFormReadOnly || saving}
  >
    {form.regenerateInternalCode ? "Hủy" : "Sinh lại tự động"}
  </button>
) : undefined}
```

Xóa khối button đang nằm bên dưới. Chỉ giữ dòng trạng thái bên dưới khi `form.regenerateInternalCode === true`.

- [ ] **Step 2: Thêm style nút nội tuyến thuộc ProjectForm**

Thêm `.internalCodeAction` vào `ProjectForm.module.scss`: nền trong suốt, không border, chữ primary, font 13px/600, padding gọn, bo góc 6px, `white-space: nowrap`, trạng thái hover/focus-visible/disabled rõ ràng. Đồng bộ class vào `ProjectForm.module.scss.ts`.

- [ ] **Step 3: Chạy kiểm tra component và TypeScript**

Run:

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npm test -- --runInBand test/core/ui/fields/CustomTextField.test.ts test/features/projects/services/ProjectService.test.ts
npx tsc --noEmit --pretty false
```

Expected: targeted tests PASS và TypeScript exit code 0.

- [ ] **Step 4: Quét lỗi mã hóa tiếng Việt**

Run:

```powershell
rg -n "Ã|Â|Ä|Æ|áº|á»|â€”|â€“|â†|ï¿½|�" src
```

Expected: không có kết quả.

- [ ] **Step 5: Bàn giao**

Báo các file đã thay đổi, kết quả targeted tests, TypeScript và quét mã hóa. Không chạy hoặc đề xuất lệnh Git.
