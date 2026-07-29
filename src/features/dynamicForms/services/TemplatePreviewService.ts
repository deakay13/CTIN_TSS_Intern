import type {
  EmailVariableValues,
  IEmailTemplateVersion,
} from "../models/emailTemplate";
import type { FormAnswers } from "../models/formResponse";
import type {
  IFormValidationFinding,
  IResolvedRuntimeForm,
} from "../models/runtimeForm";
import {
  getEmailVariableFindings,
  renderEmailVariables,
} from "./policies/emailVariablePolicy";
import { validateFormAnswers } from "./policies/dynamicValueValidationPolicy";

export interface IEmailTemplatePreview {
  subject: string;
  body: string;
  findings: readonly string[];
}

export default class TemplatePreviewService {
  public previewForm(
    form: IResolvedRuntimeForm,
    answers: FormAnswers,
  ): readonly IFormValidationFinding[] {
    return validateFormAnswers(form.fields, answers);
  }

  public previewEmail(
    template: IEmailTemplateVersion,
    values: EmailVariableValues,
  ): IEmailTemplatePreview {
    const contentFindings = getEmailVariableFindings(template.subject, template.body);
    const subject = renderEmailVariables(template.subject, values);
    const body = renderEmailVariables(template.body, values);
    return {
      subject: subject.value,
      body: body.value,
      findings: [...contentFindings, ...subject.findings, ...body.findings],
    };
  }
}
