import * as React from "react";
import type { IFormFieldDefinition } from "../models/formField";
import type { IFormTemplateVersion } from "../models/formTemplate";
import FieldDefinitionService from "../services/FieldDefinitionService";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";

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
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [publishOpen, setPublishOpen] = React.useState(false);

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(undefined);
    try {
      const [loadedTemplate, loadedFields] = await Promise.all([
        lifecycleService.get(templateCode, version),
        fieldService.getFields(templateCode, version),
      ]);
      setTemplate(loadedTemplate);
      setFields(loadedFields);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load the Form Template.");
    } finally {
      setIsLoading(false);
    }
  }, [fieldService, lifecycleService, templateCode, version]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const saveFields = React.useCallback(async (): Promise<void> => {
    setIsSaving(true);
    setError(undefined);
    try {
      setFields(await fieldService.saveFields(templateCode, version, fields));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save fields.");
      throw reason;
    } finally {
      setIsSaving(false);
    }
  }, [fieldService, fields, templateCode, version]);

  const publish = React.useCallback(async (): Promise<void> => {
    setIsSaving(true);
    setError(undefined);
    try {
      await fieldService.saveFields(templateCode, version, fields);
      setTemplate(await lifecycleService.publish(templateCode, version));
      setPublishOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to publish the template.");
    } finally {
      setIsSaving(false);
    }
  }, [fieldService, fields, lifecycleService, templateCode, version]);

  return {
    error,
    fields,
    isLoading,
    isSaving,
    publish,
    publishOpen,
    reload,
    saveFields,
    setFields,
    setPublishOpen,
    template,
  };
};
