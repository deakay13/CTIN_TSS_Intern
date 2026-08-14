# MDM Customer Email Uniqueness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent duplicate customer email submissions in MDM and show a Vietnamese domain error if SharePoint detects a concurrent duplicate.

**Architecture:** Keep validation in `SupportCategoryManagementService`, where customer records are already loaded for code validation. Keep SharePoint response translation in `SupportCategoryRepository`, which owns the REST write boundary. The existing ViewModel and form already preserve a thrown error and display it inline, so they need no behavioral change.

**Tech Stack:** TypeScript 4.7, React 17, Jest, SPFx SharePoint REST repository.

---

## File structure

- Modify: `src/features/supportCatalog/services/SupportCategoryManagementService.ts` — normalize and validate the optional customer email before persistence.
- Modify: `src/features/supportCatalog/repositories/SupportCategoryRepository.ts` — recognize SharePoint's duplicate-email response at the persistence boundary.
- Modify: `test/features/supportCatalog/services/SupportCategoryManagementService.test.ts` — cover service-level create and edit validation.
- Modify: `test/features/supportCatalog/repositories/SupportCategoryRepository.test.ts` — cover duplicate-error translation and non-duplicate propagation.

### Task 1: Validate unique email in the management service

**Files:**
- Modify: `test/features/supportCatalog/services/SupportCategoryManagementService.test.ts`
- Modify: `src/features/supportCatalog/services/SupportCategoryManagementService.ts`

- [ ] **Step 1: Write failing service tests**

```typescript
it("rejects a duplicate email without calling saveCategory", async () => {
  const catalog = mockCatalog([{ id: 1, code: "KH-A", name: "A", email: "minhnv@ctin.vn", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true }]);
  const service = new SupportCategoryManagementService(catalog);

  await expect(service.save({ code: "KH-B", name: "B", email: " MINHNV@CTIN.VN ", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true }))
    .rejects.toThrow('Email "MINHNV@CTIN.VN" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.');
  expect(catalog.saveCategory).not.toHaveBeenCalled();
});

it("allows an existing customer to retain its own email", async () => {
  const catalog = mockCatalog([{ id: 1, code: "KH-A", name: "A", email: "minhnv@ctin.vn", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true }]);
  const service = new SupportCategoryManagementService(catalog);

  await expect(service.save({ code: "KH-A", name: "A", email: " MINHNV@CTIN.VN ", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true }, 1)).resolves.toMatchObject({ email: "MINHNV@CTIN.VN" });
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npm test -- --runInBand test/features/supportCatalog/services/SupportCategoryManagementService.test.ts`

Expected: FAIL because duplicate email is not validated.

- [ ] **Step 3: Implement the minimal validation**

```typescript
const email = draft.email ? draft.email.trim() : undefined;
const normalizedEmail = email?.toLowerCase();
if (normalizedEmail && categories.some((category) =>
  category.id !== id && category.email?.trim().toLowerCase() === normalizedEmail,
)) {
  throw new Error(`Email "${email}" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.`);
}
```

Pass `email` in the persisted draft instead of recomputing it.

- [ ] **Step 4: Run the focused service test to verify it passes**

Run: `npm test -- --runInBand test/features/supportCatalog/services/SupportCategoryManagementService.test.ts`

Expected: PASS.

### Task 2: Translate SharePoint's concurrent duplicate response

**Files:**
- Modify: `test/features/supportCatalog/repositories/SupportCategoryRepository.test.ts`
- Modify: `src/features/supportCatalog/repositories/SupportCategoryRepository.ts`

- [ ] **Step 1: Write failing repository tests**

```typescript
it("translates a SharePoint CustomerEmail duplicate response", async () => {
  jest.spyOn(repository, "addItem").mockRejectedValue(new Error("Mã lỗi 500. SPDuplicateValuesFoundException CustomerEmail"));

  await expect(repository.create({ code: "KH-B", name: "B", email: "minhnv@ctin.vn", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true }))
    .rejects.toThrow('Email "minhnv@ctin.vn" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.');
});

it("preserves an unrelated SharePoint write error", async () => {
  jest.spyOn(repository, "addItem").mockRejectedValue(new Error("Mã lỗi 403. Access denied"));

  await expect(repository.create({ code: "KH-B", name: "B", email: "new@ctin.vn", region: "Toàn quốc", serviceGroup: "Hỗ trợ", isActive: true }))
    .rejects.toThrow("Mã lỗi 403. Access denied");
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npm test -- --runInBand test/features/supportCatalog/repositories/SupportCategoryRepository.test.ts`

Expected: FAIL because raw SharePoint errors are passed through.

- [ ] **Step 3: Implement narrow error translation for create and update**

```typescript
private rethrowCustomerEmailDuplicate(error: unknown, email?: string): never {
  const message = error instanceof Error ? error.message : String(error);
  if (/SPDuplicateValuesFoundException/i.test(message) && /CustomerEmail/i.test(message)) {
    throw new Error(`Email "${email || "đã nhập"}" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.`);
  }
  throw error;
}
```

Wrap only `addItem` and `updateItem` in `try/catch`, call the helper from `catch`, and keep the payload unchanged.

- [ ] **Step 4: Run the focused repository test to verify it passes**

Run: `npm test -- --runInBand test/features/supportCatalog/repositories/SupportCategoryRepository.test.ts`

Expected: PASS.

### Task 3: Run regression verification

**Files:**
- Verify only; no additional source files.

- [ ] **Step 1: Run both focused suites**

Run: `npm test -- --runInBand test/features/supportCatalog/services/SupportCategoryManagementService.test.ts test/features/supportCatalog/repositories/SupportCategoryRepository.test.ts`

Expected: PASS with all tests green.

- [ ] **Step 2: Run TypeScript/build validation used by this repository**

Run: `npm run build`

Expected: PASS without TypeScript errors. If the build reports unrelated existing failures, record the exact command output and keep the customer-email tests as the primary verification.

- [ ] **Step 3: Review changed files and leave changes unstaged**

Run: `git diff -- src/features/supportCatalog/services/SupportCategoryManagementService.ts src/features/supportCatalog/repositories/SupportCategoryRepository.ts test/features/supportCatalog/services/SupportCategoryManagementService.test.ts test/features/supportCatalog/repositories/SupportCategoryRepository.test.ts`

Expected: Only customer-email validation and user-facing error translation changes.

## Plan self-review

The plan maps all design requirements to implementation: service-side duplicate blocking (Task 1), concurrent SharePoint duplicate translation (Task 2), and regression/build verification (Task 3). It contains no placeholders; signatures and error wording are consistent across tasks.
