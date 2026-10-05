import * as React from "react";

import {
  REPORT_FILTER_OPTION_LOAD_GROUPS,
  type IReportFilterOptionSnapshot,
  type ReportFilterOptionLoadGroup,
} from "../domain/models/ReportFilterOptions";
import type { IReportMetrics } from "../domain/models/ReportMetrics";
import type { IReportDataQuality } from "../domain/models/ReportDataQuality";
import type { IReportDateRange, IReportFilter, IReportQuery } from "../domain/models/ReportQuery";
import ReportDraftFilterPolicy from "../domain/policies/ReportDraftFilterPolicy";
import type { ReportDashboardLoadResult } from "../services/ReportDashboardService";
import type ReportDashboardService from "../services/ReportDashboardService";
import type ReportFilterOptionService from "../services/ReportFilterOptionService";
import type {
  IReportRebuildRequest,
  ReportRebuildProgressStage,
} from "../services/ReportRebuildService";
import type ReportRebuildService from "../services/ReportRebuildService";
import type ReportQueryService from "../services/ReportQueryService";

export interface IReportDashboardServices {
  readonly dashboard: Pick<ReportDashboardService, "load">;
  readonly rebuild: Pick<ReportRebuildService, "rebuild">;
  readonly query: Pick<ReportQueryService, "createDefaultQuery" | "normalize">;
  readonly filterOptions: Pick<ReportFilterOptionService, "loadSettled" | "resolve">;
}

export interface IUseReportDashboardVMOptions {
  readonly services: IReportDashboardServices;
  readonly buildOwnerEmail: string;
  readonly canLoadData?: boolean;
  readonly now?: () => Date;
}

export interface IReportDashboardVM {
  /** @deprecated Prefer appliedQuery for committed intent and displayedQuery for visible KPI data. */
  readonly query: IReportQuery;
  readonly draftQuery: IReportQuery;
  readonly appliedQuery: IReportQuery;
  readonly displayedQuery: IReportQuery;
  readonly options?: IReportFilterOptionSnapshot;
  readonly optionErrors: Readonly<Record<string, string | undefined>>;
  readonly isApplying: boolean;
  readonly isLoadingOptions: boolean;
  readonly metrics?: IReportMetrics;
  readonly dataQuality?: IReportDataQuality;
  readonly state: "loading" | "empty" | "ready" | "calculating" | "stale" | "error";
  readonly generatedAt?: string;
  readonly progressLabel?: string;
  readonly error?: string;
  readonly canRebuild: boolean;
  readonly canCancel: boolean;
  updateDraftDateRange(dateRange: IReportDateRange): void;
  updateDraftFilter(filter: IReportFilter): void;
  apply(): Promise<void>;
  restoreAndApply(query: IReportQuery): Promise<void>;
  retryOptions(): Promise<void>;
  retryInitialLoad(): Promise<void>;
  reload(): Promise<void>;
  rebuild(): Promise<void>;
  cancel(): void;
}

interface IReportDashboardState {
  readonly displayedQuery: IReportQuery;
  readonly metrics?: IReportMetrics;
  readonly dataQuality?: IReportDataQuality;
  readonly state: IReportDashboardVM["state"];
  readonly generatedAt?: string;
  readonly progressLabel?: string;
  readonly error?: string;
  readonly canCancel: boolean;
}

const PROGRESS_LABELS: Record<ReportRebuildProgressStage, string> = {
  "validate-query": "Đang kiểm tra kỳ báo cáo...",
  "acquire-lease": "Đang chuẩn bị lượt tính...",
  "load-tickets": "Đang tải phiếu hỗ trợ...",
  "load-sla": "Đang tải dữ liệu SLA...",
  "load-activities": "Đang tải lịch sử xử lý...",
  "reconstruct-state": "Đang khôi phục trạng thái tại thời điểm chốt...",
  "calculate-metrics": "Đang tính các chỉ số...",
  "validate-result": "Đang kiểm tra kết quả...",
  "save-summary": "Đang lưu báo cáo...",
};

const initializedReportServices = new WeakSet<IReportDashboardServices>();

const OPTION_FIELDS_BY_LOAD_GROUP: Readonly<Record<
  ReportFilterOptionLoadGroup,
  readonly (keyof IReportFilterOptionSnapshot)[]
