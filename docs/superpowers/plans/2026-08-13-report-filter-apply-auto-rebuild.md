# Tự tính lại báo cáo khi áp dụng bộ lọc Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tự tính lại KPI theo bộ lọc mới khi người dùng bấm Áp dụng, nhưng không tạo request nào khi truy vấn không thay đổi.

**Architecture:** Giữ toàn bộ điều phối trong `useReportDashboardVM`. Tách rõ hai ý định: `apply()` của panel sẽ cập nhật truy vấn rồi dùng use case rebuild hiện có; `restoreAndApply()` của saved view vẫn đọc cache như trước. Một helper so sánh truy vấn chuẩn hóa giới hạn việc tính tự động ở lần thay đổi thực sự.

**Tech Stack:** TypeScript 4.7, React 17 hooks, Fluent UI v8, Jest 29, SPFx 1.20.

---

## File structure

- `src/features/reporting/viewmodels/useReportDashboardVM.ts`: xác định truy vấn thay đổi và điều phối rebuild sau Apply, không thay đổi Service hoặc Repository.
- `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`: chứng minh Apply tính lại đúng truy vấn, Apply không đổi không gọi dữ liệu, và không để request cũ thắng request mới.

### Task 1: Viết regression test cho hành vi Apply mới

**Files:**
- Modify: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts:308-380, 875-918`

- [ ] **Step 1: Thay test filter Apply hiện tại bằng test thất bại cho lượt rebuild theo bộ lọc mới**

  Thay test `keeps draft filters separate until Apply loads the selected cache without rebuilding` bằng test sau. Xóa mock của lượt auto-rebuild lúc mount để assertion chỉ bao phủ thao tác Apply.

  ```ts
  it("rebuilds once with the selected filter when Apply changes the query", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);
    (services.dashboard.load as jest.Mock).mockClear();
    (services.rebuild.rebuild as jest.Mock).mockClear();

    act(() => {
      hook.getResult().updateDraftFilter({
        ...hook.getResult().draftQuery.filter,
        customerCodes: ["CUS-A"],
      });
    });
    await act(async () => { await hook.getResult().apply(); });

    expect(services.dashboard.load).not.toHaveBeenCalled();
    expect(services.rebuild.rebuild).toHaveBeenCalledTimes(1);
    expect(services.rebuild.rebuild).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({
        filter: expect.objectContaining({ customerCodes: ["CUS-A"] }),
      }),
    }));
    expect(hook.getResult().appliedQuery.filter.customerCodes).toEqual(["CUS-A"]);
    expect(hook.getResult().displayedQuery.filter.customerCodes).toEqual(["CUS-A"]);
  });
  ```

- [ ] **Step 2: Viết test thất bại cho Apply thay đổi khoảng ngày**

  Trong test `keeps draft dates separate until Apply loads the selected period`, giữ assertion draft/applied trước Apply, rồi thay phần assertion sau Apply bằng:

  ```ts
  (services.dashboard.load as jest.Mock).mockClear();
  (services.rebuild.rebuild as jest.Mock).mockClear();

  await act(async () => { await hook.getResult().apply(); });

  expect(services.dashboard.load).not.toHaveBeenCalled();
  expect(services.rebuild.rebuild).toHaveBeenCalledTimes(1);
  expect(services.rebuild.rebuild).toHaveBeenCalledWith(expect.objectContaining({
    query: expect.objectContaining({ dateRange }),
  }));
  expect(hook.getResult().displayedQuery.dateRange).toEqual(dateRange);
  ```

- [ ] **Step 3: Thêm test thất bại để chặn request thừa khi truy vấn không đổi**

  Thêm test ngay sau test Apply filter:

  ```ts
  it("does not reload or rebuild when Apply keeps the normalized query unchanged", async () => {
    const services = createServices();
    const hook = await renderDashboardHook(services);
    (services.dashboard.load as jest.Mock).mockClear();
    (services.rebuild.rebuild as jest.Mock).mockClear();

    await act(async () => { await hook.getResult().apply(); });

    expect(services.dashboard.load).not.toHaveBeenCalled();
    expect(services.rebuild.rebuild).not.toHaveBeenCalled();
    expect(hook.getResult()).toMatchObject({
      appliedQuery: query,
      displayedQuery: query,
      state: "ready",
    });
  });
  ```

- [ ] **Step 4: Cập nhật regression test race để khẳng định truy vấn mới là truy vấn được rebuild**

  Trong test `does not let an obsolete initial load rebuild after a newer filter Apply`, thay assertion `expect(rebuild).not.toHaveBeenCalled()` bằng:

  ```ts
  expect(rebuild).toHaveBeenCalledTimes(1);
  expect(rebuild).toHaveBeenCalledWith(expect.objectContaining({
    query: expect.objectContaining({
      filter: expect.objectContaining({ customerCodes: ["CUS-A"] }),
    }),
  }));
  ```

  Giữ assertion `appliedQuery` để chứng minh lượt load mặc định đã hoàn tất muộn không thể kích hoạt thêm rebuild hoặc ghi đè truy vấn mới.

- [ ] **Step 5: Chạy test để xác nhận các assertion mới thất bại**

  Run:

  ```powershell
  npm test -- --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts
  ```

  Expected: FAIL ở các test Apply mới vì `applyQuery` hiện gọi `dashboard.load()` và chưa gọi `rebuild()` cho truy vấn mới.

### Task 2: Điều phối rebuild sau Apply thay đổi

**Files:**
- Modify: `src/features/reporting/viewmodels/useReportDashboardVM.ts:75-86, 352-469`
- Test: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`

