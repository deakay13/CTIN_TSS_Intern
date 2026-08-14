# Asset Vendor Dropdown Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ensure the device creation form always renders usable manufacturer options and does not get stuck with only the placeholder.

**Architecture:** Keep loading in `AssetCatalogManager`, formalize the optional catalog method on `ISupportCatalogManagement`, and normalize vendor options at the UI boundary. Preserve SharePoint mapping and save payload behavior; use a small fallback only when no valid dynamic options exist.

**Tech Stack:** React 17, TypeScript 4.7, Fluent UI v8, Jest/ts-jest.

---

### Task 1: Formalize the optional vendor lookup contract

**Files:**
- Modify: `src/features/supportCatalog/models/ISupportCatalogManagement.ts`

- [ ] Add this optional member beside the other lookup methods:

```ts
getVendorOptions?(): Promise<{ value: string; label: string; id?: number; vendorName?: string; vendorCode?: string }[]>;
```

Keep it optional so `MockSupportCatalog` remains valid. Verify with:

```powershell
.\node_modules\.bin\tsc --noEmit
```

### Task 2: Normalize vendor options before rendering the form

**Files:**
- Modify: `src/features/supportCatalog/components/AssetCatalogManager.tsx`
- Test: `test/features/supportCatalog/components/AssetCatalogManager.test.tsx`

- [ ] Add a pure `normalizeVendorOptions` helper that trims values/labels, ignores blank entries, removes case-insensitive duplicates, and appends fallback names only when needed.
- [ ] Build options as one placeholder plus `normalizeVendorOptions(dynamicVendorOptions, [...uniqueVendors, "Cisco", "Juniper"])`; do not duplicate the placeholder.
- [ ] Replace the vendor lookup `as any` branch with the typed optional `catalog.getVendorOptions` guard.
- [ ] Add regression tests for an empty/blank API response and duplicate/blank options. Expected normalized values are `Cisco` and `Juniper` for the empty case, and one `Cisco` plus one `Juniper` for the duplicate case.
- [ ] Run:

```powershell
.\node_modules\.bin\jest test/features/supportCatalog/components/AssetCatalogManager.test.tsx --runInBand --passWithNoTests
```

Expected: PASS.

### Task 3: Verify the complete support-catalog change

**Files:**
- No additional files.

- [ ] Run:

```powershell
.\node_modules\.bin\jest test/features/supportCatalog --runInBand --passWithNoTests
```

Expected: PASS; report unrelated pre-existing failures.
- [ ] Inspect the focused diff and `git status --short`; preserve existing user changes.
- [ ] Leave all changes unstaged. Do not run add/commit/push/reset.
