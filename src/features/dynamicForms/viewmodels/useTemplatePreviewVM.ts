import * as React from "react";
import type { FormAnswerValue, FormAnswers } from "../models/formResponse";
import type {
  IFormValidationFinding,
  IResolvedRuntimeForm,
} from "../models/runtimeForm";
import TemplatePreviewService from "../services/TemplatePreviewService";

export interface IUseTemplatePreviewVMResult {
  answers: FormAnswers;
  findings: readonly IFormValidationFinding[];
  allFindings: readonly IFormValidationFinding[];
  touchedFields: Record<string, boolean>;
  hasSubmitted: boolean;
  setAnswer(fieldCode: string, value: never): void;
  markTouched(fieldCode: string): void;
  validateAll(): boolean;
}

const createInitialAnswers = (
  form: IResolvedRuntimeForm | undefined,
): FormAnswers => {
  if (!form) return {};
  const initial: Record<string, FormAnswerValue> = {};
  form.fields.forEach((field) => {
    if (field.type === "YesNo" && field.defaultValue === undefined) {
      initial[field.fieldCode] = false;
      return;
    }
    if (
      field.defaultValue !== undefined &&
      field.defaultValue !== null &&
      field.defaultValue !== ""
    ) {
      initial[field.fieldCode] = field.defaultValue as FormAnswerValue;
    }
  });
  return initial;
};

export const useTemplatePreviewVM = (
  service: TemplatePreviewService,
  form: IResolvedRuntimeForm | undefined,
): IUseTemplatePreviewVMResult => {
  const [answers, setAnswers] = React.useState<FormAnswers>(() =>
    createInitialAnswers(form),
  );
  const [touchedFields, setTouchedFields] = React.useState<
    Record<string, boolean>
  >({});
  const [hasSubmitted, setHasSubmitted] = React.useState(false);

  React.useEffect(() => {
    setAnswers(createInitialAnswers(form));
    setTouchedFields({});
    setHasSubmitted(false);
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

  return {
    answers,
    findings: visibleFindings,
    allFindings,
    touchedFields,
    hasSubmitted,
    setAnswer,
    markTouched,
    validateAll,
  };
};
