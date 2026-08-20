# TestSite Erp-Staging Clone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cung cấp browser-console JavaScript helper provision các generic list `TSS_*` và đồng bộ tăng dần schema, list item, lookup/person relation, attachment từ Erp-Staging sang TestSite.

**Architecture:** Một IIFE JavaScript tự chứa expose `cloneErpStagingToTestSite()` trong browser và CommonJS exports cho Jest. Helper đọc live schema source, tạo toàn bộ target list shell trước field, dùng ledger để map source-target item ID, sau đó chạy các phase scalar item, relation và attachment có thể resume.

**Tech Stack:** ES2017 browser JavaScript, SharePoint Online REST API, Chrome DevTools Console, Jest/ts-jest; không thêm dependency.

**Spec:** `docs/superpowers/specs/2026-08-19-testsite-erp-staging-clone-design.md`

## Global Constraints

- Source là `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`; target là `https://ctinhn.sharepoint.com/sites/TestSite`.
- Chỉ chọn visible generic list có `BaseTemplate === 100` và title `TSS_*`; không copy document library, `LST_Employees`, `LST_Departments`.
- `apply` mặc định `false`; chỉ `apply: true` được gửi mutation request.
- Không xóa, overwrite, reset, prune hay update target business item hiện có.
- Dùng `TSS_ErpStagingMigrationMap` làm ledger duy nhất.
- Person/User luôn resolve source email qua target `ensureUser`; không copy source numeric Site User ID.
- Pagination dùng `@odata.nextLink`, page size `1000`; test dùng `./node_modules/.bin/jest <path> --runInBand`.
- Không thêm package/lockfile; không stage, commit, push hoặc chạy apply thực tế trên SharePoint.

---

## File Structure

- Create `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js` — IIFE runtime, REST client, provisioning, ledger, data/attachment copy, report.
- Create `test/docs/sharepoint/TestSiteErpStagingClone.test.ts` — Jest tests dùng injected fetch.
- Modify `.docs/knowledge/sharepoint/README.md` — prerequisites, dry-run/apply và recovery guide.

Tất cả logic nằm trong một file browser-safe để người dùng paste vào DevTools; test gọi pure helpers qua `module.exports`.

### Task 1: Scaffold helper, options, and CommonJS test boundary

**Files:**
- Create: `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js`
- Create: `test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

**Interfaces:**
- Produces `SOURCE_SITE_URL`, `TARGET_SITE_URL`, `LEDGER_LIST_TITLE`, `sourceKey`, `normalizeOptions`, `cloneErpStagingToTestSite`.

- [ ] **Step 1: Write the failing contract test**

```ts
const helper = require("../../../.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js");

