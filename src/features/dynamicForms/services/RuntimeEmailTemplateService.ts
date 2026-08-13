import type { IEmailTemplateRepository } from "../contracts/IEmailTemplateRepository";
import type {
  IEmailTemplate,
  IRenderedEmailTemplate,
  IRenderedEmailTemplateChoice,
  IRenderedEmailTemplateChoiceSet,
  IRuntimeEmailTemplateContext,
} from "../models/emailTemplate";
import { getEmailTemplateKey } from "../models/emailTemplate";
import type { IFrmFinding } from "../models/frmFinding";
import { hasBlockingFindings } from "../models/frmFinding";
import {
  getEmailVariableFindings,
  renderEmailVariables,
} from "./policies/emailVariablePolicy";
import { getEmailTemplateDefinitionFindings } from "./policies/emailTemplateValidationPolicy";
import {
  resolveRuntimeEmailTemplate,
  selectRuntimeEmailTemplateCandidates,
} from "./policies/runtimeEmailTemplateResolver";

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
    return this.renderTemplate(template, context);
  }

  public async prepareChoices(
    context: IRuntimeEmailTemplateContext,
    signal?: AbortSignal,
  ): Promise<IRenderedEmailTemplateChoiceSet> {
    const selection = selectRuntimeEmailTemplateCandidates(
      await this.templates.list(signal),
      context,
    );
    const rendered: Array<{
      template: IEmailTemplate;
      choice: IRenderedEmailTemplateChoice;
    }> = [];
    let firstRenderError: unknown;

    selection.candidates.forEach((template) => {
      try {
        rendered.push({
          template,
          choice: {
            ...this.renderTemplate(template, context),
            key: this.getChoiceKey(template),
            name: template.name,
          },
        });
      } catch (error) {
        if (firstRenderError === undefined) firstRenderError = error;
      }
    });

    if (!rendered.length) {
      if (firstRenderError instanceof Error) throw firstRenderError;
      throw new Error("Không thể kết xuất mẫu email phù hợp.");
    }

    const validSelection = selectRuntimeEmailTemplateCandidates(
      rendered.map(({ template }) => template),
      context,
    );

    return {
      choices: rendered.map(({ choice }) => choice),
      recommendedKey: validSelection.recommended
        ? this.getChoiceKey(validSelection.recommended)
        : undefined,
      isAmbiguous: validSelection.isAmbiguous,
    };
  }

  private renderTemplate(
    template: IEmailTemplate,
    context: IRuntimeEmailTemplateContext,
  ): IRenderedEmailTemplate {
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

  private getChoiceKey(template: IEmailTemplate): string {
    if (template.id !== undefined) return `EMAIL_TEMPLATE_ID::${template.id}`;
    const content = [
      getEmailTemplateKey(template),
      template.priority,
      template.name,
      template.subject,
      template.body,
    ].join("\u0000");
    let hash = 2166136261;
    for (let index = 0; index < content.length; index += 1) {
      hash ^= content.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return `${getEmailTemplateKey(template)}::${(hash >>> 0).toString(16)}`;
  }
}
