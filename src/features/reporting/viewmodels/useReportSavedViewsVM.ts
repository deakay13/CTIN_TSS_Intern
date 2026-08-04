import * as React from "react";

import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type {
  IReportSavedView,
  IReportSavedViewAccess,
  IReportSavedViewDraft,
  ReportType,
} from "../domain/models/ReportSavedView";
import type ReportSavedViewService from "../services/ReportSavedViewService";

export interface IReportSavedViewsServices {
  readonly savedViews: Pick<ReportSavedViewService, "list" | "create" | "update" | "restore">;
}

export interface IReportSavedViewFormDraft {
  readonly viewName: string;
  readonly reportType: ReportType;
  readonly sharedScope?: string;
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
  readonly sharedScopes: readonly string[];
  readonly principalEmail: string;
  beginCreate(): void;
  beginEdit(view: IReportSavedView): void;
  updateDraft(update: Partial<IReportSavedViewFormDraft>): void;
  save(): Promise<void>;
  open(view: IReportSavedView): Promise<void>;
  reload(): Promise<void>;
  cancelEdit(): void;
}

const createDraft = (reportType: ReportType): IReportSavedViewFormDraft => ({
  viewName: "",
  reportType,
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
  if (!(error instanceof Error)) return fallback;
  return SAVED_VIEW_ERROR_MESSAGES[error.message] || fallback;
};

const createAccessLoadKey = (access: IReportSavedViewAccess): string => JSON.stringify([
  access.principalEmail.trim().toLowerCase(),
  access.canShare === true,
  Array.from(new Set(access.visibleSharedScopes)).sort(),
]);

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
  const [draft, setDraft] = React.useState<IReportSavedViewFormDraft>(() => createDraft(reportType));
  const draftRef = React.useRef(draft);
  const [editingView, setEditingView] = React.useState<IReportSavedView>();
  const editingViewRef = React.useRef<IReportSavedView>();
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [listError, setListError] = React.useState<string>();
  const [actionError, setActionError] = React.useState<string>();
  const mountedRef = React.useRef(true);
  const loadControllerRef = React.useRef<AbortController>();
  const loadGenerationRef = React.useRef(0);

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
    const nextDraft = createDraft(reportTypeRef.current);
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
    const nextDraft: IReportSavedViewFormDraft = {
      viewName: view.viewName,
      reportType: view.reportType,
      sharedScope: view.sharedScope,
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
    const nextDraft = createDraft(reportTypeRef.current);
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
    const serviceDraft: IReportSavedViewDraft = { ...currentDraft, query: queryRef.current };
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

  const open = React.useCallback(async (view: IReportSavedView): Promise<void> => {
    if (mountedRef.current) setActionError(undefined);
    try {
      const restored = servicesRef.current.savedViews.restore(view, optionsRef.current);
      onRestoreRef.current(restored);
    } catch (restoreError) {
      if (mountedRef.current) {
        setActionError(safeErrorMessage(
          restoreError,
          "Không thể mở bộ lọc đã lưu. Vui lòng thử lại.",
        ));
      }
    }
  }, []);

  const accessLoadKey = createAccessLoadKey(access);
  const savedViewsService = services.savedViews;

  React.useLayoutEffect(() => {
    mountedRef.current = true;
    invalidateSave();
    const nextDraft = createDraft(reportTypeRef.current);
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

  return {
    state,
    isSaving,
    views,
    draft,
    editingView,
    isFormOpen,
    error: actionError || listError,
    canShare: access.canShare,
    sharedScopes: access.canShare
      ? Array.from(new Set(access.visibleSharedScopes)).sort()
      : [],
    principalEmail: access.principalEmail,
    beginCreate,
    beginEdit,
    updateDraft,
    save,
    open,
    reload,
    cancelEdit,
  };
};

export default useReportSavedViewsVM;
