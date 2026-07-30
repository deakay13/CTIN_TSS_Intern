import type {
  EmailVariableValues,
  IEmailTemplateVersion,
} from "../models/emailTemplate";
import type { IFrmFinding } from "../models/frmFinding";
import type { FormAnswers } from "../models/formResponse";
import type {
  IFormValidationFinding,
  IResolvedRuntimeForm,
} from "../models/runtimeForm";
import {
  getEmailVariableFindings,
  renderEmailVariables,
} from "./policies/emailVariablePolicy";
import { getEmailTemplateDefinitionFindings } from "./policies/emailTemplateValidationPolicy";
import { validateFormAnswers } from "./policies/dynamicValueValidationPolicy";

export interface IEmailTemplatePreview {
  subject: string;
  body: string;
  findings: readonly IFrmFinding[];
}

const uniqueFindings = (
  findings: readonly IFrmFinding[],
): readonly IFrmFinding[] => {
  const seen: Record<string, boolean> = {};
  return findings.filter((finding) => {
    const key = `${finding.code}::${finding.message}`;
    if (seen[key]) return false;
    seen[key] = true;
    return true;
  });
};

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
    const definitionFindings = getEmailTemplateDefinitionFindings(template);
    const contentFindings = getEmailVariableFindings(template.subject, template.body);
    const subject = renderEmailVariables(template.subject, values);
    const body = renderEmailVariables(template.body, values);
    return {
      subject: subject.value,
      body: body.value,
      findings: uniqueFindings([
        ...definitionFindings,
        ...contentFindings,
        ...subject.findings,
        ...body.findings,
      ]),
    };
  }
}
