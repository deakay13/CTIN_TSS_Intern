# Edit Project Internal Code Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho phép Manager và UnitManager sửa mã nội bộ của dự án hiện có với kiểm tra quyền, trùng mã và lịch sử đầy đủ.

**Architecture:** UI mở trường `internalCode` theo role, còn toàn bộ quyết định bảo mật và ưu tiên mã được thực thi lại trong `ProjectService`. Repository hỗ trợ lấy mã đang hoạt động và loại trừ chính dự án đang cập nhật để kiểm tra duy nhất chính xác.

**Tech Stack:** TypeScript 4.7, React 17, SPFx 1.20, Jest 29, ts-jest.

## Global Constraints

- Chỉ `Manager` và `UnitManager` có quyền thay đổi mã nội bộ bằng tay.
- Mã nội bộ không được để trống khi chỉnh sửa.
- So sánh trùng mã không phân biệt hoa/thường và loại trừ chính dự án đang sửa.
- Mã nhập tay thắng khi cùng lần lưu có thay đổi BU/AM.
- Nếu mã không đổi nhưng BU/AM đổi, tiếp tục tự sinh theo rule hiện tại.
- Không thêm cột SharePoint, không migration dữ liệu cũ và không thay đổi `ProjectCode`.
- Không thực hiện thao tác Git.

---

### Task 1: Bổ sung test service cho quy tắc sửa mã

**Files:**
- Modify: `test/features/projects/services/ProjectService.test.ts`

**Interfaces:**
- Consumes: `ProjectService.update(id, payload, actorEmail, details?)`.
- Produces: regression tests cho quyền, mã trùng, ưu tiên mã tay và rule BU/AM.

- [ ] **Step 1: Mở rộng repository mock và tạo helper input**

Thêm `update` và `getActiveInternalCodes` vào repository mock, đồng thời tạo input từ project:

```ts
function createInput(project: IProject, overrides: Partial<IProjectInput> = {}): IProjectInput {
  return {
    internalCode: project.internalCode,
    title: project.title,
    description: project.description,
    startDate: project.startDate,
    milestoneId: project.milestoneId ?? 1,
    currentProgress: project.currentProgress,
    statusId: project.statusId ?? 2,
    budget: project.budget,
    customer: project.customer,
    businessUnitCode: project.businessUnitCode,
    am: project.am,
    technologyIds: project.technologyIds,
    leaderEmail: project.leaderEmail,
    memberEmails: project.memberEmails,
    ...overrides,
  };
}
```

- [ ] **Step 2: Viết các test đang thất bại**

Các test phải chứng minh:

```ts
it("allows Manager to replace an existing internal code", async () => { /* expect update internalCode MANUAL-001 */ });
it("allows an editable UnitManager to replace an existing internal code", async () => { /* expect update internalCode MANUAL-002 */ });
it("blocks Employee from changing the internal code", async () => { /* expect permission error and no update */ });
it("rejects a duplicate internal code case-insensitively", async () => { /* active code manual-003 rejects MANUAL-003 */ });
it("prefers a manually changed code when BU and AM also change", async () => { /* generateInternalCode not called */ });
it("keeps auto-generation when BU changes without a manual code change", async () => { /* expect generated code */ });
it("rejects a blank internal code on update", async () => { /* expect blank-code error */ });
```

- [ ] **Step 3: Chạy test để xác nhận trạng thái đỏ**

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npx jest --config jest.config.js --runInBand test/features/projects/services/ProjectService.test.ts
```

Expected: các test mới fail vì service chưa thực thi quy tắc mới. Nếu Jest vẫn không khởi động do `jest-util`, ghi nhận blocker môi trường trước khi tiếp tục.

### Task 2: Hỗ trợ loại trừ dự án hiện tại khi kiểm tra trùng

**Files:**
- Modify: `src/features/projects/repositories/ProjectRepository.ts:522`

**Interfaces:**
- Consumes: optional `excludeProjectId?: number`.
- Produces: `getActiveInternalCodes(excludeProjectId?: number): Promise<string[]>`.

- [ ] **Step 1: Mở rộng repository method**

```ts
public async getActiveInternalCodes(excludeProjectId?: number): Promise<string[]> {
  const items = await this.getAllItems<ISPProjectItem>(LIST_TITLE, {
    select: ["Id", "ProjectInternalCode"],
    filter: "IsDeleted ne 1",
  });

  return items
    .filter((item) => item.Id !== excludeProjectId)
    .map((item) => item.ProjectInternalCode)
    .filter((code): code is string => typeof code === "string" && code.trim().length > 0);
}
```

- [ ] **Step 2: Chạy TypeScript compiler**

```powershell
npx tsc -p tsconfig.json --noEmit
```

Expected: exit code `0`.

### Task 3: Thực thi quyền và quy tắc ưu tiên tại service

**Files:**
- Modify: `src/features/projects/services/ProjectService.ts:164`
- Modify: `src/features/projects/services/ProjectService.ts:217`

**Interfaces:**
- Consumes: `IProjectInput.internalCode`, role hiện tại, project hiện tại và `getActiveInternalCodes(excludeProjectId?)`.
- Produces: payload update có mã cuối cùng hợp lệ hoặc lỗi nghiệp vụ rõ ràng.

- [ ] **Step 1: Tách kiểm tra duy nhất dùng chung**

```ts
private async assertInternalCodeAvailable(
  requestedCode: string,
  excludeProjectId?: number,
): Promise<void> {
  const activeCodes = await this.repo.getActiveInternalCodes(excludeProjectId);
  const normalizedRequestedCode = requestedCode.toUpperCase();
  if (activeCodes.some((code) => normalizeInternalCode(code).toUpperCase() === normalizedRequestedCode)) {
    throw new Error(`Mã nội bộ "${requestedCode}" đã tồn tại, vui lòng nhập mã khác.`);
  }
}
```

`resolveInternalCodeForCreate` gọi helper này với mã đã trim và không truyền `excludeProjectId`.

- [ ] **Step 2: Xử lý mã trong update sau khi xác nhận canEdit**

```ts
const requestedCode = normalizeInternalCode(payload.internalCode);
const existingCode = normalizeInternalCode(existingProject.internalCode);
if (!requestedCode) {
  throw new Error("Mã nội bộ không được để trống khi chỉnh sửa.");
}

