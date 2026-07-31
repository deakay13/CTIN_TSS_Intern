import * as React from "react";
import {
  DEFAULT_EMAIL_TEMPLATE_PRIORITY,
  getEmailTemplateIdentity,
  getEmailTemplateVersionKey,
  isSameEmailTemplateSeries,
  type EmailTemplateType,
  type EmailVariableValues,
  type IEmailTemplateVersion,
} from "../models/emailTemplate";
import EmailTemplateService from "../services/EmailTemplateService";
import TemplatePreviewService, {
  type IEmailTemplatePreview,
} from "../services/TemplatePreviewService";
import { presentFrmError } from "./frmErrorPresenter";
import { useTransientFrmMessage } from "./useTransientFrmMessage";

export interface IUseEmailTemplateVMOptions {
  service: EmailTemplateService;
  previewService: TemplatePreviewService;
  sampleValues: EmailVariableValues;
}

export const useEmailTemplateVM = ({
  service,
  previewService,
  sampleValues,
}: IUseEmailTemplateVMOptions) => {
  const [templates, setTemplates] =
    React.useState<readonly IEmailTemplateVersion[]>([]);
  const [selected, setSelected] = React.useState<IEmailTemplateVersion>();
  const [preview, setPreview] = React.useState<IEmailTemplatePreview>();
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const {
    dismissMessage: dismissMutationError,
    message: mutationError,
    showMessage: showMutationError,
  } = useTransientFrmMessage();

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(undefined);
    try {
      const loaded = await service.list();
      setTemplates(loaded);
      setSelected((current) =>
        current
          ? loaded.find((item) =>
            getEmailTemplateVersionKey(item) ===
              getEmailTemplateVersionKey(current))
          : loaded[0],
      );
    } catch (reason) {
      setLoadError(presentFrmError(
        reason,
        "Không thể tải danh sách mẫu email. Vui lòng thử lại.",
      ));
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  React.useEffect(() => {
    setPreview(undefined);
  }, [sampleValues]);

  const updateSelected = React.useCallback((
    changes: Partial<IEmailTemplateVersion>,
  ): void => {
    setSelected((current) => current ? { ...current, ...changes } : current);
    setPreview(undefined);
    dismissMutationError();
  }, [dismissMutationError]);

  const previewSelected = React.useCallback((): IEmailTemplatePreview | undefined => {
    if (selected) {
      const result = previewService.previewEmail(selected, sampleValues);
      setPreview(result);
      return result;
    }
    return undefined;
  }, [previewService, sampleValues, selected]);

  const runMutation = React.useCallback(async (
    mutation: () => Promise<IEmailTemplateVersion>,
  ): Promise<IEmailTemplateVersion | undefined> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      const saved = await mutation();
      setTemplates(await service.list());
      setSelected(saved);
      setPreview(undefined);
      return saved;
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể cập nhật mẫu email. Vui lòng thử lại.",
      ));
      return undefined;
    } finally {
      setIsSaving(false);
    }
  }, [dismissMutationError, service, showMutationError]);

  const save = React.useCallback(async (): Promise<void> => {
    if (selected) {
      await runMutation(() => service.saveDraft(selected));
    }
  }, [runMutation, selected, service]);

  const createNextDraft = React.useCallback(async (): Promise<void> => {
    if (selected) {
      await runMutation(() => service.createNextDraft({
        templateType: selected.templateType,
        scope: selected.scope,
      }));
    }
  }, [runMutation, selected, service]);

  const startDraft = React.useCallback(async (
    templateType: EmailTemplateType,
  ): Promise<void> => {
    dismissMutationError();
    setPreview(undefined);
    const identity = {
      templateType,
      scope: { type: "Default" as const },
    };
    const versions = templates.filter((template) =>
      isSameEmailTemplateSeries(template, identity));
    const existingDraft = versions.find((template) => template.status === "Draft");
    if (existingDraft) {
      setSelected(existingDraft);
      return;
    }
    if (versions.length > 0) {
      await runMutation(() => service.createNextDraft(identity));
      return;
    }
    setSelected({
      templateType,
      version: 1,
      status: "Draft",
      scope: { type: "Default" },
      priority: DEFAULT_EMAIL_TEMPLATE_PRIORITY,
      subject: "",
      body: "",
    });
  }, [dismissMutationError, runMutation, service, templates]);

  const publish = React.useCallback(async (): Promise<boolean> => {
    if (selected) {
      return !!await runMutation(() =>
        service.publish(getEmailTemplateIdentity(selected)));
    }
    return false;
  }, [runMutation, selected, service]);

  const canPublish = React.useMemo(
    () => typeof service?.canPublish === "function"
      ? service.canPublish(selected)
      : false,
    [selected, service],
  );

  return {
    canPublish,
    createNextDraft,
    dismissMutationError,
    isLoading,
    isSaving,
    loadError,
    mutationError,
    preview,
    previewSelected,
    publish,
    reload,
    save,
    selected,
    setSelected,
    startDraft,
    templates,
    updateSelected,
  };
};