test("pins sites, ledger, and dry-run defaults", () => {
  expect(helper.SOURCE_SITE_URL).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
  expect(helper.TARGET_SITE_URL).toBe("https://ctinhn.sharepoint.com/sites/TestSite");
  expect(helper.LEDGER_LIST_TITLE).toBe("TSS_ErpStagingMigrationMap");
  expect(helper.normalizeOptions({})).toMatchObject({ apply: false, pageSize: 1000, concurrency: 3 });
  expect(helper.sourceKey("customers", 7)).toBe("customers:7");
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand`

Expected: FAIL because the helper does not exist.

- [ ] **Step 3: Implement the browser IIFE and exports**

```js
(function initErpStagingClone(globalObject) {
  "use strict";
  const SOURCE_SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  const TARGET_SITE_URL = "https://ctinhn.sharepoint.com/sites/TestSite";
  const LEDGER_LIST_TITLE = "TSS_ErpStagingMigrationMap";
  const sourceKey = (listId, itemId) => `${String(listId)}:${Number(itemId)}`;
  const normalizeOptions = (options) => Object.assign({ apply: false, pageSize: 1000, concurrency: 3 }, options || {});
  async function cloneErpStagingToTestSite(options) { return { applied: normalizeOptions(options).apply, phase: "not-started" }; }
  globalObject.cloneErpStagingToTestSite = cloneErpStagingToTestSite;
  if (typeof module !== "undefined" && module.exports) module.exports = { SOURCE_SITE_URL, TARGET_SITE_URL, LEDGER_LIST_TITLE, sourceKey, normalizeOptions, cloneErpStagingToTestSite };
})(typeof globalThis !== "undefined" ? globalThis : window);
```

- [ ] **Step 4: Re-run the test and confirm it passes**

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand`

Expected: PASS.

- [ ] **Step 5: Review without commit**

Run: `git diff --check -- .docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

Expected: no output; do not run `git add` or `git commit`.

### Task 2: Implement REST transport, pagination, and live source schema reader

**Files:**
- Modify: `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js`
- Modify: `test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

**Interfaces:**
- Produces `createSharePointClient`, `readPaged`, `assertRuntimeOrigin`, `readSourceRegistry`, `readSourceSchema`.
- `createSharePointClient(options)` returns `{ sourceGet, targetGet, targetPost, ensureUser, getDigest }`.

- [ ] **Step 1: Write failing pagination/preflight tests**

```ts
test("follows nextLink and filters only visible TSS generic lists", async () => {
  const client = helper.createSharePointClient({ fetchImpl: fetchWithTwoRegistryPages });
  await expect(helper.readSourceRegistry(client)).resolves.toEqual([
    expect.objectContaining({ id: "customers", title: "TSS_Customers", baseTemplate: 100 }),
  ]);
  expect(fetchWithTwoRegistryPages).toHaveBeenCalledTimes(2);
});

test("wrong tenant stops before SharePoint requests", async () => {
  await expect(helper.cloneErpStagingToTestSite({ origin: "https://example.com" })).resolves.toMatchObject({ stopped: true, reason: "wrong-origin" });
});
```

- [ ] **Step 2: Run the focused tests and confirm failure**

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="nextLink|wrong tenant"`

Expected: FAIL because the transport functions are absent.

- [ ] **Step 3: Implement client and metadata reads**

```js
async function readPaged(request, firstUrl) {
  const rows = [];
  let url = firstUrl;
  while (url) {
    const payload = await request(url);
    rows.push.apply(rows, payload.value || payload.d?.results || []);
    url = payload["@odata.nextLink"] || payload.d?.__next || null;
  }
  return rows;
}

function isCloneableList(list) {
  return list.BaseTemplate === 100 && list.Hidden !== true && /^TSS_/.test(list.Title);
}
```

`sourceGet` is GET-only and never sends a digest. `targetPost` retrieves/caches `{target}/_api/contextinfo`, sends `X-RequestDigest`, and reports method/URL/status/body excerpt when unsuccessful. `readSourceSchema` reads `SchemaXml`, `LookupList`, `LookupField`, `TypeAsString`, `InternalName`, `Required`, `Indexed`, `EnforceUniqueValues`, `Hidden`, `ReadOnlyField`, `FromBaseType` for every selected source list.

- [ ] **Step 4: Add page-two field fixture and verify pass**

Assert `readSourceSchema` preserves a field's SchemaXml and source lookup list ID across a field `@odata.nextLink`.

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="nextLink|wrong tenant"`

Expected: PASS and no mutation method appears in mock calls.

- [ ] **Step 5: Review without commit**

Run: `git diff --check -- .docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

Expected: no output.

### Task 3: Plan and apply target schema plus migration ledger

**Files:**
- Modify: `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js`
- Modify: `test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

**Interfaces:**
- Produces `buildProvisionPlan`, `transformLookupSchemaXml`, `applyProvisionPlan`, `ensureLedgerSchema`.
- `buildProvisionPlan(sourceSchema, targetSchema)` returns `{ listsToCreate, fieldsToCreate, conflicts, ledgerToCreate }`.

- [ ] **Step 1: Write failing schema plan tests**

```ts
test("rewrites source lookup GUID to target GUID", () => {
  const xml = '<Field Type="Lookup" Name="CustomerId" List="{source-customers}" />';
  expect(helper.transformLookupSchemaXml(xml, new Map([["source-customers", "target-customers"]]))).toContain('List="{target-customers}"');
});

test("plans missing list/field but ignores system field", () => {
  const plan = helper.buildProvisionPlan(sourceSchemaWithCustomers, { lists: [] });
  expect(plan.listsToCreate).toContainEqual(expect.objectContaining({ title: "TSS_Customers" }));
  expect(plan.fieldsToCreate).toContainEqual(expect.objectContaining({ internalName: "CustomerCode", required: true }));
  expect(plan.fieldsToCreate.some((field: any) => field.internalName === "Modified")).toBe(false);
});

test("reports incompatible target type rather than changing it", () => {
  expect(helper.buildProvisionPlan(sourceSchemaWithCustomers, targetWithNumberCustomerCode).conflicts)
    .toContainEqual(expect.objectContaining({ listTitle: "TSS_Customers", internalName: "CustomerCode" }));
});
```

- [ ] **Step 2: Run the focused tests and confirm failure**

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="lookup GUID|missing list|incompatible target"`

Expected: FAIL because planner functions are absent.

- [ ] **Step 3: Implement list/field/ledger provisioning**

```js
function isWritableBusinessField(field) {
  return field.fromBaseType !== true && field.hidden !== true && field.readOnly !== true &&
    !["Computed", "Attachments", "ContentType", "Counter"].includes(field.typeAsString);
}

function transformLookupSchemaXml(schemaXml, targetListIds) {
  return String(schemaXml).replace(/List="\{?([^}"']+)\}?"/i, (match, sourceId) => {
    const targetId = targetListIds.get(String(sourceId).replace(/[{}]/g, ""));
    if (!targetId) throw new Error(`UNRESOLVED_LOOKUP_LIST:${sourceId}`);
    return `List="{${targetId}}"`;
  });
}
```

Apply order: POST every missing `BaseTemplate: 100` list shell; reread target IDs; POST each missing field through `fields/createFieldAsXml`; then set required/index/unique constraints. Ledger fields are `SourceKey` unique/indexed, `SourceListId`, `SourceItemId`, `TargetListId`, `TargetItemId`, `Status`, `AttachmentFingerprint`, and `LastError`. Existing mismatch is a conflict, never a MERGE/delete/rename.

- [ ] **Step 4: Add apply assertions and verify pass**

Mock an empty target and assert list shell mutations happen before `createFieldAsXml`, ledger is created once, and an incompatible field produces no destructive request.

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="lookup GUID|missing list|incompatible target"`

Expected: PASS.

- [ ] **Step 5: Review without commit**

Run: `git diff --check -- .docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

Expected: no output.

### Task 4: Create ledger-aware scalar item migration

**Files:**
- Modify: `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js`
- Modify: `test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

**Interfaces:**
- Produces `readLedger`, `buildScalarItemPayload`, `buildDataPlan`, `recordLedgerEntry`, `updateLedgerStatus`.

- [ ] **Step 1: Write failing ledger/payload tests**

```ts
test("skips a source item already mapped in the ledger", () => {
  const plan = helper.buildDataPlan(sourceTicketRows, new Map([["tickets:7", { targetItemId: 71, status: "AttachmentsComplete" }]]), fieldMap);
  expect(plan.itemsToCreate).toHaveLength(0);
  expect(plan.itemsToSkip).toContainEqual(expect.objectContaining({ sourceKey: "tickets:7" }));
});

test("keeps scalar fields and defers lookup fields", () => {
  expect(helper.buildScalarItemPayload({ Title: "T-1", CustomerId: 2, Active: true }, [
    { internalName: "Title", typeAsString: "Text" }, { internalName: "CustomerId", typeAsString: "Lookup" }, { internalName: "Active", typeAsString: "Boolean" },
  ])).toEqual({ Title: "T-1", Active: true });
});
```

- [ ] **Step 2: Run the focused tests and confirm failure**

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="mapped in the ledger|scalar fields"`

Expected: FAIL because ledger/data planner functions are absent.

- [ ] **Step 3: Implement scalar migration**

`readLedger` paginates the ledger into `Map<SourceKey, LedgerRow>`. `buildScalarItemPayload` accepts Text, Note, Choice, MultiChoice, DateTime, Number, Integer, Boolean, URL, and Guid; excludes lookup/user/base/hidden/read-only/computed fields and null optional values. `recordLedgerEntry` runs immediately after create with `Status: "Created"`; `updateLedgerStatus` only transitions `Created → Linked → AttachmentsComplete`, or writes `Failed` with an error excerpt.

- [ ] **Step 4: Add dry-run and partial resume tests, then verify pass**

Assert that a `Created` row yields relation/attachment resume work but dry-run makes no POST. Assert optional null is not serialized.

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="mapped in the ledger|scalar fields"`

Expected: PASS.

- [ ] **Step 5: Review without commit**

Run: `git diff --check -- .docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

Expected: no output.

### Task 5: Remap User/Lookup relations in safe dependency order

**Files:**
- Modify: `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js`
- Modify: `test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

**Interfaces:**
- Produces `orderListsByRequiredLookup`, `readSourceItems`, `resolveTargetUserId`, `buildRelationPayload`, `copyNewItems`, `hydrateDeferredRelations`.

- [ ] **Step 1: Write failing dependency/relation tests**

```ts
test("creates customer records before tickets requiring CustomerId", () => {
  expect(helper.orderListsByRequiredLookup([
    { title: "TSS_Tickets", requiredLookupListIds: ["customers"] }, { title: "TSS_Customers", requiredLookupListIds: [] },
  ]).map((list: any) => list.title)).toEqual(["TSS_Customers", "TSS_Tickets"]);
});

test("uses target ensureUser and target ledger IDs", async () => {
  const client = { ensureUser: jest.fn(async () => 91) };
  await expect(helper.buildRelationPayload(sourceItemWithOwnerAndCustomer, relationFields, { client, targetIds: new Map([["customers:4", 44]]) }))
    .resolves.toEqual({ OwnerId: 91, CustomerIdId: 44 });
  expect(client.ensureUser).toHaveBeenCalledWith("engineer@ctin.vn");
});

test("rejects a required lookup cycle before business item creation", () => {
  expect(() => helper.orderListsByRequiredLookup(requiredCycle)).toThrow("REQUIRED_LOOKUP_CYCLE");
});
```

- [ ] **Step 2: Run the focused tests and confirm failure**

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="customer records|ensureUser|required lookup cycle"`

Expected: FAIL because dependency/relation helpers are absent.

- [ ] **Step 3: Implement relations**

Generate source `$select`/`$expand` from live field metadata: User fields use `Field/EMail` and `$expand=Field`; Lookup fields use `Field/Id` and `$expand=Field`. Process required lookup graph topologically. Required missing reference or required cycle becomes a classified error and creates no item. Optional lookup fields are deferred until IDs appear in ledger. Resolve each Person email through target `/_api/web/ensureuser`, cache email-to-target-ID, then write `FieldNameId` or `{ results: [ids] }`. MERGE only target items referenced by an owned ledger row and only for deferred relation fields.

- [ ] **Step 4: Add multi-lookup and non-overwrite tests, then verify pass**

Assert multi-lookup becomes `{ DeviceIdId: { results: [501, 502] } }`. Assert a target item without ledger mapping is never included in a MERGE plan.

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="customer records|ensureUser|required lookup cycle"`

Expected: PASS.

- [ ] **Step 5: Review without commit**

Run: `git diff --check -- .docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

Expected: no output.

### Task 6: Copy attachments, retry throttling, and report resumable failures

**Files:**
- Modify: `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js`
- Modify: `test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

**Interfaces:**
- Produces `requestWithRetry`, `buildAttachmentFingerprint`, `copyAttachments`, `createReport`, `downloadReport`.

- [ ] **Step 1: Write failing retry/attachment tests**

```ts
test("retries 429 using Retry-After then succeeds", async () => {
  const fetchImpl = jest.fn().mockResolvedValueOnce(errorResponse(429, "slow", { "Retry-After": "0" })).mockResolvedValueOnce(okResponse({ value: [] }));
  await expect(helper.requestWithRetry(fetchImpl, "https://target/_api/web/lists", {}, { sleepImpl: async () => undefined })).resolves.toEqual({ value: [] });
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

test("marks attachments complete only after every upload", async () => {
  const result = await helper.copyAttachments(twoAttachmentFixture, attachmentClient, createdLedgerRow);
  expect(result.status).toBe("AttachmentsComplete");
  expect(attachmentClient.uploadAttachment).toHaveBeenCalledTimes(2);
});
```

- [ ] **Step 2: Run the focused tests and confirm failure**

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="retries 429|every upload"`

Expected: FAIL because retry/attachment helpers are absent.

- [ ] **Step 3: Implement attachment transfer and reports**

Retry only `429`/`503`, at most three attempts, honoring numeric `Retry-After` else waiting 250/500/1000 ms. List source attachment metadata, download binary, list target attachment names, skip existing names, upload missing binary through `AttachmentFiles/add(FileName='...')` with target digest and `application/octet-stream`. Store sorted file-name fingerprint; only then mark `AttachmentsComplete`. Error changes owned row to `Failed`, retains successful upload, and returns a report entry. `downloadReport` uses Blob/object URL only when DOM exists.

- [ ] **Step 4: Add failure-resume test and verify pass**

Simulate first attachment success and second upload HTTP 500. Assert ledger is `Failed`, report has source key/attachments phase, and rerun plans only the second file.

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="retries 429|every upload"`

Expected: PASS.

- [ ] **Step 5: Review without commit**

Run: `git diff --check -- .docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js test/docs/sharepoint/TestSiteErpStagingClone.test.ts`

Expected: no output.

### Task 7: Orchestrate all phases, verify target, and document use

**Files:**
- Modify: `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js`
- Modify: `test/docs/sharepoint/TestSiteErpStagingClone.test.ts`
- Modify: `.docs/knowledge/sharepoint/README.md`

**Interfaces:**
- Finalizes `cloneErpStagingToTestSite(options)` with `{ applied, stopped, plan, report }`.

- [ ] **Step 1: Write failing orchestration tests**

```ts
test("dry-run returns a full plan without mutation", async () => {
  const fetchImpl = makeEmptyTargetAndOneSourceItemFetch();
  const result = await helper.cloneErpStagingToTestSite({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });
  expect(result.applied).toBe(false);
  expect(result.plan.listsToCreate).toContainEqual(expect.objectContaining({ title: "TSS_Customers" }));
  expect(fetchImpl.mock.calls.some(([, init]: any) => ["POST", "MERGE", "DELETE"].includes((init?.method || "GET").toUpperCase()))).toBe(false);
});
```

- [ ] **Step 2: Run the orchestration test and confirm failure**

Run: `.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand --testNamePattern="dry-run returns"`

Expected: FAIL because the initial runtime function does not compose the phases.

- [ ] **Step 3: Implement orchestration and README**

Implement exact phase order:

```text
origin/permission preflight
→ source registry/schema
→ target schema/ledger
→ provision plan
→ dry-run return
→ provision/reinspect target schema
→ scalar item copy + Created ledger
→ relation hydration + Linked ledger
→ attachment copy + AttachmentsComplete ledger
→ reinspect target and return/download report
```

Provisioning conflict blocks data work. Partial list/attachment failures return `applied: true` with report failures, never a false success. README must link the helper and show only:

```js
await cloneErpStagingToTestSite();
await cloneErpStagingToTestSite({ apply: true });
```

It must state permissions, no-delete behavior, attachment copy, ledger purpose, and rerun recovery.

- [ ] **Step 4: Run complete verification**

Run:

```powershell
.\node_modules\.bin\jest test/docs/sharepoint/TestSiteErpStagingClone.test.ts --runInBand
node --check .docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js
git diff --check -- .docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js test/docs/sharepoint/TestSiteErpStagingClone.test.ts .docs/knowledge/sharepoint/README.md
git status --short
```

Expected: all helper tests PASS, syntax check exits 0, no whitespace errors. Report only task changes plus pre-existing worktree changes; do not stage, commit, push, or call `{ apply: true }`.

## Plan Self-Review

### Spec coverage

- Live source schema, target list/field creation and lookup XML rewriting: Tasks 2–3.
- Ledger-based add-only idempotency: Task 4.
- Lookup/person remapping, attachment copy and partial-failure resume: Tasks 5–6.
- Dry-run/apply gate, target reinspection, report and operator documentation: Task 7.
- No deletion, no HRM-list change, no environment/dependency/Git mutation: Global Constraints and every task.

### Placeholder scan

Every task has exact files, interface names, concrete test cases, commands, expected outcomes and implementation rules.

### Interface consistency

The implementation uses a single, stable helper contract: `createSharePointClient`, `readSourceRegistry`, `buildProvisionPlan`, `readLedger`, `buildDataPlan`, `buildRelationPayload`, `copyAttachments`, and `cloneErpStagingToTestSite`.