>> = {
  customerHierarchy: ["regions", "customers", "projects"],
  teamHierarchy: ["teams", "assignees"],
  ticketTypes: ["ticketTypes"],
  severities: ["severities"],
  statuses: ["statuses"],
  slaStatuses: ["slaStatuses"],
};
const EMPTY_OPTION_SNAPSHOT: IReportFilterOptionSnapshot = Object.freeze({
  regions: Object.freeze([]),
  customers: Object.freeze([]),
  projects: Object.freeze([]),
  teams: Object.freeze([]),
  assignees: Object.freeze([]),
  ticketTypes: Object.freeze([]),
  severities: Object.freeze([]),
  statuses: Object.freeze([]),
  slaStatuses: Object.freeze([]),
});
const EMPTY_OPTION_ERRORS: Readonly<Record<string, string | undefined>> = Object.freeze({});
const DRAFT_FILTER_POLICY = new ReportDraftFilterPolicy();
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

const createOptionErrors = (
  groups: readonly ReportFilterOptionLoadGroup[],
): Readonly<Record<string, string | undefined>> => Object.freeze(
  groups.reduce<Record<string, string>>((errors, group) => {
    OPTION_FIELDS_BY_LOAD_GROUP[group].forEach((field) => {
      errors[field] = "REPORT_FILTER_OPTION_SOURCE_INVALID";
    });
    return errors;
  }, {}),
);

const getFailedOptionGroups = (
  errors: Readonly<Record<string, string | undefined>>,
): ReportFilterOptionLoadGroup[] => REPORT_FILTER_OPTION_LOAD_GROUPS.filter((group) =>
  OPTION_FIELDS_BY_LOAD_GROUP[group].some((field) => !!errors[field]));

const mergeOptionErrors = (
  previous: Readonly<Record<string, string | undefined>>,
  requestedGroups: readonly ReportFilterOptionLoadGroup[],
  failedGroups: Readonly<Partial<Record<ReportFilterOptionLoadGroup, string>>>,
): Readonly<Record<string, string | undefined>> => {
  const next = { ...previous };
  requestedGroups.forEach((group) => {
    OPTION_FIELDS_BY_LOAD_GROUP[group].forEach((field) => { delete next[field]; });
    if (failedGroups[group]) {
      OPTION_FIELDS_BY_LOAD_GROUP[group].forEach((field) => {
        next[field] = "REPORT_FILTER_OPTION_SOURCE_INVALID";
      });
    }
  });
  return Object.keys(next).length > 0 ? Object.freeze(next) : EMPTY_OPTION_ERRORS;
};

