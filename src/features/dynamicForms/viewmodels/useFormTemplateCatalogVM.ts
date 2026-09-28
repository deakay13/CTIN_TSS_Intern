import * as React from "react";
import type { IFrmFinding } from "../models/frmFinding";
import { hasBlockingFindings } from "../models/frmFinding";
import type {
  IFormTemplateDraftInput,
  IFormTemplateRevision,
  IFormTemplateVersion,
} from "../models/formTemplate";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";
import { presentFrmError } from "./frmErrorPresenter";
import { useTransientFrmMessage } from "./useTransientFrmMessage";

export interface IUseFormTemplateCatalogVMOptions {
  service: FormTemplateLifecycleService;
}

export const useFormTemplateCatalogVM = ({
  service,
}: IUseFormTemplateCatalogVMOptions) => {
  const [templates, setTemplates] = React.useState<readonly IFormTemplateVersion[]>([]);
  const [search, setSearch] = React.useState("");
  const [pageIndex, setPageIndex] = React.useState(1);
  const [pageSize, setPageSizeState] = React.useState(10);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [history, setHistory] = React.useState<readonly IFormTemplateRevision[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = React.useState(false);
  const [historyError, setHistoryError] = React.useState<string>();
  const historyAbortRef = React.useRef<AbortController>();
  const [loadError, setLoadError] = React.useState<string>();
  const [draftFindings, setDraftFindings] =
    React.useState<readonly IFrmFinding[]>([]);
  const {
    dismissMessage: dismissMutationError,
    message: mutationError,
    showMessage: showMutationError,
  } = useTransientFrmMessage();

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(undefined);
    try {
      setTemplates(await service.list());
    } catch (reason) {
      setLoadError(presentFrmError(
        reason,
        "Không thể tải danh sách biểu mẫu. Vui lòng thử lại.",
        "Biểu mẫu",
      ));
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  React.useEffect(() => () => historyAbortRef.current?.abort(), []);

  const loadHistory = React.useCallback(async (itemId: number): Promise<void> => {
    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;
    setIsHistoryLoading(true);
    setHistoryError(undefined);
    setHistory([]);
    try {
      setHistory(await service.listVersions(itemId, controller.signal));
    } catch (reason) {
      if (controller.signal.aborted) return;
      setHistoryError(presentFrmError(
        reason,
        "Không thể tải lịch sử biểu mẫu. Vui lòng thử lại.",
        "Biểu mẫu",
      ));
    } finally {
      if (!controller.signal.aborted) setIsHistoryLoading(false);
    }
  }, [service]);

  const handleSearchChange = (newSearch: string): void => {
    setSearch(newSearch);
    setPageIndex(1);
  };

  const handlePageSizeChange = (newSize: number): void => {
    setPageSizeState(newSize);
    setPageIndex(1);
  };

  const normalizedSearch = search.trim().toLowerCase();
  const filteredTemplates = normalizedSearch
    ? templates.filter((template) =>
      [
        template.templateCode,
        template.name,
        template.action,
        template.scope.type,
        template.scope.valueKey || "",
        template.status,
      ].some((value) => value.toLowerCase().includes(normalizedSearch)))
    : templates;

  const totalItems = filteredTemplates.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;

  const validPageIndex = Math.min(Math.max(1, pageIndex), totalPages);

  const paginatedTemplates = filteredTemplates.slice(
    (validPageIndex - 1) * pageSize,
    validPageIndex * pageSize,
  );

  const canManageTemplates = service.canManageTemplates();
  const canPublishTemplates = service.canPublishTemplates();
  const canEditTemplate = React.useCallback(
    (template: IFormTemplateVersion): boolean => service.canManageTemplate(template),
    [service],
  );
  const canArchiveTemplate = React.useCallback(
    (template: IFormTemplateVersion): boolean => service.canArchive(template),
    [service],
  );

  const createFamily = React.useCallback(async (
    input: IFormTemplateDraftInput,
  ): Promise<IFormTemplateVersion | undefined> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      const findings = await service.getCreateFamilyFindingsAsync(input);
      setDraftFindings(findings);
      if (hasBlockingFindings(findings)) return undefined;
      const saved = await service.createNewFamily(input);
      setDraftFindings([]);
      await reload();
      return saved;
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể tạo bản nháp. Kiểm tra thông tin và thử lại.",
        "Biểu mẫu",
      ));
      return undefined;
    } finally {
      setIsSaving(false);
    }
  }, [dismissMutationError, reload, service, showMutationError]);

  const archiveTemplate = React.useCallback(async (
    template: IFormTemplateVersion,
  ): Promise<boolean> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      await service.archive(template.templateCode, template.version);
      await reload();
      return true;
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể lưu trữ biểu mẫu. Vui lòng thử lại.",
        "Biểu mẫu",
      ));
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [dismissMutationError, reload, service, showMutationError]);

  const reopenAsDraft = React.useCallback(async (
    templateCode: string,
  ): Promise<IFormTemplateVersion | undefined> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      const draft = await service.reopenAsDraft(templateCode);
      await reload();
      return draft;
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể chuyển biểu mẫu về bản nháp.",
        "Biểu mẫu",
      ));
      return undefined;
    } finally {
      setIsSaving(false);
    }
  }, [dismissMutationError, reload, service, showMutationError]);

  return {
    archiveTemplate,
    canArchiveTemplate,
    canEditTemplate,
    canManageTemplates,
    canPublishTemplates,
    clearDraftFindings: () => setDraftFindings([]),
    createFamily,
    reopenAsDraft,
    dismissMutationError,
    draftFindings,
    isLoading,
    history,
    historyError,
    isHistoryLoading,
    isSaving,
    loadError,
    loadHistory,
    mutationError,
    pageIndex: validPageIndex,
    pageSize,
    reload,
    search,
    setPageIndex,
    setPageSize: handlePageSizeChange,
    setSearch: handleSearchChange,
    templates: paginatedTemplates,
    totalItems,
    totalPages,
  };
};
