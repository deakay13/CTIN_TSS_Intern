# Project Update Data Drift Diagnostics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Emit one structured browser-console JSON diagnostic for each updated support project so that a mismatch between edit-form values and table-row values identifies its exact field and stage.

**Architecture:** Keep the existing project write path intact. Add a private diagnostics helper beside `SupportProjectCommandRepository.update` that obtains the same full lookup projection as `SupportProjectRepository.getAll`, maps both post-save reads, normalizes values into JSON-safe snapshots, and reports field-level differences. The command repository continues to return its current mapped result; diagnostics failures are logged without masking a successful update.

**Tech Stack:** TypeScript 4.7, SPFx 1.20 SharePoint REST repository layer, Jest 29.

---

## File structure

- Modify: `src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts` — produce the update diagnostic without changing its write payload or returned project.
- Create: `test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts` — verify the emitted JSON has form, payload, raw readback, fully projected table row, and detected mismatches.

### Task 1: Capture the intended failing behavior

**Files:**

- Create: `test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts`

- [ ] **Step 1: Write the failing test for a lookup mismatch diagnostic**

```ts
it("logs the field-level update diagnostic using the full table projection", async () => {
  const consoleSpy = jest.spyOn(console, "info").mockImplementation();
  jest.spyOn(repository, "updateItem").mockResolvedValue({} as never);
  jest.spyOn(repository, "getItemById")
    .mockResolvedValueOnce({ Id: 42, ProjectCode: "PRJ-42", CustomerIdId: 9 } as never)
    .mockResolvedValueOnce({
      Id: 42,
      ProjectCode: "PRJ-42",
      ProjectName: "Dự án 42",
      CustomerId: { Id: 9, CustomerName: "Đạt INTERN", CustomerCode: "DAT" },
      SlaDefinitionId: { Id: 3, Title: "SLA-03" },
      SupportTeamId: { Id: 7, TeamName: "Network Support Nam (T003)" },
      Region: "Trung",
      ServiceStartDate: "2026-01-03T00:00:00.000Z",
      ServiceEndDate: "2027-05-27T00:00:00.000Z",
      Status: "Active",
    } as never);

  await commandRepository.update(42, draft);

  expect(consoleSpy).toHaveBeenCalledWith(
    "[SupportProjectUpdateDiagnostics]",
    expect.objectContaining({
      projectId: 42,
      formDraft: expect.objectContaining({ customerName: "9" }),
      sharePointPayload: expect.objectContaining({ CustomerIdId: 9 }),
      readBackRaw: expect.objectContaining({ CustomerIdId: 9 }),
      tableRow: expect.objectContaining({ customerName: "Đạt INTERN" }),
      mismatches: expect.arrayContaining([
        expect.objectContaining({ field: "customerName" }),
      ]),
    }),
  );
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx jest --config jest.config.js test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts --runInBand`

Expected: FAIL because the command repository does not emit `[SupportProjectUpdateDiagnostics]` or load the full projection.

### Task 2: Implement JSON-safe project update diagnostics

**Files:**

- Modify: `src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts:59-98`

- [ ] **Step 1: Add the complete table projection constants and helper methods**

Add the exact lookup projection used by the list repository, a JSON normalizer that converts `Date` to ISO text, and a comparison helper. The comparison set must be limited to `code`, `projectName`, `customerName`, `owningRegion`, `customerServiceStartAt`, `customerServiceEndAt`, `slaPolicy`, `supportTeam`, `status`, and `isActive`.

```ts
private readonly projectSelect = [
  "Id", "Title", "ProjectCode", "ProjectName", "Region", "ServiceStartDate", "ServiceEndDate",
  "CustomerId/Id", "CustomerId/CustomerName", "CustomerId/CustomerCode",
  "SlaDefinitionId/Id", "SlaDefinitionId/Title", "SlaDefinitionId/SlaCode",
  "SupportTeamId/Id", "SupportTeamId/TeamName", "SupportTeamId/TeamCode", "Status",
];

private toDiagnosticValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => this.toDiagnosticValue(item));
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>).reduce<Record<string, unknown>>(
      (result, key) => ({ ...result, [key]: this.toDiagnosticValue((value as Record<string, unknown>)[key]) }),
      {},
    );
  }
  return value;
}
```

- [ ] **Step 2: Call diagnostics after `updateItem` and before the existing return**

Load the existing raw readback as today. Independently load the same item with `select: this.projectSelect` and `expand: ["CustomerId", "SlaDefinitionId", "SupportTeamId"]`; map it with `SupportProjectMapper.mapProject`. Emit exactly one `console.info("[SupportProjectUpdateDiagnostics]", diagnostic)` when diagnostics completes. If only diagnostic loading fails, emit `console.warn("[SupportProjectUpdateDiagnostics] Failed to capture full projection", error)` and return the normal existing result.

```ts
const readBackRaw = await this.repo.getItemById(this.getConfiguredListTitle(), id);
void this.logUpdateDiagnostics(id, draft, payload, readBackRaw);
return readBackRaw ? SupportProjectMapper.mapProject(readBackRaw) : { id, ...draft };
```

The `logUpdateDiagnostics` method must await the fully projected `getItemById` and log a diagnostic object with `projectId`, `formDraft`, `sharePointPayload`, `readBackRaw`, `readBackMapped`, `fullProjectionRaw`, `tableRow`, and `mismatches`.

- [ ] **Step 3: Run the focused test to verify it passes**

Run: `npx jest --config jest.config.js test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts --runInBand`

Expected: PASS; the captured log contains all required layers and a `customerName` mismatch.

### Task 3: Regression verification

**Files:**

- Modify: `test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts`
- Test: `test/features/supportCatalog/repositories/SupportProjectRepository.test.ts`
- Test: `test/features/supportCatalog/helpers/SupportProjectMapper.test.ts`

- [ ] **Step 1: Add a no-mismatch regression test**

```ts
it("logs an empty mismatch list when the readback and table row match the saved draft", async () => {
  // Arrange the same lookup values in both getItemById responses.
  await commandRepository.update(42, draft);
  expect(consoleSpy).toHaveBeenCalledWith(
    "[SupportProjectUpdateDiagnostics]",
    expect.objectContaining({ mismatches: [] }),
  );
});
```

- [ ] **Step 2: Run all project mapper and repository tests**

Run: `npx jest --config jest.config.js test/features/supportCatalog/helpers/SupportProjectMapper.test.ts test/features/supportCatalog/repositories/SupportProjectRepository.test.ts test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts --runInBand`

Expected: PASS.

- [ ] **Step 3: Run the TypeScript/SPFx build check**

Run: `npx gulp bundle --ship`

Expected: exit code 0 with no TypeScript compilation errors in the touched files.

- [ ] **Step 4: Verify manually in the browser**

Update a project, open Developer Tools → Console, filter for `SupportProjectUpdateDiagnostics`, and inspect `mismatches`. If it is non-empty, copy that JSON to the task for the targeted data correction.

- [ ] **Step 5: Leave changes unstaged for user review**

Run: `git status --short -- src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts docs/superpowers/specs/2026-08-13-project-update-data-drift-diagnostics-design.md docs/superpowers/plans/2026-08-13-project-update-data-drift-diagnostics.md`

Expected: only the diagnostic implementation, focused tests, and its design/plan documents are listed; do not stage or commit them.