- [ ] **Step 1: Thêm helper so sánh truy vấn chuẩn hóa cạnh các hằng số ViewModel**

  Sau `EMPTY_OPTION_ERRORS`, thêm so sánh trực tiếp mọi trường của query. Không dùng cache key bất đồng bộ và không thay đổi `ReportQueryService`.

  ```ts
  const REPORT_FILTER_FIELDS: readonly (keyof IReportFilter)[] = [
    "regionKeys", "customerCodes", "projectCodes", "teamKeys", "assigneeEmails",
    "ticketTypeKeys", "severityKeys", "statusKeys", "slaStatusKeys",
  ];

  const hasSameValues = (left: readonly string[], right: readonly string[]): boolean =>
    left.length === right.length && left.every((value, index) => value === right[index]);

  const isSameReportQuery = (left: IReportQuery, right: IReportQuery): boolean =>
    left.dateRange.fromInclusive === right.dateRange.fromInclusive &&
    left.dateRange.toExclusive === right.dateRange.toExclusive &&
    left.dateRange.timeZone === right.dateRange.timeZone &&
    REPORT_FILTER_FIELDS.every((field) => hasSameValues(left.filter[field], right.filter[field]));
  ```

  `ReportQueryService.normalize()` đã sắp xếp và loại trùng filter values, nên phép so sánh theo thứ tự này biểu diễn đúng cùng một truy vấn hiệu lực.

- [ ] **Step 2: Di chuyển callback `rebuild` lên trước `applyQuery`**

  Giữ nguyên nội dung và public signature của callback `rebuild`. Chỉ chuyển toàn bộ khai báo `const rebuild = React.useCallback(...)` lên ngay trước `applyQuery`, để `applyQuery` có thể gọi callback này mà không tạo vòng phụ thuộc hoặc duplicate workflow.

- [ ] **Step 3: Thay toàn bộ `applyQuery` bằng hai ý định Apply và restore cụ thể**

  Thay callback `applyQuery` hiện tại bằng implementation sau. Validation chạy trước early return; nhờ đó một option stale vẫn hiển thị lỗi thay vì bị im lặng bỏ qua. `restoreAfterCancel(previous)` chỉ phục hồi state hiển thị trước khi `rebuild()` lập tức chuyển nó sang `calculating`; đây là bước cần thiết để một lượt load/rebuild cũ vừa bị hủy không khiến guard của `rebuild()` trả về sớm.

  ```ts
  const applyQuery = React.useCallback(async (
    candidate: IReportQuery,
    rebuildAfterApply: boolean,
  ): Promise<void> => {
    const normalized = servicesRef.current.query.normalize(candidate);

    try {
      if (!optionsRef.current) {
        const nextErrors = createOptionErrors(REPORT_FILTER_OPTION_LOAD_GROUPS);
        optionErrorsRef.current = nextErrors;
        if (mountedRef.current) setOptionErrors(nextErrors);
        throw new Error("REPORT_FILTER_OPTION_SOURCE_INVALID");
      }
      servicesRef.current.filterOptions.resolve(normalized.filter, optionsRef.current);
    } catch (error) {
      const activeState = stateRef.current.state;
      if (activeState !== "loading" && activeState !== "calculating") {
        handleLoadError(error, stateRef.current);
      }
      return;
    }

    if (rebuildAfterApply && isSameReportQuery(normalized, appliedQueryRef.current)) {
      draftQueryRef.current = normalized;
      if (mountedRef.current) setDraftQuery(normalized);
      return;
    }

    invalidateRebuild();
    const generation = ++loadGenerationRef.current;
    dashboardControllerRef.current?.abort();
    const previous = stateRef.current;
    setIsApplying(true);
    let controller: AbortController | undefined;
    try {
      draftQueryRef.current = normalized;
      appliedQueryRef.current = normalized;
      if (mountedRef.current) {
        setDraftQuery(normalized);
        setAppliedQuery(normalized);
      }
      if (!canLoadData) {
        setState({ displayedQuery: normalized, state: "empty", canCancel: false });
        return;
      }
      if (rebuildAfterApply) {
        restoreAfterCancel(previous);
        await rebuild();
        return;
      }

      controller = createController();
      dashboardControllerRef.current = controller;
      setState({
        displayedQuery: previous.displayedQuery,
        state: "loading",
        metrics: previous.metrics,
        dataQuality: previous.dataQuality,
        generatedAt: previous.generatedAt,
        canCancel: false,
      });
      const result = await servicesRef.current.dashboard.load(normalized, controller.signal);
      if (generation !== loadGenerationRef.current) return;
      applyResult(result, normalized);
    } catch (error) {
      if (generation === loadGenerationRef.current) handleLoadError(error, previous);
    } finally {
      if (controller) {
        if (dashboardControllerRef.current === controller) dashboardControllerRef.current = undefined;
        clearController(controller);
      }
      if (generation === loadGenerationRef.current && mountedRef.current) setIsApplying(false);
    }
  }, [
    applyResult,
    canLoadData,
    clearController,
    createController,
    handleLoadError,
    invalidateRebuild,
    rebuild,
    restoreAfterCancel,
    setState,
  ]);
  ```

