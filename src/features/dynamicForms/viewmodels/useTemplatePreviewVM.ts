import * as React from "react";
import type { FormAnswerValue, FormAnswers } from "../models/formResponse";
import type { IFormTemplateVersion } from "../models/formTemplate";
import type {
  IFormValidationFinding,
  IResolvedRuntimeForm,
  IRuntimeFormContext,
} from "../models/runtimeForm";
import type { IResolverDiagnostic } from "../components/TemplatePreview/ResolverDiagnosticCard";
import type { PreviewMode } from "../components/TemplatePreview/SampleTicketSelector";
import type { ISampleTicketOption as ISampleTicketItem } from "../contracts/IFrmScopeCatalogPort";
import TemplatePreviewService from "../services/TemplatePreviewService";
import {
  resolveRuntimeTemplate,
  TemplateResolutionError,
} from "../services/policies/runtimeTemplateResolver";
import {
  formatResponseJson,
  formatResponseSummary,
} from "../services/policies/responseSummaryPolicy";

export interface IUseTemplatePreviewVMResult {
  answers: FormAnswers;
  findings: readonly IFormValidationFinding[];
  allFindings: readonly IFormValidationFinding[];
  touchedFields: Record<string, boolean>;
  hasSubmitted: boolean;
  previewMode: PreviewMode;
  selectedTicketCode: string;
  sampleContext: IRuntimeFormContext;
  diagnostic: IResolverDiagnostic;
  expectedResponseJson: string;
  expectedResponseSummary: string;
  setAnswer(fieldCode: string, value: never): void;
  markTouched(fieldCode: string): void;
  validateAll(): boolean;
  setPreviewMode(mode: PreviewMode): void;
  setSampleContext(context: IRuntimeFormContext): void;
  selectSampleTicket(ticket: ISampleTicketItem): void;
  resetAnswersToDefault(): void;
}

export const createInitialAnswers = (
  form: IResolvedRuntimeForm | undefined,
): FormAnswers => {
  if (!form || !form.fields) return {};
  const initial: Record<string, FormAnswerValue> = {};

  form.fields.forEach((field) => {
    if (field.type === "YesNo") {
      initial[field.fieldCode] = field.defaultValue === true;
      return;
    }

    if (
      field.defaultValue !== undefined &&
      field.defaultValue !== null &&
      field.defaultValue !== ""
    ) {
      if (field.type === "Number") {
        initial[field.fieldCode] =
          typeof field.defaultValue === "number"
            ? field.defaultValue
            : Number(field.defaultValue);
      } else if (field.type === "MultiChoice") {
        initial[field.fieldCode] = Array.isArray(field.defaultValue)
          ? field.defaultValue
          : [String(field.defaultValue)];
      } else {
        initial[field.fieldCode] = field.defaultValue as FormAnswerValue;
      }
    }
  });

  return initial;
};

export const useTemplatePreviewVM = (
  service: TemplatePreviewService,
  form: IResolvedRuntimeForm | undefined,
  availableTemplates?: readonly IFormTemplateVersion[],
): IUseTemplatePreviewVMResult => {
  const [answers, setAnswers] = React.useState<FormAnswers>(() =>
    createInitialAnswers(form),
  );
  const [touchedFields, setTouchedFields] = React.useState<
    Record<string, boolean>
  >({});
  const [hasSubmitted, setHasSubmitted] = React.useState(false);
  const [previewMode, setPreviewMode] = React.useState<PreviewMode>("ticket");
  const [selectedTicketCode, setSelectedTicketCode] = React.useState<string>("");

  const [sampleContext, setSampleContext] = React.useState<IRuntimeFormContext>(
    () => ({
      action: form?.template.action || "Create",
    }),
  );

  React.useEffect(() => {
    setAnswers(createInitialAnswers(form));
    setTouchedFields({});
    setHasSubmitted(false);
    if (form?.template.action) {
      setSampleContext((prev) => ({
        ...prev,
        action: form.template.action,
      }));
    }
  }, [form]);

  const allFindings = React.useMemo(() => {
    return form ? service.previewForm(form, answers) : [];
  }, [form, service, answers]);

  const visibleFindings = React.useMemo(() => {
    if (hasSubmitted) {
      return allFindings;
    }
    return allFindings.filter(
      (finding) => finding.fieldCode && touchedFields[finding.fieldCode],
    );
  }, [allFindings, hasSubmitted, touchedFields]);

  const diagnostic = React.useMemo<IResolverDiagnostic>(() => {
    if (!form) return {};

    const templatesToTest =
      availableTemplates && availableTemplates.length > 0
        ? availableTemplates
        : [
            {
              ...form.template,
              status: "Published" as const,
            },
          ];

    try {
      const winner = resolveRuntimeTemplate(templatesToTest, sampleContext);
      const isDifferent =
        winner.templateCode !== form.template.templateCode ||
        winner.version !== form.template.version;

      return {
        resolvedTemplateCode: winner.templateCode,
        resolvedVersion: winner.version,
        resolvedName: winner.name || winner.templateCode,
        resolvedPriority: winner.priority,
        matchedScopeType: winner.scope.type,
        matchedScopeValueKey: winner.scope.valueKey,
        isDefaultFallback: winner.scope.type === "Default",
        hasConflict: false,
        isDifferentFromCurrentDraft: isDifferent,
      };
    } catch (err: unknown) {
      const errorObj = err as TemplateResolutionError;
      return {
        hasConflict: errorObj.code === "AMBIGUOUS_TEMPLATE",
        resolutionError: errorObj.message,
        isDifferentFromCurrentDraft: true,
      };
    }
  }, [availableTemplates, form, sampleContext]);

  const expectedResponseJson = React.useMemo(() => {
    return formatResponseJson(answers);
  }, [answers]);

  const expectedResponseSummary = React.useMemo(() => {
    return form ? formatResponseSummary(form.fields, answers) : "";
  }, [answers, form]);

  const setAnswer = React.useCallback(
    (fieldCode: string, value: never): void => {
      setAnswers((current) => ({ ...current, [fieldCode]: value }));
      setTouchedFields((current) => ({ ...current, [fieldCode]: true }));
    },
    [],
  );

  const markTouched = React.useCallback((fieldCode: string): void => {
    setTouchedFields((current) => ({ ...current, [fieldCode]: true }));
  }, []);

  const validateAll = React.useCallback((): boolean => {
    setHasSubmitted(true);
    return allFindings.length === 0;
  }, [allFindings]);

  const selectSampleTicket = React.useCallback(
    (ticket: ISampleTicketItem): void => {
      setSelectedTicketCode(ticket.ticketCode);
      setSampleContext(ticket.context);
    },
    [],
  );

  const resetAnswersToDefault = React.useCallback((): void => {
    setAnswers(createInitialAnswers(form));
    setTouchedFields({});
    setHasSubmitted(false);
  }, [form]);

  return {
    answers,
    findings: visibleFindings,
    allFindings,
    touchedFields,
    hasSubmitted,
    previewMode,
    selectedTicketCode,
    sampleContext,
    diagnostic,
    expectedResponseJson,
    expectedResponseSummary,
    setAnswer,
    markTouched,
    validateAll,
    setPreviewMode,
    setSampleContext,
    selectSampleTicket,
    resetAnswersToDefault,
  };
};
