# Report Dashboard Auto Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically calculate the default report when the Dashboard opens while retaining cached KPI data during the calculation.

**Architecture:** Keep orchestration in `useReportDashboardVM`. A new retryable initialization command loads the default cache, verifies that its generation and query are still current, and then delegates to the existing rebuild use case once. The page only changes presentation: cached KPI remain visible during a rebuild, and its retry action invokes the same initialization command.

**Tech Stack:** TypeScript 4.7, React 17 hooks, Fluent UI v8, Jest 29, SPFx 1.20.

---

## File structure

- `src/features/reporting/viewmodels/useReportDashboardVM.ts`
  - Own the once-per-mount initialization, race checks, and public retry command.
- `src/features/reporting/pages/ReportDashboardPage.tsx`
  - Retain cached KPI while the ViewModel is calculating and wire the error retry command.
- `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`
  - Verify automatic rebuild, no duplicate rebuild, retry, race handling, and unmount cancellation.
- `test/features/reporting/pages/ReportDashboardPage.test.ts`
  - Verify the dashboard preserves cached KPI during calculation, shows skeleton only with no metrics, and invokes the new retry command.
- `test/features/reporting/components/ReportFilterPanel.test.ts`
  - Keep the typed ViewModel fixture compatible with the new public retry command; no filter behavior changes.

No files under `src/core`, no Services, Repositories, SharePoint fields, dependencies, or environment configuration change.

### Task 1: Specify the automatic initialization behavior in ViewModel tests

**Files:**

- Modify: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts:17,158-165,168-235,947-1131`

- [ ] **Step 1: Extend the hook fixture so tests can disable data loading**

Replace `renderDashboardHook` with the following version so the permission guard can be covered without changing production code:

```ts
const renderDashboardHook = async (
  services: IReportDashboardServices,
  canLoadData = true,
) => renderHook(
  useReportDashboardVM,
  {
    services,
    buildOwnerEmail: "reporter@ctin.vn",
    canLoadData,
    now: () => new Date("2026-07-31T10:00:00.000Z"),
  },
);
```

- [ ] **Step 2: Preserve the default-cache assertion and add a failing auto-rebuild test**

Import `flushPromises` beside `renderHook`. Keep the existing default-query assertion for `services.dashboard.load`, add `expect(services.rebuild.rebuild).toHaveBeenCalledTimes(1)`, then add this test directly after it:

```ts
it("automatically rebuilds the initial ready cache once while retaining cached KPI", async () => {
  const refreshedMetrics: IReportMetrics = { ...metrics, open: 22 };
  let finish!: (result: ReportDashboardLoadResult) => void;
  const pending = new Promise<ReportDashboardLoadResult>((resolve) => { finish = resolve; });
  const rebuild = jest.fn().mockImplementation((request) => {
    request.onProgress("load-tickets");
    return pending;
  });

  const hook = await renderDashboardHook(createServices(undefined, rebuild));

  expect(rebuild).toHaveBeenCalledTimes(1);
  expect(rebuild).toHaveBeenCalledWith(expect.objectContaining({
    query,
    buildOwnerEmail: "reporter@ctin.vn",
    signal: expect.any(AbortSignal),
  }));
  expect(hook.getResult()).toMatchObject({
    state: "calculating",
    metrics,
    progressLabel: "Đang tải phiếu hỗ trợ...",
    canCancel: true,
  });

  await act(async () => {
    finish(readyWithMetrics(refreshedMetrics));
    await flushPromises();
  });

  expect(hook.getResult()).toMatchObject({ state: "ready", metrics: refreshedMetrics });
});
```

- [ ] **Step 3: Add failing boundary tests for empty cache, a concurrent build, retry, and permission denial**

Add the following tests near the current empty-cache and retry tests:

```ts
it("automatically rebuilds an initial empty cache without fabricating zero KPI", async () => {
  const rebuild = jest.fn().mockResolvedValue(ready);
  const hook = await renderDashboardHook(createServices(
    jest.fn().mockResolvedValue({ state: "empty" }),
    rebuild,
  ));

  expect(rebuild).toHaveBeenCalledTimes(1);
  expect(rebuild).toHaveBeenCalledWith(expect.objectContaining({ query }));
  expect(hook.getResult()).toMatchObject({ state: "ready", metrics });
});

