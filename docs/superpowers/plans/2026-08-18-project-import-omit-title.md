# Bỏ Title khỏi payload Import Project Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Không gửi `ProjectCode` vào `TSS_Projects.Title` khi import Project.

**Architecture:** Chỉ thay đổi payload được tạo trong `ProjectDataImportService._importProjects`. Một unit test cô lập service với `SPHttpClient` giả, kiểm tra payload POST tạo Project không chứa `Title` nhưng vẫn chứa `ProjectCode`.

**Tech Stack:** TypeScript 4.7, Jest 29, SPFx `SPHttpClient` mock.

---

## Cấu trúc file

- Sửa `src/features/supportImport/services/ProjectDataImportService.ts`: bỏ trường `Title` khỏi payload `TSS_Projects`.
- Tạo `test/features/supportImport/services/ProjectDataImportService.test.ts`: kiểm tra payload tạo Project.

### Task 1: Kiểm tra payload Import Project

**Files:**
- Create: `test/features/supportImport/services/ProjectDataImportService.test.ts`

- [x] **Step 1: Viết test thất bại cho payload không có Title**

```ts
import { ProjectDataImportService } from "@features/supportImport/services/ProjectDataImportService";

describe("ProjectDataImportService", () => {
  it("does not send Title when creating a Project", async () => {
    const get = jest.fn().mockResolvedValue({ json: async () => ({ value: [] }) });
    const post = jest.fn().mockResolvedValue({ json: async () => ({ Id: 1 }) });
    const service = new ProjectDataImportService({ get, post } as any, "https://example.test");

    await service.importData([{
      id: "1", projectCode: "PRJ-001", projectName: "Project One", po: "",
      deviceName: "", partNumber: "", serialNumber: "", customer: "", startDate: "",
      endDate: "", supplier: "", startDateSup: "", endDateSup: "",
      customerWarning: "", vendorWarning: "", snWarranty: "",
    }], jest.fn());

    const payload = JSON.parse(post.mock.calls[0][2].body as string);
    expect(payload).toMatchObject({ ProjectCode: "PRJ-001", ProjectName: "Project One" });
    expect(payload).not.toHaveProperty("Title");
  });
});
```

- [x] **Step 2: Chạy test để xác nhận thất bại**

Run: `.\\node_modules\\.bin\\jest test/features/supportImport/services/ProjectDataImportService.test.ts --runInBand`

Expected: FAIL vì payload hiện tại chứa `Title: "PRJ-001"`.

### Task 2: Bỏ ánh xạ Title

**Files:**
- Modify: `src/features/supportImport/services/ProjectDataImportService.ts:89-103`
- Test: `test/features/supportImport/services/ProjectDataImportService.test.ts`

- [x] **Step 1: Xóa thuộc tính Title khỏi payload Project**

Xóa đúng dòng sau, không đổi bất kỳ thuộc tính nào khác:

```ts
Title: r.projectCode,
```

Payload sau thay đổi bắt đầu như sau:

```ts
const payload = {
  ProjectCode: r.projectCode,
  ProjectName: r.projectName,
  ServiceStartDate: r.startDate || null,
```

- [x] **Step 2: Chạy unit test liên quan**

Run: `.\\node_modules\\.bin\\jest test/features/supportImport/services/ProjectDataImportService.test.ts --runInBand`

Expected: PASS với một test; payload vẫn có `ProjectCode` và không có `Title`.

- [x] **Step 3: Kiểm tra thay đổi cuối**

Run: `git diff --check`

Expected: không có lỗi whitespace. Giữ thay đổi unstaged để người dùng tự commit.
