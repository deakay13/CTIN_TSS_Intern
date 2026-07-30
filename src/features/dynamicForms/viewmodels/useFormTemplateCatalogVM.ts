import * as React from "react";
import type { IFrmFinding } from "../models/frmFinding";
import { hasBlockingFindings } from "../models/frmFinding";
import type {
  IFormTemplateDraftInput,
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
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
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
        "Không thể tải danh sách mẫu biểu mẫu. Vui lòng thử lại.",
      ));
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const normalizedSearch = search.trim().toLowerCase();
  const visibleTemplates = normalizedSearch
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

  const createFamily = React.useCallback(async (
    input: IFormTemplateDraftInput,
  ): Promise<IFormTemplateVersion | undefined> => {
    const findings = service.getCreateFamilyFindings(input);
    setDraftFindings(findings);
    if (hasBlockingFindings(findings)) return undefined;
    setIsSaving(true);
    dismissMutationError();
    try {
      const saved = await service.createNewFamily(input);
      setDraftFindings([]);
      await reload();
      return saved;
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể tạo bản nháp. Kiểm tra thông tin và thử lại.",
      ));
      return undefined;
    } finally {
      setIsSaving(false);
    }
  }, [dismissMutationError, reload, service, showMutationError]);

  return {
    clearDraftFindings: () => setDraftFindings([]),
    createFamily,
    dismissMutationError,
    draftFindings,
    isLoading,
    isSaving,
    loadError,
    mutationError,
    reload,
    search,
    setSearch,
    templates: visibleTemplates,
  };
};