- [ ] **Step 4: Phân biệt lời gọi từ panel và saved view**

  Thay hai wrapper bằng:

  ```ts
  const apply = React.useCallback((): Promise<void> =>
    applyQuery(draftQueryRef.current, true), [applyQuery]);

  const restoreAndApply = React.useCallback((query: IReportQuery): Promise<void> =>
    applyQuery(query, false), [applyQuery]);
  ```

  Điều này chỉ thay đổi hành vi nút **Áp dụng**; saved view vẫn đọc cache sau khi khôi phục, đúng phạm vi yêu cầu.

- [ ] **Step 5: Chạy test ViewModel và sửa assertion cũ bị thay đổi hành vi**

  Run:

  ```powershell
  npm test -- --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts
  ```

  Expected: PASS. Nếu các test explicit rebuild cũ đã gọi `apply()` trước `rebuild()`, bỏ lần gọi `rebuild()` thứ hai và assertion theo đúng một rebuild từ Apply; không đổi mục tiêu của các test restore/reload.

### Task 3: Kiểm tra hồi quy và bàn giao

**Files:**
- Modify: không thêm file nào
- Verify: `src/features/reporting/viewmodels/useReportDashboardVM.ts`
- Verify: `test/features/reporting/viewmodels/useReportDashboardVM.test.ts`

- [ ] **Step 1: Chạy test trang và filter panel liên quan**

  Run:

  ```powershell
  npm test -- --runInBand test/features/reporting/viewmodels/useReportDashboardVM.test.ts test/features/reporting/pages/ReportDashboardPage.test.ts test/features/reporting/components/ReportFilterPanel.test.ts
  ```

  Expected: PASS. Các fixture ViewModel và panel tiếp tục thể hiện `isApplying`; không có thay đổi markup hoặc breakpoint.

- [ ] **Step 2: Chạy bundle không clean**

  Run:

  ```powershell
  npx gulp bundle
  ```

  Expected: hoàn tất không có TypeScript diagnostics. Không chạy build clean vì worktree đang có thay đổi của người dùng.

- [ ] **Step 3: Kiểm tra chính xác diff và worktree**

  Run:

  ```powershell
  git diff --check -- src/features/reporting/viewmodels/useReportDashboardVM.ts test/features/reporting/viewmodels/useReportDashboardVM.test.ts docs/superpowers/specs/2026-08-13-report-filter-apply-auto-rebuild-design.md docs/superpowers/plans/2026-08-13-report-filter-apply-auto-rebuild.md
  git status --short
  ```

  Expected: không có whitespace error; chỉ các hunk reporting và hai tài liệu mới của công việc này thay đổi. Không stage, commit, reset, hoặc đụng các thay đổi ngoài phạm vi.

- [ ] **Step 4: Smoke test ba breakpoint**

  Thực hiện trong Workbench nếu khả dụng:

  - mobile `<= 768px`: đổi khách hàng, bấm **Áp dụng**, panel đóng và trạng thái đang tính có chữ hiển thị rõ.
  - tablet `769px–1024px`: đổi khoảng ngày, bấm **Áp dụng**, KPI cũ vẫn đọc được trong lúc tính rồi chuyển sang kết quả mới.
  - desktop `>= 1025px`: bấm **Áp dụng** khi không đổi bộ lọc, không có trạng thái tính mới; bấm **Làm mới** vẫn khởi động tính lại.

  Nếu Workbench không khả dụng, báo rõ smoke test nào chưa thể xác nhận bằng trình duyệt.
