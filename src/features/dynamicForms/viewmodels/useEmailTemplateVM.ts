import * as React from "react";
import type {
  EmailVariableValues,
  IEmailTemplateVersion,
} from "../models/emailTemplate";
import EmailTemplateService from "../services/EmailTemplateService";
import TemplatePreviewService, {
  type IEmailTemplatePreview,
} from "../services/TemplatePreviewService";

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
  const [error, setError] = React.useState<string>();

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(undefined);
    try {
      const loaded = await service.list();
      setTemplates(loaded);
      setSelected((current) =>
        loaded.find((item) =>
          item.templateType === current?.templateType &&
          item.version === current.version,
        ) || loaded[0],
      );
    } catch (reason) {
      setError(reason instanceof Error
        ? reason.message
        : "Unable to load Email Templates.");
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const updateSelected = React.useCallback((
    changes: Partial<IEmailTemplateVersion>,
  ): void => {
    setSelected((current) => current ? { ...current, ...changes } : current);
  }, []);

  const previewSelected = React.useCallback((): void => {
    if (selected) {
      setPreview(previewService.previewEmail(selected, sampleValues));
    }
  }, [previewService, sampleValues, selected]);

  const runMutation = React.useCallback(async (
    mutation: () => Promise<IEmailTemplateVersion>,
  ): Promise<void> => {
    setIsSaving(true);
    setError(undefined);
    try {
      const saved = await mutation();
      setTemplates(await service.list());
      setSelected(saved);
      setPreview(undefined);
    } catch (reason) {
      setError(reason instanceof Error
        ? reason.message
        : "Unable to update Email Template.");
    } finally {
      setIsSaving(false);
    }
  }, [service]);

  const save = React.useCallback(async (): Promise<void> => {
    if (selected) {
      await runMutation(() => service.saveDraft(selected));
    }
  }, [runMutation, selected, service]);

  const createNextDraft = React.useCallback(async (): Promise<void> => {
    if (selected) {
      await runMutation(() => service.createNextDraft(selected.templateType));
    }
  }, [runMutation, selected, service]);

  const publish = React.useCallback(async (): Promise<void> => {
    if (selected) {
      await runMutation(() =>
        service.publish(selected.templateType, selected.version));
    }
  }, [runMutation, selected, service]);

  return {
    createNextDraft,
    error,
    isLoading,
    isSaving,
    preview,
    previewSelected,
    publish,
    reload,
    save,
    selected,
    setSelected,
    templates,
    updateSelected,
  };
};