it("does not auto-rebuild when another user is already calculating", async () => {
  const calculating: ReportDashboardLoadResult = {
    state: "calculating",
    metrics,
    record: record("Calculating"),
  };
  const rebuild = jest.fn().mockResolvedValue(ready);
  const hook = await renderDashboardHook(createServices(
    jest.fn().mockResolvedValue(calculating),
    rebuild,
  ));

  expect(rebuild).not.toHaveBeenCalled();
  expect(hook.getResult()).toMatchObject({ state: "calculating", canCancel: false });
});

it("retries the complete initialization after an initial cache-load error", async () => {
  const load = jest.fn()
    .mockRejectedValueOnce(new Error("Lỗi tải dữ liệu"))
    .mockResolvedValueOnce({ state: "empty" });
  const rebuild = jest.fn().mockResolvedValue(ready);
  const hook = await renderDashboardHook(createServices(load, rebuild));

  expect(hook.getResult().state).toBe("error");
  expect(rebuild).not.toHaveBeenCalled();

  await act(async () => {
    await hook.getResult().retryInitialLoad();
    await flushPromises();
  });

  expect(load).toHaveBeenCalledTimes(2);
  expect(rebuild).toHaveBeenCalledTimes(1);
  expect(hook.getResult()).toMatchObject({ state: "ready", metrics });
});

it("does not auto-rebuild when report data is not permitted", async () => {
  const rebuild = jest.fn().mockResolvedValue(ready);
  const hook = await renderDashboardHook(createServices(undefined, rebuild), false);

  expect(rebuild).not.toHaveBeenCalled();
  expect(hook.getResult()).toMatchObject({ state: "empty", metrics: undefined });
});
```

- [ ] **Step 4: Add a failing race test, an unmount test, and update existing explicit-rebuild tests**

Add the following race test. Update the two existing `not.toHaveBeenCalled()` assertions after filter Apply to `toHaveBeenCalledTimes(1)` so they prove Apply does not add a second rebuild. For every test below that supplies a custom `rebuild` and then invokes `vm.rebuild()` explicitly, prepend a resolved first call to consume the automatic initial rebuild:

```ts
const rebuild = jest.fn()
  .mockResolvedValueOnce(ready)
  .mockImplementation((request) => {
    rebuildRequest = request;
    return pendingRebuild;
  });
```

Apply that pattern to the existing tests named `keeps an active rebuild and its progress authoritative when restore validation fails`, `invalidates an active rebuild before applying a restored query`, `invalidates an older rebuild so its progress and success cannot overwrite applied cache B`, `invalidates an older rebuild before reloading the applied query`, `rebuilds with the same default query and publishes progress feedback`, and `cancels the active rebuild through its AbortController`. For the existing `moves display affinity to applied query B when rebuild B supplies current metrics` test, use this sequence instead:

```ts
const rebuild = jest.fn()
  .mockResolvedValueOnce(ready)
  .mockResolvedValue(readyWithMetrics(metricsB));
```

Replace the existing `aborts an outstanding rebuild directly when its consumer unmounts` test with the automatic-unmount test below, and update the existing concurrent-build test so it asserts the mount result without invoking `vm.rebuild()` a second time.

```ts
it("does not let an obsolete initial load rebuild after a newer filter Apply", async () => {
  let finishInitial!: (result: ReportDashboardLoadResult) => void;
  const initialLoad = new Promise<ReportDashboardLoadResult>((resolve) => { finishInitial = resolve; });
  const load = jest.fn()
    .mockReturnValueOnce(initialLoad)
    .mockResolvedValueOnce(ready);
  const rebuild = jest.fn().mockResolvedValue(ready);
  const hook = await renderDashboardHook(createServices(load, rebuild));

  act(() => {
    hook.getResult().updateDraftFilter({
      ...hook.getResult().draftQuery.filter,
      customerCodes: ["CUS-A"],
    });
  });
  await act(async () => { await hook.getResult().apply(); });
  await act(async () => {
    finishInitial(ready);
    await flushPromises();
  });

  expect(rebuild).not.toHaveBeenCalled();
  expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-A"]);
});

