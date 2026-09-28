import * as React from "react";

import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type {
  IReportSavedView,
  IReportSavedViewAccess,
  IReportSavedViewDraft,
  IReportSavedViewShareOption,
  ReportType,
} from "../domain/models/ReportSavedView";
import type ReportSavedViewService from "../services/ReportSavedViewService";
import { formatSupportDataAccessMessage, isSupportDataAccessError } from "@features/supportCore";

export interface IReportSavedViewsServices {
  readonly savedViews: Pick<ReportSavedViewService, "list" | "create" | "update" | "restore" | "delete">;
}

export interface IReportSavedViewFormDraft {
  readonly viewName: string;
  readonly reportType: ReportType;
  readonly sharedScope?: string;
  readonly query: IReportQuery;
}

export interface IUseReportSavedViewsVMOptions {
  readonly services: IReportSavedViewsServices;
  readonly access: IReportSavedViewAccess;
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  onRestore(query: IReportQuery): void;
  readonly reportType?: ReportType;
}

export interface IReportSavedViewsVM {
  readonly state: "loading" | "ready" | "empty" | "error";
  readonly isSaving: boolean;
  readonly views: readonly IReportSavedView[];
  readonly draft: IReportSavedViewFormDraft;
  readonly editingView?: IReportSavedView;
  readonly isFormOpen: boolean;
  readonly error?: string;
  readonly canShare: boolean;
  readonly sharedScopeOptions: readonly IReportSavedViewShareOption[];
  readonly principalEmail: string;
  readonly options: IReportFilterOptionSnapshot;
  beginCreate(): void;
  beginEdit(view: IReportSavedView): void;
  updateDraft(update: Partial<IReportSavedViewFormDraft>): void;
  save(): Promise<void>;
  open(view: IReportSavedView): void;
  applyView(view: IReportSavedView): void;
  reload(): Promise<void>;
  cancelEdit(): void;
  deleteView(view: IReportSavedView): Promise<void>;
  readonly viewSummary: IReportSavedView | null;
  closeViewSummary(): void;
}

const createDraft = (reportType: ReportType, query: IReportQuery): IReportSavedViewFormDraft => ({
  viewName: "",
  reportType,
  query,
});

const SAVED_VIEW_ERROR_MESSAGES: Readonly<Record<string, string>> = Object.freeze({
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  INVALID_SAVED_VIEW: "Bộ lọc đã lưu không hợp lệ.",
  SAVED_VIEW_NAME_EXISTS: "Tên bộ lọc đã tồn tại.",
  SAVED_VIEW_READ_FAILED: "Không thể tải bộ lọc đã lưu. Vui lòng thử lại.",
  SAVED_VIEW_WRITE_FAILED: "Không thể lưu bộ lọc. Vui lòng thử lại.",
  SAVED_VIEW_CONFLICT: "Bộ lọc đã thay đổi. Vui lòng tải lại và thử lại.",
  SAVED_VIEW_NOT_FOUND: "Không tìm thấy bộ lọc đã lưu.",
});

const safeErrorMessage = (error: unknown, fallback: string): string => {
  if (isSupportDataAccessError(error)) return formatSupportDataAccessMessage("Tổng quan & Báo cáo");
  if (!(error instanceof Error)) return fallback;
  return SAVED_VIEW_ERROR_MESSAGES[error.message] || fallback;
};

const createFallbackSharedScopeOption = (token: string): IReportSavedViewShareOption => {
  try {
    const parts = token.split(":");
    if (parts.length === 5 && parts[0] === "rep" && parts[1] === "v1") {
      const permissionSetCode = parts[2];
      const scopeType = parts[3];
      let scopeText = scopeType;
      switch (scopeType) {
        case "All": scopeText = "Toàn hệ thống"; break;
        case "Region": scopeText = "Khu vực"; break;
        case "Customer": scopeText = "Khách hàng"; break;
        case "Project": scopeText = "Dự án"; break;
        case "Team": scopeText = "Đội HTKT"; break;
        case "Own": scopeText = "Ticket do tôi tạo"; break;
        case "Assigned": scopeText = "Ticket được giao cho tôi"; break;
        case "Participating": scopeText = "Ticket tôi tham gia"; break;
      }
      return {
        key: token,
        text: `${scopeText} · Tập quyền ${permissionSetCode}`,
      };
    }
  } catch (e) {
    // ignore
  }
  return {
    key: token,
    text: "Phạm vi chia sẻ hiện có",
  };
};

