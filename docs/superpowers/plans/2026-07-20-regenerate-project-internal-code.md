# Regenerate Project Internal Code Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm thao tác sinh lại mã nội bộ tự động một lần cho Manager và UnitManager trên form chỉnh sửa dự án.

**Architecture:** Form giữ cờ tạm `regenerateInternalCode` và gửi cờ này trong payload lúc cập nhật. `ProjectService` kiểm tra quyền và sinh mã tại thời điểm lưu bằng BU/AM cuối cùng; repository tiếp tục chỉ ghi `ProjectInternalCode` và bỏ qua cờ điều khiển.

**Tech Stack:** TypeScript 4.7, React 17, SPFx 1.20, Jest 29, ts-jest.

## Global Constraints

- Chỉ `Manager` và `UnitManager` có quyền yêu cầu sinh lại mã.
- Nhấn nút không ghi SharePoint; mã chỉ đổi khi cập nhật thành công.
- Mã tự sinh dùng BU/AM cuối cùng tại thời điểm lưu.
- Không lưu chế độ Auto/Manual và không thêm cột SharePoint.
- Không tác động `ProjectCode`, worklog hoặc dữ liệu dự án khác.
- Không thực hiện thao tác Git.

---

### Task 1: Viết test service cho yêu cầu sinh lại

**Files:**
- Modify: `test/features/projects/services/ProjectService.test.ts`

**Interfaces:**
- Consumes: `ProjectService.update` với payload mở rộng `{ regenerateInternalCode: true }`.
- Produces: regression tests về quyền và thứ tự ưu tiên.

- [ ] **Step 1: Viết test đang thất bại**

Thêm các test:

```ts
it("regenerates the internal code for Manager when explicitly requested", async () => {
  // generateInternalCode trả AUTO-NEW; repository.update phải nhận AUTO-NEW.
});

it("uses the final BU and AM when regeneration is requested", async () => {
  // payload BU2/new.am phải được truyền nguyên vẹn vào generateInternalCode.
});

it("prefers explicit regeneration over a typed internal code", async () => {
  // payload có MANUAL-DRAFT và cờ true vẫn phải lưu AUTO-NEW.
});

it("blocks Employee from requesting internal code regeneration", async () => {
  // reject đúng thông báo và repository.update không được gọi.
});
```

- [ ] **Step 2: Chạy targeted test để xác nhận RED**

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npx jest --config jest.config.js --runInBand test/features/projects/services/ProjectService.test.ts
```

Expected: test mới fail vì service chưa đọc cờ và chưa kiểm tra quyền sinh lại.

### Task 2: Thêm cờ điều khiển và xử lý backend

**Files:**
- Modify: `src/features/projects/models/IProject.ts:84`
- Modify: `src/features/projects/services/ProjectService.ts:253`

**Interfaces:**
- Consumes: `IProjectInput.regenerateInternalCode?: boolean`.
- Produces: mã tự sinh hoặc lỗi quyền; cờ không đi thành field SharePoint.

- [ ] **Step 1: Mở rộng input model**

```ts
export interface IProjectInput {
  // existing fields
  regenerateInternalCode?: boolean;
}
```

- [ ] **Step 2: Thêm kiểm tra quyền và ưu tiên sinh lại trong update**

```ts
const regenerationRequested = payload.regenerateInternalCode === true;
if (
  regenerationRequested &&
  role !== SRMRole.Manager &&
  role !== SRMRole.UnitManager
) {
  throw new Error("Bạn không có quyền sinh lại mã nội bộ của dự án.");
}

if (!regenerationRequested && !requestedCode) {
  throw new Error("Mã nội bộ không được để trống khi chỉnh sửa.");
}

if (regenerationRequested) {
  nextInternalCode = await this.generateInternalCode(payload);
} else if (internalCodeChanged) {
  // existing manual update flow
}
```

- [ ] **Step 3: Chạy targeted test để xác nhận GREEN**

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npx jest --config jest.config.js --runInBand test/features/projects/services/ProjectService.test.ts
```

Expected: toàn bộ test project service pass.

### Task 3: Thêm trạng thái và thao tác trên form