it("aborts an automatic rebuild when its consumer unmounts", async () => {
  let rebuildSignal: AbortSignal | undefined;
  const rebuild = jest.fn().mockImplementation(({ signal }) => {
    rebuildSignal = signal;
    return new Promise<ReportDashboardLoadResult>(() => undefined);
  });
  const hook = await renderDashboardHook(createServices(undefined, rebuild));

  expect(rebuild).toHaveBeenCalledTimes(1);
  act(() => { hook.unmount(); });

  expect(rebuildSignal?.aborted).toBe(true);
});
```

- [ ] **Step 5: Run the ViewModel test file and confirm the new assertions fail**

Run:

```powershell
npm test -- --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts
```

Expected: the new tests fail because `retryInitialLoad` does not exist and mount still calls only `reload()`.

### Task 2: Implement one-shot initialization in the ViewModel

**Files:**

- Modify: `src/features/reporting/viewmodels/useReportDashboardVM.ts:52-59,174-181,492-605`
- Test: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`

- [ ] **Step 1: Add the retry command and mount guard to the ViewModel contract/state**

Add `retryInitialLoad` to the public interface beside `reload`, and add a ref that is scoped to one mounted ViewModel instance:

```ts
  retryOptions(): Promise<void>;
  retryInitialLoad(): Promise<void>;
  reload(): Promise<void>;
  rebuild(): Promise<void>;
```

```ts
  const optionGenerationRef = React.useRef(0);
  const autoInitializationStartedRef = React.useRef(false);
  const mountedRef = React.useRef(true);
```

- [ ] **Step 2: Add the initialization coordinator after the existing `rebuild` callback**

Do not duplicate cache-loading or rebuild logic. Reuse `reload` and `rebuild`, but capture the initial query and expected load generation before awaiting the cache load:

```ts
  const retryInitialLoad = React.useCallback(async (): Promise<void> => {
    const initialQuery = appliedQueryRef.current;
    const expectedLoadGeneration = loadGenerationRef.current + 1;

    await reload();

    const canAutoRebuild = canLoadData &&
      mountedRef.current &&
      loadGenerationRef.current === expectedLoadGeneration &&
      appliedQueryRef.current === initialQuery &&
      ["ready", "empty", "stale"].indexOf(stateRef.current.state) !== -1;
    if (!canAutoRebuild) return;

    await rebuild();
  }, [canLoadData, rebuild, reload]);
```

This permits cache `ready`, `empty`, and `failed-stale` results to rebuild, but never starts a duplicate build for `calculating`, a failed cache load (`error`), a newer query, an unmounted consumer, or a caller without report-data permission.

- [ ] **Step 3: Start the coordinator once on mount and expose it to the page**

Replace the mount call to `reload` and add the callback to the returned ViewModel:

```ts
  React.useEffect(() => {
    mountedRef.current = true;
    if (!canLoadData) {
      void reload();
    } else if (!autoInitializationStartedRef.current) {
      autoInitializationStartedRef.current = true;
      void retryInitialLoad();
    }
    void retryOptions();
    return () => {
      mountedRef.current = false;
      loadGenerationRef.current += 1;
      rebuildGenerationRef.current += 1;
      optionGenerationRef.current += 1;
      activeControllersRef.current.forEach((controller) => controller.abort());
      activeControllersRef.current.clear();
    };
  }, [canLoadData, reload, retryInitialLoad, retryOptions]);
```

```ts
    restoreAndApply,
    retryOptions,
    retryInitialLoad,
    reload,
    rebuild,
```

- [ ] **Step 4: Run the ViewModel test file and make all tests pass**

Run:

```powershell
npm test -- --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts
```

Expected: PASS. Confirm that custom explicit-rebuild tests consume an initial `ready` result before their pending/custom behavior so they still test their intended interaction.

### Task 3: Preserve cached KPI during automatic calculation and wire retry UI

**Files:**

- Modify: `src/features/reporting/pages/ReportDashboardPage.tsx:221-248`
- Modify: `test/features/reporting/pages/ReportDashboardPage.test.ts:41-50,127-163,246-305`
- Modify: `test/features/reporting/components/ReportFilterPanel.test.ts:82-107`