const createAccessLoadKey = (access: IReportSavedViewAccess): string => {
  const normalizedVisibleSharedScopes = Array.from(new Set(access.visibleSharedScopes)).sort();
  const normalizedOptions = (access.sharedScopeOptions || [])
    .map(opt => [opt.key, opt.text])
    .sort((a, b) => a[0].localeCompare(b[0]));
  
  return JSON.stringify([
    access.principalEmail.trim().toLowerCase(),
    access.canShare === true,
    normalizedVisibleSharedScopes,
    normalizedOptions,
  ]);
};

export const useReportSavedViewsVM = ({
  services,
  access,
  query,
  options,
  onRestore,
  reportType = "Dashboard",
}: IUseReportSavedViewsVMOptions): IReportSavedViewsVM => {
  const servicesRef = React.useRef(services);
  const accessRef = React.useRef(access);
  const queryRef = React.useRef(query);
  const optionsRef = React.useRef(options);
  const onRestoreRef = React.useRef(onRestore);
  const reportTypeRef = React.useRef(reportType);
  servicesRef.current = services;
  accessRef.current = access;
  queryRef.current = query;
  optionsRef.current = options;
  onRestoreRef.current = onRestore;
  reportTypeRef.current = reportType;

  const [state, setState] = React.useState<IReportSavedViewsVM["state"]>("loading");
  const [isSaving, setIsSaving] = React.useState(false);
  const savingRef = React.useRef(false);
  const saveControllerRef = React.useRef<AbortController>();
  const saveGenerationRef = React.useRef(0);
  const [views, setViews] = React.useState<readonly IReportSavedView[]>([]);
  const [draft, setDraft] = React.useState<IReportSavedViewFormDraft>(() => createDraft(reportType, query));
  const draftRef = React.useRef(draft);
  const [editingView, setEditingView] = React.useState<IReportSavedView>();
  const editingViewRef = React.useRef<IReportSavedView>();
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [listError, setListError] = React.useState<string>();
  const [actionError, setActionError] = React.useState<string>();
  const mountedRef = React.useRef(true);
  const loadControllerRef = React.useRef<AbortController>();
  const loadGenerationRef = React.useRef(0);
  const [viewSummary, setViewSummary] = React.useState<IReportSavedView | null>(null);

  const closeViewSummary = React.useCallback(() => {
    if (mountedRef.current) setViewSummary(null);
  }, []);

  const publishState = React.useCallback((next: IReportSavedViewsVM["state"], nextError?: string): void => {
    if (mountedRef.current) {
      setState(next);
      setListError(nextError);
    }
  }, []);

  const publishSaving = React.useCallback((next: boolean): void => {
    savingRef.current = next;
    if (mountedRef.current) setIsSaving(next);
  }, []);

  const invalidateSave = React.useCallback((): void => {
    saveGenerationRef.current += 1;
    saveControllerRef.current?.abort();
    saveControllerRef.current = undefined;
    savingRef.current = false;
  }, []);

  const reload = React.useCallback(async (): Promise<void> => {
    const generation = ++loadGenerationRef.current;
    loadControllerRef.current?.abort();
    const controller = new AbortController();
    loadControllerRef.current = controller;
    publishState("loading");
    try {
      const nextViews = await servicesRef.current.savedViews.list(accessRef.current, controller.signal);
      if (generation !== loadGenerationRef.current || controller.signal.aborted) return;
      if (mountedRef.current) setViews(nextViews);
      publishState(nextViews.length === 0 ? "empty" : "ready");
    } catch (loadError) {
      if (generation === loadGenerationRef.current &&
        !(loadError instanceof Error && loadError.name === "AbortError")) {
        publishState("error", safeErrorMessage(
          loadError,
          "Không thể tải bộ lọc đã lưu. Vui lòng thử lại.",
        ));
      }
    } finally {
      if (loadControllerRef.current === controller) loadControllerRef.current = undefined;
    }
  }, [publishState]);

  const beginCreate = React.useCallback((): void => {
    const nextDraft = createDraft(reportTypeRef.current, queryRef.current);
    draftRef.current = nextDraft;
    editingViewRef.current = undefined;
    if (mountedRef.current) {
      setDraft(nextDraft);
      setEditingView(undefined);
      setIsFormOpen(true);
      setActionError(undefined);
    }
  }, []);

  const beginEdit = React.useCallback((view: IReportSavedView): void => {
    if (view.ownerEmail.trim().toLowerCase() !== accessRef.current.principalEmail.trim().toLowerCase()) return;
    let parsedQuery: IReportQuery = queryRef.current;
    try {
      const raw = JSON.parse(view.filterJson);
      if (raw && typeof raw === "object") {
        parsedQuery = {
          dateRange: raw.dateRange || queryRef.current.dateRange,
          filter: raw.filter || queryRef.current.filter,
        };
      }
    } catch {
      parsedQuery = queryRef.current;
    }
    const nextDraft: IReportSavedViewFormDraft = {
      viewName: view.viewName,
      reportType: view.reportType,
      sharedScope: view.sharedScope,
      query: parsedQuery,
    };
    draftRef.current = nextDraft;
    editingViewRef.current = view;
    if (mountedRef.current) {
      setDraft(nextDraft);
      setEditingView(view);
      setIsFormOpen(true);
      setActionError(undefined);
    }
  }, []);

  const updateDraft = React.useCallback((update: Partial<IReportSavedViewFormDraft>): void => {
    const nextDraft = { ...draftRef.current, ...update };
    draftRef.current = nextDraft;
    if (mountedRef.current) setDraft(nextDraft);
  }, []);

  const cancelEdit = React.useCallback((): void => {
    editingViewRef.current = undefined;
    const nextDraft = createDraft(reportTypeRef.current, queryRef.current);
    draftRef.current = nextDraft;
    if (mountedRef.current) {
      setEditingView(undefined);
      setDraft(nextDraft);
      setIsFormOpen(false);
      setActionError(undefined);
    }
  }, []);

  const save = React.useCallback(async (): Promise<void> => {
    if (savingRef.current) return;
    const generation = ++saveGenerationRef.current;
    const controller = new AbortController();
    saveControllerRef.current = controller;
    const isCurrentSave = (): boolean => generation === saveGenerationRef.current &&
      !controller.signal.aborted;
    const currentDraft = draftRef.current;
    const currentEditingView = editingViewRef.current;
    const currentAccess = accessRef.current;
    const currentService = servicesRef.current.savedViews;
    const serviceDraft: IReportSavedViewDraft = {
      viewName: currentDraft.viewName,
      reportType: currentDraft.reportType,
      sharedScope: currentDraft.sharedScope,
      query: currentDraft.query,
    };
    publishSaving(true);
    if (mountedRef.current) setActionError(undefined);
    try {
      if (currentEditingView) {
        await currentService.update(currentAccess, currentEditingView, serviceDraft, controller.signal);
      } else {
        await currentService.create(currentAccess, serviceDraft, controller.signal);
      }
      if (!mountedRef.current || !isCurrentSave()) return;
      cancelEdit();
      await reload();
    } catch (saveError) {
      if (isCurrentSave() &&
        !(saveError instanceof Error && saveError.name === "AbortError") && mountedRef.current) {
        setActionError(safeErrorMessage(saveError, "Không thể lưu bộ lọc. Vui lòng thử lại."));
      }
    } finally {
      if (generation === saveGenerationRef.current) {
        if (saveControllerRef.current === controller) saveControllerRef.current = undefined;
        publishSaving(false);
      }
    }
  }, [cancelEdit, publishSaving, reload]);

  const open = React.useCallback((view: IReportSavedView): void => {
    if (mountedRef.current) {
      setActionError(undefined);
      setViewSummary(view);
    }
  }, []);

  const applyView = React.useCallback((view: IReportSavedView): void => {
    if (mountedRef.current) setActionError(undefined);

    try {
      const restored = servicesRef.current.savedViews.restore(view, optionsRef.current);

      onRestoreRef.current(restored);
      if (mountedRef.current) setViewSummary(null);
    } catch (restoreError) {
      console.error("[TSS_SAVED_VIEW_APPLY_ERROR]", JSON.stringify({
        viewId: view.id,
        viewName: view.viewName,
        error: restoreError instanceof Error ? { message: restoreError.message, stack: restoreError.stack } : String(restoreError),
      }, null, 2));
      if (mountedRef.current) {
        setActionError(safeErrorMessage(
          restoreError,
          "Không thể áp dụng bộ lọc đã lưu. Vui lòng thử lại.",
        ));
      }
    }
  }, []);

  const deleteView = React.useCallback(async (view: IReportSavedView): Promise<void> => {
    if (isSaving || !servicesRef.current?.savedViews?.delete) return;
    if (mountedRef.current) {
      setIsSaving(true);
      setActionError(undefined);
    }
    try {
      await servicesRef.current.savedViews.delete(accessRef.current, view);
      if (!mountedRef.current) return;
      setViews((prev) => {
        const next = prev.filter((v) => v.id !== view.id);
        if (next.length === 0) setState("empty");
        return next;
      });
    } catch (err) {
      if (mountedRef.current) {
        setActionError(safeErrorMessage(err, "Không thể xóa bộ lọc đã lưu. Vui lòng thử lại."));
      }
    } finally {
      if (mountedRef.current) {
        setIsSaving(false);
      }
    }
  }, [isSaving]);

  const accessLoadKey = createAccessLoadKey(access);
  const savedViewsService = services.savedViews;

  React.useLayoutEffect(() => {
    mountedRef.current = true;
    invalidateSave();
    const nextDraft = createDraft(reportTypeRef.current, queryRef.current);
    draftRef.current = nextDraft;
    editingViewRef.current = undefined;
    setIsSaving(false);
    setActionError(undefined);
    setEditingView(undefined);
    setIsFormOpen(false);
    setDraft(nextDraft);
    setViews([]);
    setListError(undefined);
    setState("loading");
    void reload();
    return () => {
      mountedRef.current = false;
      loadGenerationRef.current += 1;
      loadControllerRef.current?.abort();
      invalidateSave();
    };
  }, [accessLoadKey, invalidateSave, reload, savedViewsService]);

  const resolvedSharedScopeOptions = React.useMemo(() => {
    if (!access.canShare) return [];
    
    const existingOptions = new Map(
      (access.sharedScopeOptions || []).map(opt => [opt.key, opt])
    );
    
    const resolved = access.visibleSharedScopes.map(token => {
      return existingOptions.get(token) || createFallbackSharedScopeOption(token);
    });
    
    const uniqueResolved = new Map<string, IReportSavedViewShareOption>();
    resolved.forEach(opt => {
      if (!uniqueResolved.has(opt.key)) {
        uniqueResolved.set(opt.key, opt);
      }
    });
    
    return Array.from(uniqueResolved.values()).sort(
      (a, b) => a.text.localeCompare(b.text, "vi") || a.key.localeCompare(b.key)
    );
  }, [access.canShare, access.visibleSharedScopes, access.sharedScopeOptions]);

  return {
    state,
    isSaving,
    views,
    draft,
    editingView,
    isFormOpen,
    error: actionError || listError,
    canShare: access.canShare,
    sharedScopeOptions: resolvedSharedScopeOptions,
    principalEmail: access.principalEmail,
    options: optionsRef.current,
    beginCreate,
    beginEdit,
    updateDraft,
    save,
    open,
    applyView,
    reload,
    cancelEdit,
    deleteView,
    viewSummary,
    closeViewSummary,
  };
};

export default useReportSavedViewsVM;
