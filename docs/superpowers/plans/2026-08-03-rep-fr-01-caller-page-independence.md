# REP-FR-01 Caller-Page Independence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow the REP-FR-01 DevTools helper to be pasted from any page in the `ctinhn.sharepoint.com` tenant while every SharePoint REST request remains hard-coded to `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`.

**Architecture:** Remove only the caller-page `location` guard from `runSeed` and `runCleanup`. `createSharePointClient` continues receiving the immutable `SITE_URL`; no caller URL is used to derive a REST endpoint. A regression test injects an unrelated same-tenant location and verifies dry-run still uses the fixed target URL and performs no writes.

**Tech Stack:** ES2021 JavaScript, browser `fetch`, SharePoint REST, Jest 29/ts-jest.

## Global Constraints

- Modify only the REP-FR-01 helper, its targeted Jest test and its operator README.
- Retain the hard-coded `SITE_URL` and never derive a site URL from `location`, `window` or document URL.
- Support pages on `ctinhn.sharepoint.com` only; cross-domain execution remains unsupported by browser CORS/session constraints.
- Preserve dry-run defaults: no digest, `ensureUser`, POST, MERGE, DELETE or recycle request.
- Do not alter fixture data, KPI semantics, SharePoint schema checks, manifest/cleanup rules or `TSS_ReportSummary` exclusion.
- Do not stage, commit, push or change the existing worktree changes.

---

### Task 1: Remove caller-page gate and prove fixed-target behavior

**Files:**

- Modify: `.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js`
- Modify: `test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts`
- Modify: `.docs/knowledge/sharepoint/REP/README.md`

**Consumes:** Existing exported `seedRepFr01AcceptanceData(options)` and immutable `SITE_URL`.

**Produces:** Caller-page-independent dry-run/apply/cleanup flows that continue to use only `SITE_URL`.

- [ ] **Step 1: Write the failing caller-page regression test.**

  Add this test in the SharePoint-client/guard test section:

  ```ts
  it("uses the hard-coded target from another tenant page", async () => {
    const fetchImpl = jest.fn(async (_url: string, _init?: RequestInit) => jsonResponse({ value: [] }));

    await expect(seeder.seedRepFr01AcceptanceData({
      fetchImpl,
      now: new Date("2026-08-03T08:00:00.000Z"),
      locationImpl: {
        origin: "https://ctinhn.sharepoint.com",
        pathname: "/sites/another-site/SitePages/home.aspx",
      },
    })).resolves.toMatchObject({ applied: false });

    expect(fetchImpl.mock.calls.every(([url]) => String(url).startsWith(seeder.SITE_URL))).toBe(true);
  });
  ```

- [ ] **Step 2: Run the targeted test to establish the existing guard failure.**

  Run:

  ```powershell
  npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand
  ```

  Expected: FAIL with `WRONG_SITE` because the current helper checks `location.pathname`.

- [ ] **Step 3: Remove the caller-page location guard without changing the target client.**

  Delete `assertTargetOrigin(options.locationImpl)` from both `runSeed(options)` and `runCleanup(options)`. Remove the now-unused `SITE_ORIGIN`, `locationImpl` option and `assertTargetOrigin` helper. Do not change either of these client constructions:

  ```js
  createSharePointClient({ fetchImpl: options.fetchImpl, siteUrl: SITE_URL });
  ```

  This makes the fixed site target independent of the page that supplied the DevTools Console, while preserving all SharePoint operation safety checks.

- [ ] **Step 4: Update operator guidance.**

  Change the first running instruction in `REP/README.md` to state that the helper may be pasted from any page in the `ctinhn.sharepoint.com` tenant and always targets the hard-coded `ho-tro-ky-thuat` site. Keep the existing warning that other domains are unsupported.

- [ ] **Step 5: Verify the focused change.**

  Run:

  ```powershell
  node --check .docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js
  npx jest test/docs/sharepoint/rep/SeedRepFr01AcceptanceData.test.ts --runInBand
  git diff --check
  ```

  Expected: syntax check succeeds and all targeted tests pass. No dry-run, apply or cleanup request is sent to a live SharePoint tenant during local verification.

## Plan Self-Review

- Spec coverage: task removes only caller-page gating while preserving the immutable target URL and current write safeguards.
- Placeholder scan: no deferred implementation markers or unspecified tests remain.
- Type consistency: the test uses the existing `locationImpl` injection only before its planned removal; the implementation removes that unused option together with the guard.
