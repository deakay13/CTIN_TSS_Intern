import * as React from "react";
import type { IFormTemplateVersion } from "../models/formTemplate";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";

export interface IUseFormTemplateCatalogVMOptions {
  service: FormTemplateLifecycleService;
}

export const useFormTemplateCatalogVM = ({
  service,
}: IUseFormTemplateCatalogVMOptions) => {
  const [templates, setTemplates] = React.useState<readonly IFormTemplateVersion[]>([]);
  const [search, setSearch] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(undefined);
    try {
      setTemplates(await service.list());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tải danh sách mẫu biểu mẫu.");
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

  return {
    error,
    isLoading,
    reload,
    search,
    setSearch,
    templates: visibleTemplates,
  };
};
