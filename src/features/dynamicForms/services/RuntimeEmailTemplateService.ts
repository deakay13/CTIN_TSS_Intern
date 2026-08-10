import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type {
  IRenderedEmailTemplate,
  IRuntimeEmailTemplateContext,
} from "../models/emailTemplate";
import type { IFrmFinding } from "../models/frmFinding";
import { hasBlockingFindings } from "../models/frmFinding";
import {
  getEmailVariableFindings,
  renderEmailVariables,
} from "./policies/emailVariablePolicy";
import { getEmailTemplateDefinitionFindings } from "./policies/emailTemplateValidationPolicy";
import { resolveRuntimeEmailTemplate } from "./policies/runtimeEmailTemplateResolver";

const uniqueFindings = (
  findings: readonly IFrmFinding[],
): readonly IFrmFinding[] => {
  const seen: Record<string, boolean> = {};
  return findings.filter((finding) => {
    const key = `${finding.code}::${finding.fieldCode || ""}::${finding.message}`;
    if (seen[key]) return false;
    seen[key] = true;
    return true;
  });
};

export default class RuntimeEmailTemplateService {
  public constructor(
    private readonly templates: IEmailTemplateRepository,
  ) {}

  public async resolveAndRender(
    context: IRuntimeEmailTemplateContext,
    signal?: AbortSignal,
  ): Promise<IRenderedEmailTemplate> {
    const template = resolveRuntimeEmailTemplate(
      await this.templates.list(signal),
      context,
    );
    const definitionFindings = [
      ...getEmailTemplateDefinitionFindings(template),
      ...getEmailVariableFindings(template.subject, template.body),
    ];
    const subject = renderEmailVariables(template.subject, context.variables);
    const body = renderEmailVariables(template.body, context.variables);
    const renderedContentFindings = getEmailVariableFindings(
      subject.value,
      body.value,
    );
    const findings = uniqueFindings([
      ...definitionFindings,
      ...subject.findings,
      ...body.findings,
      ...renderedContentFindings,
    ]);
    if (hasBlockingFindings(findings)) {
      throw new Error(findings
        .filter((finding) => finding.severity === "blocking")
        .map((finding) => finding.message)
        .join(" "));
    }
    return {
      templateType: template.templateType,
      templateIdentity: {
        templateType: template.templateType,
        scope: { ...template.scope },
      },
      scope: { ...template.scope },
      priority: template.priority,
      subject: subject.value,
      body: body.value,
      findings,
    };
  }
}
