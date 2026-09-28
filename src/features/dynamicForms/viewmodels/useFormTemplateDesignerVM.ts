import * as React from "react";
import type { IFormFieldDefinition } from "../models/formField";
import { hasBlockingFindings } from "../models/frmFinding";
import type { IFrmFinding } from "../models/frmFinding";
import type { IFormTemplateVersion } from "../models/formTemplate";
import FieldDefinitionService from "../services/FieldDefinitionService";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";
import FormTemplateDraftPersistenceService from "../services/FormTemplateDraftPersistenceService";
import { useUnsavedChangesGuard } from "@core/hooks";
import { presentFrmError } from "./frmErrorPresenter";
import { useTransientFrmMessage } from "./useTransientFrmMessage";

interface IFrmDesignerSnapshot {
  template?: IFormTemplateVersion;
  fields: readonly IFormFieldDefinition[];
}

const normalizeDisplayOrders = (
  fields: readonly IFormFieldDefinition[],
): readonly IFormFieldDefinition[] => fields.map((field, index) => ({
  ...field,
  displayOrder: index + 1,
}));

export interface IUseFormTemplateDesignerVMOptions {
  templateCode: string;
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
}

export const useFormTemplateDesignerVM = ({
  templateCode,
  fieldService,
  lifecycleService,
}: IUseFormTemplateDesignerVMOptions) => {
  const draftPersistence = React.useMemo(
    () => new FormTemplateDraftPersistenceService(lifecycleService, fieldService),
    [fieldService, lifecycleService],
  );
  const [template, setTemplate] = React.useState<IFormTemplateVersion>();
  const [fields, setFields] = React.useState<readonly IFormFieldDefinition[]>([]);
  const fieldsRef = React.useRef<readonly IFormFieldDefinition[]>([]);
  const [savedSnapshot, setSavedSnapshot] = React.useState<IFrmDesignerSnapshot | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const [publishOpen, setPublishOpen] = React.useState(false);
  const {
    dismissMessage: dismissMutationError,
    message: mutationError,
    showMessage: showMutationError,
  } = useTransientFrmMessage();

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(undefined);
    try {
      const [loadedTemplate, loadedFields] = await Promise.all([
        lifecycleService.getCurrent(templateCode),
        fieldService.getCurrentFields(templateCode),
      ]);
      const normalizedFields = normalizeDisplayOrders(loadedFields);
      setTemplate(loadedTemplate);
      fieldsRef.current = normalizedFields;
      setFields(normalizedFields);
      setSavedSnapshot({ template: loadedTemplate, fields: loadedFields });
    } catch (reason) {
      setLoadError(presentFrmError(
        reason,
        "Không thể tải biểu mẫu. Vui lòng thử lại.",
        "Biểu mẫu",
      ));
    } finally {
      setIsLoading(false);
    }
  }, [fieldService, lifecycleService, templateCode]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const saveFields = React.useCallback(async (): Promise<boolean> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      if (!template) throw new Error("Không tìm thấy biểu mẫu.");
      const saved = await draftPersistence.save(templateCode, template, fieldsRef.current);
      setTemplate(saved.template);
      fieldsRef.current = saved.fields;
      setFields(saved.fields);
      setSavedSnapshot(saved);
      return true;
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể lưu cấu hình trường. Vui lòng thử lại.",
        "Biểu mẫu",
      ));
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [
    dismissMutationError,
    draftPersistence,
    showMutationError,
    templateCode,
    template,
  ]);

  const publish = React.useCallback(async (): Promise<boolean> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      if (!template) throw new Error("Không tìm thấy biểu mẫu.");
      const published = await draftPersistence.publish(templateCode, template, fieldsRef.current);
      fieldsRef.current = published.fields;
      setFields(published.fields);
      setTemplate(published.template);
      setSavedSnapshot(published);
      setPublishOpen(false);
      return true;
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể phát hành biểu mẫu. Bản nháp vẫn được giữ nguyên.",
        "Biểu mẫu",
      ));
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [
    dismissMutationError,
    draftPersistence,
    showMutationError,
    templateCode,
    template,
  ]);

  const reopenAsDraft = React.useCallback(
    async (): Promise<IFormTemplateVersion | undefined> => {
      setIsSaving(true);
      dismissMutationError();
      try {
        const draft = await lifecycleService.reopenAsDraft(templateCode);
        setTemplate(draft);
        setSavedSnapshot({ template: draft, fields: fieldsRef.current });
        return draft;
      } catch (reason) {
        showMutationError(presentFrmError(
          reason,
          "Không thể chuyển biểu mẫu về bản nháp. Vui lòng thử lại.",
          "Biểu mẫu",
        ));
        return undefined;
      } finally {
        setIsSaving(false);
      }
    },
    [
      dismissMutationError,
      lifecycleService,
      showMutationError,
      templateCode,
    ],
  );

  const archive = React.useCallback(async (): Promise<boolean> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      if (!template) throw new Error("Không tìm thấy biểu mẫu.");
      const archivedTemplate = await lifecycleService.archive(templateCode, template.version);
      setTemplate(archivedTemplate);
      setSavedSnapshot({ template: archivedTemplate, fields: fieldsRef.current });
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
  }, [
    dismissMutationError,
    lifecycleService,
    showMutationError,
    template,
    templateCode,
  ]);

  const requestPublish = React.useCallback(async (): Promise<void> => {
    if (!template) {
      showMutationError("Không tìm thấy biểu mẫu.");
      setPublishOpen(false);
      return;
    }
    let findings: readonly IFrmFinding[];
    try {
      findings = await lifecycleService.getPublishFindingsAsync(template, fields);
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể kiểm tra điều kiện phát hành từ SharePoint. Vui lòng thử lại.",
        "Biểu mẫu",
      ));
      setPublishOpen(false);
      return;
    }
    if (hasBlockingFindings(findings)) {
      showMutationError(findings
        .filter((finding) => finding.severity === "blocking")
        .map((finding) => finding.message)
        .join(" "));
      setPublishOpen(false);
      return;
    }
    dismissMutationError();
    setPublishOpen(true);
  }, [
    dismissMutationError,
    fields,
    lifecycleService,
    showMutationError,
    template,
  ]);

  const updateFields = React.useCallback((
    nextFields: readonly IFormFieldDefinition[],
  ): void => {
    dismissMutationError();
    fieldsRef.current = nextFields;
    setFields(nextFields);
  }, [dismissMutationError]);

  const updateTemplate = React.useCallback((
    changes: Partial<IFormTemplateVersion>,
  ): void => {
    dismissMutationError();
    setTemplate((current) => current ? { ...current, ...changes } : current);
  }, [dismissMutationError]);

  const templateFindings = React.useMemo(
    () => template ? lifecycleService.getDraftFindings(template) : [],
    [lifecycleService, template],
  );

  const publishFindings = React.useMemo(
    () => template && typeof lifecycleService?.getPublishFindings === "function"
      ? lifecycleService.getPublishFindings(template, fields)
      : templateFindings,
    [fields, lifecycleService, template, templateFindings],
  );

  const canPublish = React.useMemo(
    () => typeof lifecycleService?.canPublish === "function"
      ? lifecycleService.canPublish(template, fields)
      : false,
    [fields, lifecycleService, template],
  );

  const canStartPublish = React.useMemo(
    () => typeof lifecycleService?.canStartPublish === "function"
      ? lifecycleService.canStartPublish(template)
      : canPublish,
    [canPublish, lifecycleService, template],
  );

  const canArchive = React.useMemo(
    () => typeof lifecycleService?.canArchive === "function"
      ? lifecycleService.canArchive(template)
      : false,
    [lifecycleService, template],
  );

  const canManageTemplates = React.useMemo(
    () => typeof lifecycleService?.canManageTemplate === "function"
      ? lifecycleService.canManageTemplate(template)
      : false,
    [lifecycleService, template],
  );

  const canPublishTemplates = React.useMemo(
    () => typeof lifecycleService?.canPublishTemplates === "function"
      ? lifecycleService.canPublishTemplates()
      : canStartPublish,
    [canStartPublish, lifecycleService],
  );

  const canReopenAsDraft = canManageTemplates;

  const isDirty = useUnsavedChangesGuard(
    { template, fields },
    savedSnapshot,
    !isLoading && !!template,
  );

  return {
    archive,
    canArchive,
    canManageTemplates,
    canPublishTemplates,
    canReopenAsDraft,
    canStartPublish,
    canPublish,
    reopenAsDraft,
    dismissMutationError,
    fields,
    isLoading,
    isDirty,
    isSaving,
    loadError,
    mutationError,
    publish,
    publishFindings,
    publishOpen,
    requestPublish,
    reload,
    saveFields,
    setFields: updateFields,
    setTemplate: updateTemplate,
    setPublishOpen,
    template,
    templateFindings,
  };
};
