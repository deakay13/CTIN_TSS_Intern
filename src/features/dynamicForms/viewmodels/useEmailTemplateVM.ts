import * as React from "react";
import {
  DEFAULT_EMAIL_TEMPLATE_PRIORITY,
  getEmailTemplateKey,
  type EmailTemplateType,
  type EmailVariableValues,
  type IEmailTemplate,
} from "../models/emailTemplate";
import type { IFormTemplateScope } from "../models/formTemplate";
import type { IFrmFinding } from "../models/frmFinding";
import { hasBlockingFindings } from "../models/frmFinding";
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

const getEditableTemplateSignature = (
  template?: IEmailTemplate,
): string | undefined => template
  ? JSON.stringify({
    id: template.id,
    name: template.name,
    templateType: template.templateType,
    status: template.status,
    scopeType: template.scope.type,
    scopeValueKey: template.scope.valueKey || "",
    priority: template.priority,
    subject: template.subject,
    body: template.body,
  })
  : undefined;

export const useEmailTemplateVM = ({
  service,
  previewService,
  sampleValues,
}: IUseEmailTemplateVMOptions) => {
  const [templates, setTemplates] =
    React.useState<readonly IEmailTemplate[]>([]);
  const [selected, setSelected] = React.useState<IEmailTemplate>();
  const [savedSignature, setSavedSignature] = React.useState<string>();
  const [isRevisionDraft, setIsRevisionDraft] = React.useState(false);
  const selectedRef = React.useRef<IEmailTemplate>();
  const [preview, setPreview] = React.useState<IEmailTemplatePreview>();
  const [findings, setFindings] = React.useState<readonly IFrmFinding[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const {
    dismissMessage: dismissMutationError,
    message: mutationError,
    showMessage: showMutationError,
  } = useTransientFrmMessage();

  React.useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(undefined);
    try {
      const loaded = await service.list();
      setTemplates(loaded);
      const current = selectedRef.current;
      const nextSelected = current
        ? loaded.find((item) => current.id
          ? item.id === current.id
          : getEmailTemplateKey(item) === getEmailTemplateKey(current))
        : loaded[0];
      setSelected(nextSelected);
      setIsRevisionDraft(false);
      setSavedSignature(getEditableTemplateSignature(nextSelected));
      setFindings([]);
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
    setFindings([]);
  }, [sampleValues]);

  const updateSelected = React.useCallback((
    changes: Partial<IEmailTemplate>,
  ): void => {
    setSelected((current) => {
      if (!current) return current;
      const next = { ...current, ...changes };
      if (current.id || isRevisionDraft) {
        next.templateType = current.templateType;
        next.scope = current.scope;
      }
      return next;
    });
    setPreview(undefined);
    setFindings([]);
    dismissMutationError();
  }, [dismissMutationError, isRevisionDraft]);

  const hasPreviewContext = React.useMemo(
    () => Object.keys(sampleValues).length > 0,
    [sampleValues],
  );
  const canPreview = !!selected && hasPreviewContext;
  const isPersisted = !!selected?.id;
  const canEditIdentity = selected?.status === "Draft" &&
    !isPersisted &&
    !isRevisionDraft;

  const previewSelected = React.useCallback((): IEmailTemplatePreview | undefined => {
    if (selected && canPreview) {
      const result = previewService.previewEmail(selected, sampleValues);
      setPreview(result);
      return result;
    }
    return undefined;
  }, [canPreview, previewService, sampleValues, selected]);

  const validateSelected = React.useCallback(async (): Promise<readonly IFrmFinding[]> => {
    if (!selected) {
      setFindings([]);
      return [];
    }
    const nextFindings = await service.validateDraft(selected);
    setFindings(nextFindings);
    return nextFindings;
  }, [selected, service]);

  const runMutation = React.useCallback(async (
    mutation: () => Promise<IEmailTemplate>,
  ): Promise<IEmailTemplate | undefined> => {
    setIsSaving(true);
    dismissMutationError();
    try {
      const saved = await mutation();
      setTemplates(await service.list());
      setSelected(saved);
      setIsRevisionDraft(false);
      setSavedSignature(getEditableTemplateSignature(saved));
      setPreview(undefined);
      setFindings([]);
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
      const nextFindings = await validateSelected();
      if (hasBlockingFindings(nextFindings)) return;
      await runMutation(() => service.saveDraft(selected));
    }
  }, [runMutation, selected, service, validateSelected]);

  const startDraft = React.useCallback((
    name: string,
    templateType: EmailTemplateType,
    scope: IFormTemplateScope = { type: "Default" },
  ): boolean => {
    dismissMutationError();
    setPreview(undefined);
    setFindings([]);
    const requestedKey = getEmailTemplateKey({ templateType, scope });
    const existing = templates.find((template) =>
      getEmailTemplateKey(template) === requestedKey);
    if (existing) {
      showMutationError(
        `Đã có mẫu “${existing.name}” cùng loại và phạm vi áp dụng. ` +
        "Hãy chọn mẫu hiện có để chỉnh sửa hoặc chọn một phạm vi khác.",
      );
      return false;
    }
    setSavedSignature(undefined);
    setIsRevisionDraft(false);
    setSelected({
      name: name.trim(),
      templateType,
      status: "Draft",
      scope: { ...scope },
      priority: DEFAULT_EMAIL_TEMPLATE_PRIORITY,
      subject: "",
      body: "",
    });
    return true;
  }, [dismissMutationError, showMutationError, templates]);

  const canCreateEditDraft = React.useMemo(() =>
    !!selected &&
    typeof service.canCreateEditDraft === "function" &&
    service.canCreateEditDraft(selected) &&
    !templates.some((candidate) =>
      candidate.status === "Draft" &&
      getEmailTemplateKey(candidate) === getEmailTemplateKey(selected)),
  [selected, service, templates]);

  const createEditDraft = React.useCallback(async (): Promise<void> => {
    if (!selected || typeof service.createEditDraft !== "function") return;
    dismissMutationError();
    try {
      const draft = await service.createEditDraft(selected);
      setSelected(draft);
      setSavedSignature(undefined);
      setIsRevisionDraft(true);
      setPreview(undefined);
      setFindings([]);
    } catch (reason) {
      showMutationError(presentFrmError(
        reason,
        "Không thể tạo bản nháp chỉnh sửa. Vui lòng thử lại.",
      ));
    }
  }, [dismissMutationError, selected, service, showMutationError]);

  const publish = React.useCallback(async (): Promise<boolean> => {
    if (selected) {
      const nextFindings = await validateSelected();
      if (hasBlockingFindings(nextFindings)) return false;
      return !!await runMutation(async () => {
        const savedDraft = await service.saveDraft(selected);
        return service.publish(savedDraft);
      });
    }
    return false;
  }, [runMutation, selected, service, validateSelected]);

  const canPublish = React.useMemo(
    () => typeof service?.canPublish === "function"
      ? (typeof service.canStartPublish === "function"
        ? service.canStartPublish(selected)
        : service.canPublish(selected))
      : false,
    [selected, service],
  );

  const canArchive = React.useMemo(
    () => typeof service?.canArchive === "function"
      ? service.canArchive(selected)
      : false,
    [selected, service],
  );

  const isDirty = React.useMemo(
    () => selected?.status === "Draft" &&
      getEditableTemplateSignature(selected) !== savedSignature,
    [savedSignature, selected],
  );

  const selectTemplate = React.useCallback((template: IEmailTemplate): void => {
    setSelected(template);
    setSavedSignature(getEditableTemplateSignature(template));
    setPreview(undefined);
    setFindings([]);
    setIsRevisionDraft(false);
    dismissMutationError();
  }, [dismissMutationError]);

  const archive = React.useCallback(async (): Promise<void> => {
    if (selected) {
      await runMutation(() => service.archive(selected));
    }
  }, [runMutation, selected, service]);

  return {
    archive,
    canArchive,
    canCreateEditDraft,
    canEditIdentity,
    canPreview,
    canPublish,
    createEditDraft,
    dismissMutationError,
    findings,
    isLoading,
    isDirty,
    isPersisted,
    isSaving,
    loadError,
    mutationError,
    preview,
    previewSelected,
    publish,
    reload,
    save,
    selected,
    setSelected: selectTemplate,
    startDraft,
    templates,
    updateSelected,
    validateSelected,
  };
};