const internalCodeChanged = requestedCode !== existingCode;
if (internalCodeChanged && role !== SRMRole.Manager && role !== SRMRole.UnitManager) {
  throw new Error("Bạn không có quyền thay đổi mã nội bộ của dự án.");
}

let nextInternalCode = existingCode;
if (internalCodeChanged) {
  await this.assertInternalCodeAvailable(requestedCode, id);
  nextInternalCode = requestedCode;
} else if (buChanged || amChanged) {
  nextInternalCode = await this.generateInternalCode(payload);
}
finalPayload.internalCode = nextInternalCode;
```

- [ ] **Step 3: Chỉ thêm lịch sử khi mã cuối cùng thực sự thay đổi**

```ts
if (nextInternalCode !== existingCode) {
  const codeChangeMsg = `• Mã nội bộ: "${existingProject.internalCode || ""}" ➔ "${nextInternalCode}"`;
  details = details ? `${details}\n${codeChangeMsg}` : `Chi tiết cập nhật:\n${codeChangeMsg}`;
}
```

- [ ] **Step 4: Chạy lại test service**

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npx jest --config jest.config.js --runInBand test/features/projects/services/ProjectService.test.ts
```

Expected: toàn bộ test trong file pass.

### Task 4: Mở trường mã nội bộ đúng role trên UI

**Files:**
- Modify: `src/features/projects/components/ProjectForm/ProjectForm.tsx:301`
- Modify: `src/features/projects/components/ProjectForm/ProjectForm.tsx:444`
- Modify: `src/features/projects/viewmodels/useProjectFormVM.ts:420`

**Interfaces:**
- Consumes: `currentUserRole`, `isEdit`, `isFormReadOnly`, `form.internalCode`.
- Produces: input chỉnh sửa cho Manager/UnitManager và hiển thị chỉ đọc cho Employee.

- [ ] **Step 1: Tính quyền chỉnh sửa mã trên UI**

```ts
const canEditInternalCode =
  !isEdit ||
  currentUserRole === SRMRole.Manager ||
  currentUserRole === SRMRole.UnitManager;
```

- [ ] **Step 2: Render input hoặc readonly theo quyền**

```tsx
{canEditInternalCode ? (
  <CustomTextField
    label={isEdit ? "Mã nội bộ" : "Mã nội bộ (không bắt buộc)"}
    value={form.internalCode}
    onChange={(value) => setField("internalCode", value)}
    placeholder={isEdit ? "Nhập mã nội bộ" : "Nhập mã nội bộ (nếu có). Để trống để tự động sinh"}
    readOnly={isFormReadOnly}
    error={errors.internalCode}
  />
) : (
  <>
    <span className={styles.readonlyLabel}>Mã nội bộ</span>
    <div className={styles.readonlyValue}>{form.internalCode || "—"}</div>
  </>
)}
```

- [ ] **Step 3: Thêm validation phía client cho edit**

```ts
if (projectId && !payload.internalCode?.trim()) {
  newErrors.internalCode = "Mã nội bộ không được để trống khi chỉnh sửa.";
}
```

- [ ] **Step 4: Chạy TypeScript compiler**

```powershell
npx tsc -p tsconfig.json --noEmit
```

Expected: exit code `0`.

### Task 5: Kiểm chứng hồi quy

**Files:**
- Verify: `src/features/projects/**/*.{ts,tsx}`
- Verify: `test/features/projects/services/ProjectService.test.ts`

**Interfaces:**
- Consumes: implementation hoàn chỉnh.
- Produces: bằng chứng compiler, test và encoding.

- [ ] **Step 1: Chạy targeted test và toàn bộ test suite**

```powershell
$env:NODE_PATH = "node_modules\jest\node_modules"
npx jest --config jest.config.js --runInBand test/features/projects/services/ProjectService.test.ts
npm test -- --runInBand
```

Expected: tests pass; nếu suite không khởi động vì dependency môi trường, báo chính xác số test đã/không chạy.

- [ ] **Step 2: Chạy TypeScript compiler**

```powershell
npx tsc -p tsconfig.json --noEmit
```

Expected: exit code `0`.

- [ ] **Step 3: Quét mojibake toàn source**

```powershell
rg -n -P "\x{00C3}[\x{0080}-\x{00BF}]|\x{00C2}[\x{0080}-\x{00BF}]|\x{00C4}[\x{0080}-\x{00BF}]|\x{00E2}[\x{0080}-\x{00BF}]" src -g "*.ts" -g "*.tsx" -g "*.scss" -g "*.json"
```

Expected: exit code `1` và output rỗng.

- [ ] **Step 4: Bàn giao không-Git**

Báo chính xác file đã sửa, hành vi mới, kết quả test/compiler/scan. Không chạy hoặc đề xuất Git.
