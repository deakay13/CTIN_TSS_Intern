import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";
import type { FormAnswers } from "../models/formResponse";
import type {
  IFormValidationFinding,
  IResolvedRuntimeForm,
  IRuntimeFormContext,
} from "../models/runtimeForm";
import FormResponseService from "../services/FormResponseService";
import RuntimeFormService from "../services/RuntimeFormService";

export interface IUseRuntimeFormVMOptions {
  ticketId: number;
  context: IRuntimeFormContext;
  runtimeService: RuntimeFormService;
  responseService: FormResponseService;
}

export const useRuntimeFormVM = ({
  ticketId,
  context,
  runtimeService,
  responseService,
}: IUseRuntimeFormVMOptions) => {
  const [form, setForm] = React.useState<IResolvedRuntimeForm>();
  const [answers, setAnswers] = React.useState<FormAnswers>({});
  const [findings, setFindings] =
    React.useState<readonly IFormValidationFinding[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string>();

  React.useEffect(() => {
    let active = true;
    setIsLoading(true);
    void runtimeService.resolve(context).then((resolved) => {
      if (active) {
        setForm(resolved);
        setAnswers(resolved.fields.reduce<FormAnswers>((result, field) => ({
          ...result,
          [field.fieldCode]: field.defaultValue as never,
        }), {}));
        setError(undefined);
      }
    }).catch((reason) => {
      if (active) setError(toSupportDataAccessMessage(reason, "Không thể xác định biểu mẫu phù hợp.", "Biểu mẫu"));
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [context, runtimeService]);

  const setAnswer = React.useCallback((fieldCode: string, value: never): void => {
    setAnswers((current) => ({ ...current, [fieldCode]: value }));
  }, []);

  const submit = React.useCallback(async (): Promise<boolean> => {
    if (!form) return false;
    setIsSubmitting(true);
    setError(undefined);
    try {
      const result = await responseService.validateAndStore({
        ticketId,
        templateCode: form.template.templateCode,
        version: form.template.version,
        answers,
      });
      setFindings(result.findings);
      return !!result.response;
    } catch (reason) {
      setError(toSupportDataAccessMessage(reason, "Không thể gửi biểu mẫu.", "Biểu mẫu"));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [answers, form, responseService, ticketId]);

  return {
    answers,
    error,
    findings,
    form,
    isLoading,
    isSubmitting,
    setAnswer,
    submit,
  };
};