- [ ] **Step 1: Write failing view tests for cached KPI and retry behavior**

Import `ReportKpiGridSkeleton`, add `retryInitialLoad` to the `createVM` fixtures in both Page and Filter Panel tests, and add these Page tests:

```ts
it("keeps cached KPI visible without a skeleton while calculating", () => {
  const renderer = create(React.createElement(ReportDashboardView, {
    vm: createVM({
      state: "calculating",
      progressLabel: "Đang tải phiếu hỗ trợ...",
      canRebuild: false,
      canCancel: true,
    }),
  }));

  expect(renderer.root.findAllByType(ReportKpiGridSkeleton)).toHaveLength(0);
  expect(renderer.root.findAllByProps({ "data-metric": "new" })).toHaveLength(1);
});

it("shows a KPI skeleton while calculating without cached metrics", () => {
  const renderer = create(React.createElement(ReportDashboardView, {
    vm: createVM({
      state: "calculating",
      metrics: undefined,
      generatedAt: undefined,
      canRebuild: false,
      canCancel: true,
    }),
  }));

  expect(renderer.root.findAllByType(ReportKpiGridSkeleton)).toHaveLength(1);
});

it("uses the initialization retry command from an error state", () => {
  const retryInitialLoad = jest.fn().mockResolvedValue(undefined);
  const renderer = create(React.createElement(ReportDashboardView, {
    vm: createVM({
      state: "error",
      metrics: undefined,
      generatedAt: undefined,
      retryInitialLoad,
    }),
  }));

  const retry = renderer.root.findAllByType(DefaultButton)
    .find((button) => button.props.text === "Thử lại")!;
  act(() => { retry.props.onClick(); });

  expect(retryInitialLoad).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run the Page test file and confirm the new assertions fail**

Run:

```powershell
npm test -- --runInBand test/features/reporting/pages/ReportDashboardPage.test.ts
```

Expected: the calculating view still renders a skeleton beside cached KPI, and the retry action still calls `reload`.

- [ ] **Step 3: Make the minimal Page changes**

Render a skeleton only when no KPI are available, and make the error action reuse the ViewModel initialization command:

```tsx
      {isBuilding && !vm.metrics && canViewKpi && (
        <ReportKpiGridSkeleton />
      )}
```

```tsx
          actions={
            <DefaultButton
              className={styles.retryAction}
              text="Thử lại"
              onClick={() => { void vm.retryInitialLoad(); }}
            />
          }
```

Add the fixture member:

```ts
  retryOptions: jest.fn().mockResolvedValue(undefined),
  retryInitialLoad: jest.fn().mockResolvedValue(undefined),
  reload: jest.fn().mockResolvedValue(undefined),
```

- [ ] **Step 4: Run the Page test file and make all tests pass**

Run:

```powershell
npm test -- --runInBand test/features/reporting/pages/ReportDashboardPage.test.ts
```

Expected: PASS. Existing responsive-checkpoint tests continue to pass because the markup and responsive CSS breakpoints are unchanged.

### Task 4: Run focused regression checks and inspect the worktree

**Files:**

- Modify: no additional files
- Verify: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`
- Verify: `test/features/reporting/pages/ReportDashboardPage.test.ts`

- [ ] **Step 1: Run both focused suites together**

Run:

```powershell
npm test -- --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts test/features/reporting/pages/ReportDashboardPage.test.ts
```

Expected: PASS with all ViewModel and Page tests green.

- [ ] **Step 2: Run the non-clean SPFx TypeScript/bundle check**

Run:

```powershell
npx gulp bundle
```

Expected: the bundle completes without TypeScript diagnostics. Do not run `npm run build`, because it begins with a clean task and is outside this focused change.

- [ ] **Step 3: Inspect the intended diff without staging or committing**

Run:

```powershell
git diff --check -- src/features/reporting/viewmodels/useReportDashboardVM.ts src/features/reporting/pages/ReportDashboardPage.tsx test/features/reporting/viewmodels/useReportDashboardVM.test.ts test/features/reporting/pages/ReportDashboardPage.test.ts
git status --short
```

Expected: no whitespace errors. Confirm only the targeted hunks were added to the already dirty reporting worktree; do not stage, commit, reset, or overwrite unrelated changes.
