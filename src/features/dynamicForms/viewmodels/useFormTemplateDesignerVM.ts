import * as React from "react";
import type { IFormFieldDefinition } from "../models/formField";
import { hasBlockingFindings } from "../models/frmFinding";
import type { IFrmFinding } from "../models/frmFinding";
import type { IFormTemplateVersion } from "../models/formTemplate";
import FieldDefinitionService from "../services/FieldDefinitionService";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";
import { presentFrmError } from "./frmErrorPresenter";
import { useTransientFrmMessage } from "./useTransientFrmMessage";

export interface IUseFormTemplateDesignerVMOptions {
  templateCode: string;
  version: number;
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
}

export const useFormTemplateDesignerVM = ({
  templateCode,
  version,
  fieldService,
  lifecycleService,
}: IUseFormTemplateDesignerVMOptions) => {
  const [template, setTemplate] = React.useState<IFormTemplateVersion>();
  const [fields, setFields] = React.useState<readonly IFormFieldDefinition[]>([]);
  const fieldsRef = React.useRef<readonly IFormFieldDefinition[]>([]);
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
        lifecycleService.get(templateCode, version),
        fieldService.getFields(templateCode, version),
      ]);
      setTemplate(loadedTemplate);
      fieldsRef.current = loadedFields;
      setFields(loadedFields);
    } catch (reason) {
      setLoadError(presentFrmError(
        reason,
        "Không thể tải mẫu biểu mẫu. Vui lòng thử lại.",
      ));
    } finally {
      setIsLoading(false);
    }
  }, [fieldService, lifecycleService, templateCode, version]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const saveFields = React.useCallback(async (): Promise<void> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      if (!template) throw new Error("Không tìm thấy mẫu biểu mẫu.");
      setTemplate(await lifecycleService.updateExistingDraft(template));
      const savedFields = await fieldService.saveFields(
        templateCode,
        version,
        fieldsRef.current,
      );
      fieldsRef.current = savedFields;
      setFields(savedFields);
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể lưu cấu hình trường. Vui lòng thử lại.",
      ));
    } finally {
      setIsSaving(false);
    }
  }, [
    dismissMutationError,
    fieldService,
    lifecycleService,
    showMutationError,
    templateCode,
    template,
    version,
  ]);

  const publish = React.useCallback(async (): Promise<void> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      if (!template) throw new Error("Không tìm thấy mẫu biểu mẫu.");
      await lifecycleService.updateExistingDraft(template);
      const savedFields = await fieldService.saveFields(
        templateCode,
        version,
        fieldsRef.current,
      );
      fieldsRef.current = savedFields;
      setFields(savedFields);
      setTemplate(await lifecycleService.publish(templateCode, version));
      setPublishOpen(false);
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể phát hành mẫu. Bản nháp vẫn được giữ nguyên.",
      ));
    } finally {
      setIsSaving(false);
    }
  }, [
    dismissMutationError,
    fieldService,
    lifecycleService,
    showMutationError,
    templateCode,
    template,
    version,
  ]);

  const createNextDraft = React.useCallback(
    async (): Promise<IFormTemplateVersion | undefined> => {
      setIsSaving(true);
      dismissMutationError();
      try {
        return await lifecycleService.createNextDraft(templateCode);
      } catch (reason) {
        showMutationError(presentFrmError(
          reason,
          "Không thể tạo phiên bản nháp mới. Vui lòng thử lại.",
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

  const archive = React.useCallback(async (): Promise<void> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      if (!template) throw new Error("Không tìm thấy mẫu biểu mẫu.");
      setTemplate(await lifecycleService.archive(templateCode, version));
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể lưu trữ mẫu biểu mẫu. Vui lòng thử lại.",
      ));
    } finally {
      setIsSaving(false);
    }
  }, [
    dismissMutationError,
    lifecycleService,
    showMutationError,
    template,
    templateCode,
    version,
  ]);

  const requestPublish = React.useCallback(async (): Promise<void> => {
    if (!template) {
      showMutationError("Không tìm thấy mẫu biểu mẫu.");
      setPublishOpen(false);
      return;
    }
    let findings: readonly IFrmFinding[];
    try {
      findings = await lifecycleService.getPublishFindingsAsync(template, fields);
    } catch (reason) {
      showMutationError(presentFrmError(reason, "Không thể kiểm tra điều kiện Publish từ SharePoint. Vui lòng thử lại."));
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

  const canPublish = React.useMemo(
    () => typeof lifecycleService?.canPublish === "function"
      ? lifecycleService.canPublish(template, fields)
      : false,
    [fields, lifecycleService, template],
  );

  const canArchive = React.useMemo(
    () => typeof lifecycleService?.canArchive === "function"
      ? lifecycleService.canArchive(template)
      : false,
    [lifecycleService, template],
  );

  return {
    archive,
    canArchive,
    canCreateNextDraft: lifecycleService.canCreateIndependentVersions,
    canPublish,
    createNextDraft,
    dismissMutationError,
    fields,
    isLoading,
    isSaving,
    loadError,
    mutationError,
    publish,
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
