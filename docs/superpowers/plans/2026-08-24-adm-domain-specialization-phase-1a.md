# ADM Domain/Specialization/Technology — Phase 1A Implementation Plan

> **For agentic workers:** Execute this plan task-by-task in the current worktree. Steps use checkbox (`- [ ]`) syntax for tracking. Do not commit unless the user gives a separate explicit Git instruction.

**Goal:** Provision and verify the three additive SharePoint taxonomy lists required by Phase 1A with migration ID `20260824-adm-domain-specialization-v1`.

**Architecture:** Add one dependency-free browser-console migration helper under the existing local SharePoint tooling area. The helper reads live list and field metadata, builds a deterministic dry-run plan, creates missing parent lists and fields before child lookups, rejects incompatible existing schema, then re-inspects the result. Pure planning and validation functions are exported for Jest.

**Tech Stack:** Plain JavaScript, SharePoint REST, Jest 29 with TypeScript tests.

**Spec:** `docs/superpowers/specs/2026-08-24-adm-domain-specialization-gate-0-design.md`

## Execution outcome (2026-08-25)

The plan's intended schema outcome was achieved: the three taxonomy lists were created on production and Phase 1B seed verification subsequently reported 265 matching records with no remaining creates or conflicts. The checkboxes below remain the original execution plan rather than a reconstructed task log. Ten required/index hardening warnings and a fresh full-schema export remain follow-up work; Ticket/routing scope remains unchanged.

## Global Constraints

- Scope is exactly `TSS_Domains`, `TSS_Specializations`, and `TSS_Technologies`.
- Do not seed business data or create `TSS_EmployeeCapabilities`.
- Do not change `TSS_TeamScopes`, `TSS_Tickets`, runtime code, dependencies, `.env`, or generated config.
- Migration ID is exactly `20260824-adm-domain-specialization-v1`.
- Dry-run is the default; apply requires the exact confirmation token.
- Existing compatible objects are reused; incompatible existing objects stop the migration with descriptive errors.
- Apply is additive only. It never deletes, renames, backfills, or weakens an existing field.
- Lookup targets are verified by list GUID, not inferred from display names.
- Unique code fields are both indexed and `EnforceUniqueValues=true`.
- Final inspection must verify type, requiredness, index, uniqueness, and lookup target.

---

### Task 1: Define the migration contract with failing tests

**Files:**
- Create: `test/docs/sharepoint/adm/AdmTaxonomySchemaMigration.test.ts`
- Create: `.docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-domain-specialization-schema.js`

**Interfaces:**
- Consumes: Gate 0 Data Contract for the three taxonomy lists.
- Produces: `SCHEMA_CONTRACT`, `buildMigrationPlan(currentSchema)`, `validateSchema(currentSchema)`, and `migrateAdmDomainSpecializationSchema(options)`.

- [ ] **Step 1: Write contract and planning tests**

  Assert the exact migration ID, list order, field definitions, unique/indexed code fields, and required lookup targets. Assert that an empty current state plans three lists and all custom fields without planning capability, Team Scope, or Ticket objects.

- [ ] **Step 2: Run the focused test and verify it fails**

  Run: `./node_modules/.bin/jest test/docs/sharepoint/adm/AdmTaxonomySchemaMigration.test.ts --runInBand`

  Expected: FAIL because the migration module does not exist yet.

- [ ] **Step 3: Add conflict and idempotency tests**

  Cover matching-schema no-op plus descriptive conflicts for wrong field type, requiredness, index, uniqueness, and lookup target.

- [ ] **Step 4: Add apply-order and dry-run safety tests**

  Assert dry-run issues only GET requests. Assert apply requires `APPLY_20260824_ADM_DOMAIN_SPECIALIZATION_V1`, creates list shells before scalar fields, creates `DomainId` and `SpecializationId` after their target lists exist, and performs final inspection.

### Task 2: Implement the additive browser-console migration

**Files:**
- Create: `.docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-domain-specialization-schema.js`

**Interfaces:**
- Consumes: injected `fetchImpl`, optional `origin`, `apply`, and `confirm` settings.
- Produces: a dry-run/apply report containing `migrationId`, planned operations, conflicts, and final verification.

- [ ] **Step 1: Implement normalized schema metadata and pure validation**

  Normalize lists by title and fields by internal name. Compare `BaseTemplate`, `TypeAsString`, `Required`, `Indexed`, `EnforceUniqueValues`, and lookup list GUID.

- [ ] **Step 2: Implement dry-run inspection and deterministic plan**

  Read list registry and fields only. Produce ordered `create-list`, `create-field`, and `update-field` operations without any item reads or writes.

- [ ] **Step 3: Implement additive apply**

  Request a form digest only after confirmation succeeds. Create generic list shells, create non-lookup fields, refresh list GUIDs, create lookup fields, then apply constraints to compatible fields where the contract permits an additive update.

- [ ] **Step 4: Implement final verification and no-op rerun**

  Re-read the schema and throw `ADM_TAXONOMY_SCHEMA_VERIFICATION_FAILED` if any operation or conflict remains. A second run over matching schema must return `alreadyCompliant: true`.

- [ ] **Step 5: Run the focused test**

  Run: `./node_modules/.bin/jest test/docs/sharepoint/adm/AdmTaxonomySchemaMigration.test.ts --runInBand`

  Expected: PASS.

### Task 3: Document operator usage and Phase 1A boundaries

**Files:**
- Create: `.docs/knowledge/sharepoint/ADM/taxonomy/README.md`
- Modify: `.docs/knowledge/sharepoint/README.md`
- Modify: `.docs/knowledge/chat/adm-domain-specialization/summary.md`

**Interfaces:**
- Consumes: exported browser function `migrateAdmDomainSpecializationSchema`.
- Produces: dry-run/apply instructions and checkpoint evidence location.

- [ ] **Step 1: Document dry-run and apply commands**

  ```js
  await migrateAdmDomainSpecializationSchema();
  await migrateAdmDomainSpecializationSchema({
    apply: true,
    confirm: "APPLY_20260824_ADM_DOMAIN_SPECIALIZATION_V1"
  });
  ```

- [ ] **Step 2: Document safety and out-of-scope boundaries**

  State that the helper creates no items, no capability list, no Team Scope changes, and no Ticket fields. Explain that incompatible schema is a stop condition.

- [ ] **Step 3: Update the task summary**

  Record implementation/test status separately from live SharePoint apply status; do not claim schema is provisioned until a successful live read-back exists.

### Task 4: Verify and capture evidence

**Files:**
- Test: `test/docs/sharepoint/adm/AdmTaxonomySchemaMigration.test.ts`
- Verify: `.docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-domain-specialization-schema.js`

- [ ] **Step 1: Run focused Jest tests**

  Run: `./node_modules/.bin/jest test/docs/sharepoint/adm/AdmTaxonomySchemaMigration.test.ts --runInBand`

- [ ] **Step 2: Run TypeScript validation**

  Run: `./node_modules/.bin/tsc -p test/tsconfig.json --noEmit`

- [ ] **Step 3: Perform live dry-run and apply when the authenticated SharePoint session permits**

  Save the returned report. Apply only with the exact confirmation token and re-run dry-run afterward to prove no remaining operations.

- [ ] **Step 4: Review repository impact**

  Run `git diff --check`, inspect relevant `git status --short`, and call GitNexus `detect_changes` with scope `all`. Keep unrelated worktree changes untouched.
