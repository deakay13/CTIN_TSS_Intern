# Project Update Return Full Projection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Return the fully expanded updated project so the table immediately shows its saved customer, SLA, and support team names.

**Architecture:** Keep the SharePoint update payload unchanged. Reuse the full lookup projection already loaded for update diagnostics, pass it back from the diagnostic helper, and map it as the saved result. If that optional projection cannot be loaded, return the existing non-expanded readback so a successful update remains successful.

**Tech Stack:** TypeScript 4.7, SPFx 1.20, SharePoint REST, Jest 29.

---

## File structure

- Modify: `src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts` — return the fully expanded mapped project after update.
- Modify: `test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts` — prove lookup display values returned by `update` come from the full projection and the default-readback fallback persists.

### Task 1: Prove the current return value is incomplete

**Files:**

- Modify: `test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts`

- [ ] **Step 1: Write the failing return-value assertion**

Add this assertion to the existing test that supplies a default readback followed by an expanded projection:

```ts
const saved = await commandRepository.update(42, draft);

expect(saved).toEqual(expect.objectContaining({
  customerName: "Đạt INTERN",
  slaPolicy: "SLA-03",
  supportTeam: "Network Support Nam (T003)",
}));
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx jest --config jest.config.js test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts --runInBand`

Expected: FAIL because the current return value maps the first non-expanded readback to `Khách hàng #9`, `SLA 3`, and `Nhóm hỗ trợ #7`.

### Task 2: Return the expanded projection

**Files:**

- Modify: `src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts:67-170`

- [ ] **Step 1: Make the diagnostics loader return its full raw projection**

Change the helper contract to return `Promise<any | undefined>`. It must return `fullProjectionRaw` after logging, and return `undefined` only after logging the existing diagnostic warning.

```ts
private async logUpdateDiagnostics(
  id: number,
  draft: ISupportProjectDraft,
  payload: Record<string, any>,
  readBackRaw: any,
): Promise<any | undefined> {
  try {
    const fullProjectionRaw = await this.repo.getItemById<any>(
      this.getConfiguredListTitle(),
      id,
      { select: PROJECT_TABLE_SELECT, expand: ["CustomerId", "SlaDefinitionId", "SupportTeamId"] },
    );
    return fullProjectionRaw;
  } catch (error) {
    console.warn("[SupportProjectUpdateDiagnostics] Failed to capture full projection", error);
    return undefined;
  }
}
```

- [ ] **Step 2: Prefer the expanded result in `update`**

Replace the final return with:

```ts
const fullProjectionRaw = await this.logUpdateDiagnostics(id, draft, payload, readBackRaw);
const resultRaw = fullProjectionRaw || readBackRaw;
return resultRaw ? SupportProjectMapper.mapProject(resultRaw) : { id, ...draft };
```

- [ ] **Step 3: Run the focused test to verify it passes**

Run: `npx jest --config jest.config.js test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts --runInBand`

Expected: PASS; the return value contains the lookup display values from the expanded projection.

### Task 3: Verify fallback and regressions

**Files:**

- Modify: `test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts`
- Test: `test/features/supportCatalog/repositories/SupportProjectRepository.test.ts`
- Test: `test/features/supportCatalog/helpers/SupportProjectMapper.test.ts`

- [ ] **Step 1: Add the full-projection failure fallback test**

```ts
it("returns the default readback when the full projection cannot be loaded", async () => {
  repo.getItemById.mockReset()
    .mockResolvedValueOnce({ Id: 42, ProjectCode: "PRJ-42", CustomerIdId: 9 })
    .mockRejectedValueOnce(new Error("projection unavailable"));

  await expect(commandRepository.update(42, draft)).resolves.toEqual(
    expect.objectContaining({ customerName: "Khách hàng #9" }),
  );
});
```

- [ ] **Step 2: Run the focused regression suite**

Run: `npx jest --config jest.config.js test/features/supportCatalog/helpers/SupportProjectMapper.test.ts test/features/supportCatalog/repositories/SupportProjectRepository.test.ts test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts --runInBand`

Expected: PASS.

- [ ] **Step 3: Run the SPFx bundle check**

Run: `npx gulp bundle --ship`

Expected: exit code 0 and no TypeScript compilation errors.

- [ ] **Step 4: Verify the browser result and leave work unstaged**

Update project `DA-2026-002`; the table must immediately display `Lê Quang Huy`, `SLA-123`, and `Network Support Nam`. Then run:

```powershell
git status --short -- src/features/supportCatalog/repositories/SupportProjectCommandRepository.ts test/features/supportCatalog/repositories/SupportProjectCommandRepository.test.ts
```

Expected: the two diagnostic/fix files are modified or untracked and remain unstaged.
