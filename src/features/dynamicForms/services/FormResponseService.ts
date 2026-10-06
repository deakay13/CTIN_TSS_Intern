import type { IFormResponseRepository } from "../contracts/IFormResponseRepository";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type {
  FormAnswerValue,
  FormAnswers,
  IFormResponse,
} from "../models/formResponse";
import type {
  IRuntimeFormSubmission,
  IRuntimeFormSubmissionResult,
} from "../models/runtimeForm";
import { sortFieldDefinitions } from "./policies/fieldConfigurationPolicy";
import { validateFormAnswers } from "./policies/dynamicValueValidationPolicy";

const formatSummaryValue = (value: FormAnswerValue | undefined): string => {
  if (Array.isArray(value)) return value.join(", ");
  if (value === null || value === undefined) return "";
  return String(value);
};

export default class FormResponseService {
  public constructor(
    private readonly templates: IFormTemplateRepository,
    private readonly responses: IFormResponseRepository,
  ) {}

  public async validateAndStore(
    submission: IRuntimeFormSubmission,
    requiredOverrides?: Readonly<Record<string, boolean>>,
  ): Promise<IRuntimeFormSubmissionResult> {
    const template = await this.templates.get(
      submission.templateCode,
      submission.version,
    );
    if (!template || template.status !== "Published"
      || template.version !== submission.version) {
      return {
        findings: [{
          code: "TEMPLATE_NOT_PUBLISHED",
          message: "Phiên bản biểu mẫu được chọn chưa ở trạng thái Đã phát hành.",
        }],
      };
    }
    if (!template.revisionLabel?.trim()) {
      return {
        findings: [{
          code: "TEMPLATE_REVISION_UNAVAILABLE",
          message: "Không thể xác định phiên bản kỹ thuật của biểu mẫu đã phát hành.",
        }],
      };
    }
    const fields = sortFieldDefinitions(
      await this.templates.getFields(
        submission.templateCode,
        submission.version,
      ),
    ).map((field) => Object.prototype.hasOwnProperty.call(requiredOverrides || {}, field.fieldCode)
      ? { ...field, required: Boolean(requiredOverrides?.[field.fieldCode]) }
      : field);
    const findings = validateFormAnswers(fields, submission.answers);
    if (findings.length) return { findings };

    const response: IFormResponse = {
      // The authoritative identity is assigned by the repository after the
      // SharePoint item is created. The production serializer does not use a
      // client-generated timestamp as an identity.
      id: "",
      ticketId: submission.ticketId,
      templateCode: template.templateCode,
      version: template.version,
      templateSnapshot: {
        templateCode: template.templateCode,
        version: template.version,
        revisionLabel: template.revisionLabel,
        action: template.action,
        fields,
      },
      answers: { ...submission.answers },
      responseSummary: this.createSummary(fields, submission.answers),
      submittedAt: new Date().toISOString(),
    };
    return {
      response: await this.responses.create(response),
      findings: [],
    };
  }

  public async validateStoredResponse(
    ticketId: number,
    responseId: number,
    action?: import("../models/formTemplate").FormTemplateAction,
  ): Promise<{ valid: boolean; response?: IFormResponse }> {
    const response = (await this.responses.listByTicket(ticketId))
      .find((candidate) => Number(candidate.id) === responseId);
    if (!response) return { valid: false };
    if (!response.templateSnapshot) return { valid: false };
    if (action && response.templateSnapshot.action !== action) return { valid: false };
    const fields = sortFieldDefinitions(response.templateSnapshot.fields);
    return {
      valid: validateFormAnswers(fields, response.answers).length === 0,
      response,
    };
  }

  public listByTicket(
    ticketId: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormResponse[]> {
    return this.responses.listByTicket(ticketId, signal);
  }

  private createSummary(
    fields: readonly { fieldCode: string; label: string }[],
    answers: FormAnswers,
  ): string {
    return fields
      .map((field) => `${field.label}: ${formatSummaryValue(answers[field.fieldCode])}`)
      .join(" | ");
  }
}