**Files:**
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:120`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:137`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:345`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:379`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:401`
- Modify: `src/features/projects/components/ProjectForm/ProjectForm.tsx:258`
- Modify: `src/features/projects/components/ProjectForm/ProjectForm.tsx:449`

**Interfaces:**
- Consumes: BU, AM, quyền chỉnh sửa mã và `form.regenerateInternalCode`.
- Produces: nút yêu cầu/hủy sinh lại và payload backend.

- [ ] **Step 1: Thêm state vào FormState và dữ liệu khởi tạo**

```ts
interface FormState {
  internalCode: string;
  regenerateInternalCode: boolean;
  // existing fields
}

const EMPTY_FORM: FormState = {
  internalCode: "",
  regenerateInternalCode: false,
  // existing fields
};
```

Khi tải dự án, `initialData.regenerateInternalCode` luôn là `false`.

- [ ] **Step 2: Thêm handler yêu cầu/hủy và hủy cờ khi nhập tay**

```ts
const requestInternalCodeRegeneration = React.useCallback(() => {
  setForm((previous) => ({ ...previous, regenerateInternalCode: true }));
  setErrors((previous) => ({ ...previous, internalCode: "" }));
}, []);

const cancelInternalCodeRegeneration = React.useCallback(() => {
  setForm((previous) => ({ ...previous, regenerateInternalCode: false }));
}, []);
```

Trong `setField`, khi `key === "internalCode"`, đặt `next.regenerateInternalCode = false`.

- [ ] **Step 3: Gửi cờ trong payload và điều chỉnh validation**

```ts
const payload: IProjectInput = {
  internalCode: form.internalCode?.trim() || "",
  regenerateInternalCode: form.regenerateInternalCode,
  // existing fields
};

if (projectId && !payload.regenerateInternalCode && !payload.internalCode?.trim()) {
  newErrors.internalCode = "Mã nội bộ không được để trống khi chỉnh sửa.";
}
```

- [ ] **Step 4: Render nút và trạng thái**

Khi edit và `canEditInternalCode`:

```tsx
<CustomTextField
  // existing props
  readOnly={isFormReadOnly || form.regenerateInternalCode}
/>
{form.regenerateInternalCode ? (
  <>
    <span>Mã mới sẽ được tự động sinh khi cập nhật.</span>
    <button type="button" onClick={cancelInternalCodeRegeneration}>Hủy sinh tự động</button>
  </>
) : (
  <button
    type="button"
    onClick={requestInternalCodeRegeneration}
    disabled={!form.businessUnitCode || !form.am || isFormReadOnly}
  >
    Sinh lại tự động
  </button>
)}
```

- [ ] **Step 5: Chạy TypeScript compiler**

```powershell
npx tsc -p tsconfig.json --noEmit
```

Expected: exit code `0`.

### Task 4: Kiểm chứng hồi quy

**Files:**
- Verify: `src/features/projects/**/*.{ts,tsx}`
- Verify: `test/features/projects/services/ProjectService.test.ts`

**Interfaces:**
- Consumes: implementation hoàn chỉnh.
- Produces: bằng chứng test, compiler và encoding.

- [ ] **Step 1: Chạy targeted tests**

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npx jest --config jest.config.js --runInBand test/features/projects/services/ProjectService.test.ts
```

Expected: toàn bộ targeted tests pass.

- [ ] **Step 2: Chạy TypeScript compiler**

```powershell
npx tsc -p tsconfig.json --noEmit
```

Expected: exit code `0`.

- [ ] **Step 3: Quét mojibake toàn source**

```powershell
rg -n -P "\x{00C3}[\x{0080}-\x{00BF}]|\x{00C2}[\x{0080}-\x{00BF}]|\x{00C4}[\x{0080}-\x{00BF}]|\x{00E2}[\x{0080}-\x{00BF}]" src -g "*.ts" -g "*.tsx" -g "*.scss" -g "*.json"
```

Expected: exit code `1`, output rỗng.

- [ ] **Step 4: Bàn giao không-Git**

Báo file đã sửa, flow mới và kết quả kiểm chứng. Không chạy hoặc đề xuất Git.
