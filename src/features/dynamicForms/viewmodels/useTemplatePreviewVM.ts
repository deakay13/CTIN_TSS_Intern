import * as React from "react";
import type { FormAnswers } from "../models/formResponse";
import type { IResolvedRuntimeForm } from "../models/runtimeForm";
import TemplatePreviewService from "../services/TemplatePreviewService";

export const useTemplatePreviewVM = (
  service: TemplatePreviewService,
  form: IResolvedRuntimeForm | undefined,
) => {
  const [answers, setAnswers] = React.useState<FormAnswers>({});
  const findings = form ? service.previewForm(form, answers) : [];
  const setAnswer = React.useCallback((fieldCode: string, value: never): void => {
    setAnswers((current) => ({ ...current, [fieldCode]: value }));
  }, []);
  return { answers, findings, setAnswer };
};