export const useReportDashboardVM = ({
  services,
  buildOwnerEmail,
  canLoadData = true,
  now = () => new Date(),
}: IUseReportDashboardVMOptions): IReportDashboardVM => {
  const servicesRef = React.useRef(services);
  const ownerRef = React.useRef(buildOwnerEmail);
  const initialQueryRef = React.useRef<IReportQuery>();
  if (!initialQueryRef.current) {
    initialQueryRef.current = servicesRef.current.query.createDefaultQuery(now());
  }
  const appliedQueryRef = React.useRef<IReportQuery>(initialQueryRef.current);
  const draftQueryRef = React.useRef<IReportQuery>(initialQueryRef.current);
  const initialStateRef = React.useRef<IReportDashboardState>({
    displayedQuery: initialQueryRef.current,
    state: "loading",
    canCancel: false,
  });

  const [state, setReactState] = React.useState<IReportDashboardState>(initialStateRef.current);
  const [draftQuery, setDraftQuery] = React.useState<IReportQuery>(draftQueryRef.current);
  const [appliedQuery, setAppliedQuery] = React.useState<IReportQuery>(appliedQueryRef.current);
  const [options, setOptions] = React.useState<IReportFilterOptionSnapshot>();
  const [optionErrors, setOptionErrors] = React.useState(EMPTY_OPTION_ERRORS);
  const [isApplying, setIsApplying] = React.useState(false);
  const [isLoadingOptions, setIsLoadingOptions] = React.useState(false);
  const stateRef = React.useRef<IReportDashboardState>(initialStateRef.current);
  const optionsRef = React.useRef<IReportFilterOptionSnapshot>();
  const optionErrorsRef = React.useRef<Readonly<Record<string, string | undefined>>>(
    EMPTY_OPTION_ERRORS,
  );
  const dashboardControllerRef = React.useRef<AbortController>();
  const rebuildControllerRef = React.useRef<AbortController>();
  const optionControllerRef = React.useRef<AbortController>();
  const activeControllersRef = React.useRef(new Set<AbortController>());
  const loadGenerationRef = React.useRef(0);
  const rebuildGenerationRef = React.useRef(0);
  const optionGenerationRef = React.useRef(0);
  const autoInitializationStartedRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  const rebuildRef = React.useRef<() => Promise<void>>();

  const setState = React.useCallback((next: IReportDashboardState): void => {
    stateRef.current = next;
    if (mountedRef.current) setReactState(next);
  }, []);

  const applyResult = React.useCallback((
    result: ReportDashboardLoadResult,
    resultQuery: IReportQuery,
  ): void => {
    const generatedAt = result.record?.envelope.result?.generatedAt;

    switch (result.state) {
      case "ready":
        setState({
          displayedQuery: resultQuery,
          state: "ready",
          metrics: result.metrics,
          dataQuality: result.dataQuality,
          generatedAt,
          canCancel: false,
        });
        return;
      case "calculating":
        setState({
          displayedQuery: resultQuery,
          state: "calculating",
          metrics: result.metrics,
          dataQuality: result.dataQuality,
          generatedAt,
          progressLabel: "Báo cáo đang được tính bởi một người dùng khác.",
          canCancel: false,
        });
        return;
      case "failed-stale":
        setState({
          displayedQuery: resultQuery,
          state: "stale",
          metrics: result.metrics,
          dataQuality: result.dataQuality,
          generatedAt,
          error: result.error || "Lần tính gần nhất không thành công.",
          canCancel: false,
        });
        return;
      case "empty":
        setState({
          displayedQuery: resultQuery,
          state: result.error ? "error" : "empty",
          error: result.error,
          canCancel: false,
        });
        return;
      case "invalid":
        setState({
          displayedQuery: resultQuery,
          state: "error",
          error: result.error,
          canCancel: false,
        });
        return;
    }
  }, [setState]);

  const createController = React.useCallback((): AbortController => {
    const controller = new AbortController();
    activeControllersRef.current.add(controller);
    return controller;
  }, []);

  const clearController = React.useCallback((controller: AbortController): void => {
    activeControllersRef.current.delete(controller);
  }, []);

  const restoreAfterCancel = React.useCallback((previous: IReportDashboardState): void => {
    if (previous.metrics) {
      setState({
        displayedQuery: previous.displayedQuery,
        state: previous.state === "stale" ? "stale" : "ready",
        metrics: previous.metrics,
        dataQuality: previous.dataQuality,
        generatedAt: previous.generatedAt,
        error: previous.state === "stale" ? previous.error : undefined,
        canCancel: false,
      });
      return;
    }
    setState({
      displayedQuery: previous.displayedQuery,
      state: "empty",
      canCancel: false,
    });
  }, [setState]);

  const handleLoadError = React.useCallback((
    error: unknown,
    previous: IReportDashboardState,
  ): void => {
    console.error("[TSS_REPORT_DASHBOARD_ERROR]", JSON.stringify({
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
      stack: error instanceof Error ? error.stack : undefined,
    }, null, 2));
    if (error instanceof Error && error.name === "AbortError") {
      restoreAfterCancel(previous);
    } else if (previous.metrics) {
      setState({
        displayedQuery: previous.displayedQuery,
        state: "stale",
        metrics: previous.metrics,
        dataQuality: previous.dataQuality,
        generatedAt: previous.generatedAt,
        error: error instanceof Error ? error.message : "Không thể tải báo cáo.",
        canCancel: false,
      });
    } else {
      setState({
        displayedQuery: previous.displayedQuery,
        state: "error",
        error: error instanceof Error ? error.message : "Không thể tải báo cáo.",
        canCancel: false,
      });
    }
  }, [restoreAfterCancel, setState]);

  const invalidateRebuild = React.useCallback((): void => {
    rebuildGenerationRef.current += 1;
    rebuildControllerRef.current?.abort();
  }, []);

  const reload = React.useCallback(async (): Promise<void> => {
    if (!canLoadData) {
      setState({ displayedQuery: appliedQueryRef.current, state: "empty", canCancel: false });
      return;
    }
    invalidateRebuild();
    const generation = ++loadGenerationRef.current;
    dashboardControllerRef.current?.abort();
    const previous = stateRef.current;
    const reloadQuery = appliedQueryRef.current;
    const controller = createController();
    dashboardControllerRef.current = controller;
    setIsApplying(false);
    setState({
      displayedQuery: previous.displayedQuery,
      state: "loading",
      metrics: previous.metrics,
      dataQuality: previous.dataQuality,
      generatedAt: previous.generatedAt,
      canCancel: false,
    });
    try {
      const result = await servicesRef.current.dashboard.load(
        reloadQuery,
        controller.signal,
      );
      if (generation === loadGenerationRef.current) applyResult(result, reloadQuery);
    } catch (error) {
      if (generation === loadGenerationRef.current) handleLoadError(error, previous);
    } finally {
      if (dashboardControllerRef.current === controller) dashboardControllerRef.current = undefined;
      clearController(controller);
    }
  }, [applyResult, canLoadData, clearController, createController, handleLoadError, invalidateRebuild, setState]);

  const retryOptions = React.useCallback(async (): Promise<void> => {
    const groups = optionsRef.current
      ? getFailedOptionGroups(optionErrorsRef.current)
      : Array.from(REPORT_FILTER_OPTION_LOAD_GROUPS);
    if (groups.length === 0) return;
    const generation = ++optionGenerationRef.current;
    optionControllerRef.current?.abort();
    const controller = createController();
    optionControllerRef.current = controller;
    if (mountedRef.current) setIsLoadingOptions(true);
    try {
      const result = await servicesRef.current.filterOptions.loadSettled(groups, controller.signal);
      if (generation !== optionGenerationRef.current) return;
      const hasNewOptions = Object.keys(result.options).length > 0;
      const snapshot = optionsRef.current || hasNewOptions
        ? { ...(optionsRef.current ?? EMPTY_OPTION_SNAPSHOT), ...result.options }
        : undefined;
      const nextErrors = mergeOptionErrors(optionErrorsRef.current, groups, result.errors);
      
      if (Object.keys(result.errors || {}).length > 0) {
        console.error("FILTER_OPTION_LOAD_RESULT", JSON.stringify({ groups, errors: result.errors, nextErrors }, null, 2));
      }

      optionsRef.current = snapshot;
      optionErrorsRef.current = nextErrors;
      if (mountedRef.current) {
        setOptions(snapshot);
        setOptionErrors(nextErrors);
      }
    } catch (error) {
      if (generation === optionGenerationRef.current &&
        !(error instanceof Error && error.name === "AbortError") && mountedRef.current) {
        const failedGroups = groups.reduce<Partial<Record<ReportFilterOptionLoadGroup, string>>>(
          (errors, group) => {
            errors[group] = "REPORT_FILTER_OPTION_SOURCE_INVALID";
            return errors;
          },
          {},
        );
        const nextErrors = mergeOptionErrors(
          optionErrorsRef.current,
          groups,
          failedGroups,
        );
        
        console.error("FILTER_OPTION_LOAD_EXCEPTION", JSON.stringify({ 
          error: error instanceof Error ? { message: error.message, stack: error.stack } : error, 
          failedGroups 
        }, null, 2));

        optionErrorsRef.current = nextErrors;
        setOptionErrors(nextErrors);
      }
    } finally {
      if (optionControllerRef.current === controller) optionControllerRef.current = undefined;
      clearController(controller);
      if (generation === optionGenerationRef.current && mountedRef.current) {
        setIsLoadingOptions(false);
      }
    }
  }, [clearController, createController]);

  const updateDraftFilter = React.useCallback((filter: IReportFilter): void => {
    const nextFilter = DRAFT_FILTER_POLICY.prune(
      draftQueryRef.current.filter,
      filter,
      optionsRef.current,
    );
    const nextQuery: IReportQuery = { ...draftQueryRef.current, filter: nextFilter };
    draftQueryRef.current = nextQuery;
    if (mountedRef.current) setDraftQuery(nextQuery);
  }, []);

  const updateDraftDateRange = React.useCallback((dateRange: IReportDateRange): void => {
    const nextQuery: IReportQuery = { ...draftQueryRef.current, dateRange };
    draftQueryRef.current = nextQuery;
    if (mountedRef.current) setDraftQuery(nextQuery);
  }, []);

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
        await rebuildRef.current!();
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
    restoreAfterCancel,
    setState,
  ]);

  const apply = React.useCallback((): Promise<void> =>
    applyQuery(draftQueryRef.current, true), [applyQuery]);

  const restoreAndApply = React.useCallback((query: IReportQuery): Promise<void> =>
    applyQuery(query, false), [applyQuery]);

  const rebuild = React.useCallback(async (): Promise<void> => {
    if (!canLoadData) return;
    if (stateRef.current.state === "calculating" || stateRef.current.state === "loading") return;
    const generation = ++rebuildGenerationRef.current;
    const rebuildQuery = appliedQueryRef.current;
    const isCurrentRebuild = (): boolean => generation === rebuildGenerationRef.current &&
      appliedQueryRef.current === rebuildQuery;
    const previous = stateRef.current;
    const controller = createController();
    rebuildControllerRef.current = controller;
    setState({
      displayedQuery: previous.displayedQuery,
      state: "calculating",
      metrics: previous.metrics,
      dataQuality: previous.dataQuality,
      generatedAt: previous.generatedAt,
      progressLabel: "Đang chuẩn bị tính báo cáo...",
      canCancel: true,
    });
    const request: IReportRebuildRequest = {
      query: rebuildQuery,
      buildOwnerEmail: ownerRef.current,
      signal: controller.signal,
      onProgress: (stage) => {
        if (!controller.signal.aborted && isCurrentRebuild()) {
          setState({
            displayedQuery: previous.displayedQuery,
            state: "calculating",
            metrics: previous.metrics,
            dataQuality: previous.dataQuality,
            generatedAt: previous.generatedAt,
            progressLabel: PROGRESS_LABELS[stage],
            canCancel: true,
          });
        }
      },
    };
    try {
      const result = await servicesRef.current.rebuild.rebuild(request);
      if (!isCurrentRebuild()) return;
      if ("error" in result && result.error === "AbortError") {
        restoreAfterCancel(previous);
      } else {
        applyResult(result, rebuildQuery);
      }
    } catch (error) {
      console.error("[TSS_REPORT_REBUILD_ERROR]", JSON.stringify({
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
        name: error instanceof Error ? error.name : undefined,
        stack: error instanceof Error ? error.stack : undefined,
      }, null, 2));
      if (!isCurrentRebuild()) return;
      if (error instanceof Error && error.name === "AbortError") {
        restoreAfterCancel(previous);
      } else if (previous.metrics) {
        setState({
          displayedQuery: previous.displayedQuery,
          state: "stale",
          metrics: previous.metrics,
          dataQuality: previous.dataQuality,
          generatedAt: previous.generatedAt,
          error: error instanceof Error ? error.message : "Không thể tính báo cáo.",
          canCancel: false,
        });
      } else {
        setState({
          displayedQuery: previous.displayedQuery,
          state: "error",
          error: error instanceof Error ? error.message : "Không thể tính báo cáo.",
          canCancel: false,
        });
      }
    } finally {
      if (rebuildControllerRef.current === controller) rebuildControllerRef.current = undefined;
      clearController(controller);
    }
  }, [applyResult, canLoadData, clearController, createController, restoreAfterCancel, setState]);

  rebuildRef.current = rebuild;

  const retryInitialLoad = React.useCallback(async (
    rebuildOnlyWhenEmpty = false,
  ): Promise<void> => {
    const initialQuery = appliedQueryRef.current;
    const expectedLoadGeneration = loadGenerationRef.current + 1;

    await reload();

    const canAutoRebuild = canLoadData &&
      mountedRef.current &&
      loadGenerationRef.current === expectedLoadGeneration &&
      appliedQueryRef.current === initialQuery &&
      (rebuildOnlyWhenEmpty
        ? stateRef.current.state === "empty"
        : ["ready", "empty", "stale"].indexOf(stateRef.current.state) !== -1);
    if (!canAutoRebuild) {
      if (mountedRef.current && stateRef.current.state === "calculating") {
        initializedReportServices.add(servicesRef.current);
      }
      return;
    }

    await rebuild();
    if (mountedRef.current && ["ready", "stale", "calculating"].indexOf(stateRef.current.state) !== -1) {
      initializedReportServices.add(servicesRef.current);
    }
  }, [canLoadData, rebuild, reload]);

  const cancel = React.useCallback((): void => {
    rebuildControllerRef.current?.abort();
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    if (!canLoadData) {
      void reload();
    } else if (!autoInitializationStartedRef.current) {
      autoInitializationStartedRef.current = true;
      void retryInitialLoad(initializedReportServices.has(servicesRef.current));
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

  return {
    query: appliedQuery,
    draftQuery,
    appliedQuery,
    displayedQuery: state.displayedQuery,
    options,
    optionErrors,
    isApplying,
    isLoadingOptions,
    ...state,
    canRebuild: canLoadData && state.state !== "loading" && state.state !== "calculating",
    canCancel: state.canCancel,
    updateDraftDateRange,
    updateDraftFilter,
    apply,
    restoreAndApply,
    retryOptions,
    retryInitialLoad,
    reload,
    rebuild,
    cancel,
  };
};

export default useReportDashboardVM;
