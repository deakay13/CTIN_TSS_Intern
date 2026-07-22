# CTIN-TSS Full Rename Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform CTIN-SRM into an independently deployable CTIN-TSS SPFx project while preserving inherited business logic.

**Architecture:** Rename the SPFx application identity first, then relocate and rename the web part source module so TypeScript imports and generated artifact paths align. Move project-specific configuration and browser-storage namespaces to TSS, leaving concrete target-site and list values environment-supplied. Finally, rename branding and documentation references without altering the SharePoint data schema.

**Tech Stack:** SPFx 1.20, TypeScript 4.7, React 17, Jest, Gulp.

## Global Constraints

- Create new GUIDs for the solution, feature, and web part; retain no CTIN-SRM deployment identity.
- Do not change business logic, list field DTOs, or concrete environment values.
- Rename all live `srm`/`SRM` application identifiers to `tss`/`TSS`.
- Keep CTIN-TSS configuration values environment-driven until the user supplies its SharePoint infrastructure.

---

### Task 1: Rename package and SPFx deployment identity

**Files:**
- Modify: `package.json`
- Modify: `.env`
- Modify: `.env.staging`
- Modify: `config/package-solution.json`
- Modify: `config/config.json`
- Modify: `gulpfile.js`

- [ ] Set `package.json.name` to `ctin-tss`.
- [ ] Rename solution/package/environment values from `srm` to `tss` without changing supplied URLs, list names, or secrets.
- [ ] Generate unique UUID v4 values for the solution, feature, and web part manifest identities.
- [ ] Rename SPFx component and localized resource keys from Srm to Tss and update build-manifest paths.
- [ ] Verify configuration references `tss` package artifacts and no longer names the old source entrypoint.

### Task 2: Rename the web part source module and symbols

**Files:**
- Move: `src/webparts/srm/` to `src/webparts/tss/`
- Rename: `Srm.tsx`, `SrmWebPart.ts`, `SrmWebPart.manifest.json`, `Srm.module.scss`, `Srm.module.scss.ts`
- Modify: all TypeScript/TSX imports that reference `@webparts/srm` or renamed local modules

- [ ] Rename source files, directory, exported components, prop interfaces, CSS class names, and manifest aliases from Srm/SRM to Tss/TSS.
- [ ] Update all direct and aliased imports to the new `@webparts/tss` path.
- [ ] Update the generated SCSS type declaration to match the renamed CSS module source.
- [ ] Verify `rg` finds no active source/import/path reference to `webparts/srm` or `SrmWebPart`.

### Task 3: Move runtime namespaces and visible branding to TSS

**Files:**
- Modify: `src/core/services/ActivityLogger.ts`
- Modify: `src/core/repositories/DepartmentRepository.ts`
- Modify: `src/core/repositories/FeedbackRepository.ts`
- Modify: `src/core/ui/FeedbackButton/FeedbackButton.tsx`
- Modify: `src/features/layout/header/Header.tsx`
- Modify: `src/features/layout/sidebar/Sidebar.tsx`
- Modify: `src/features/projects/pages/listPage/ListPage.tsx`
- Modify: `src/features/projects/services/ProjectExportService.ts`
- Modify: `src/features/systemSync/services/ExcelExportBackupService.ts`
- Modify: affected tests and documentation

- [ ] Rename browser-storage and table-preference prefixes from `srm.*` to `tss.*`.
- [ ] Rename DOM IDs, app-name payloads, log prefixes, page labels, import-hub labels, and spreadsheet creator/title branding to TSS.
- [ ] Update all project documentation and test fixtures from CTIN-SRM/SRM to CTIN-TSS/TSS, including renamed document filenames.
- [ ] Preserve list names and non-branding business terminology where renaming would alter data access.

### Task 4: Verify the independent project identity

**Files:**
- Test: `test/`
- Test: `src/webparts/tss/TssWebPart.manifest.json`

- [ ] Run a case-insensitive repository scan for old live project identifiers; allow only deliberate migration-history references if any remain.
- [ ] Run `npm test`.
- [ ] Run the SPFx production build.
- [ ] Inspect generated manifest/package configuration and `git diff --check`.
- [ ] Commit the completed rename with a `refactor: rename ctin-srm to ctin-tss` message.
