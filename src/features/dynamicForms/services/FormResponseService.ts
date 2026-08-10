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
  ): Promise<IRuntimeFormSubmissionResult> {
    const template = await this.templates.get(
      submission.templateCode,
      submission.version,
    );
    if (!template || template.status !== "Published") {
      return {
        findings: [{
          code: "TEMPLATE_NOT_PUBLISHED",
          message: "Phiên bản biểu mẫu được chọn chưa ở trạng thái Đã phát hành.",
        }],
      };
    }
    const fields = sortFieldDefinitions(
      await this.templates.getFields(
        submission.templateCode,
        submission.version,
      ),
    );
    const findings = validateFormAnswers(fields, submission.answers);
    if (findings.length) return { findings };

    const response: IFormResponse = {
      // The authoritative identity is assigned by the repository after the
      // SharePoint item is created. The production serializer does not use a
      // client-generated timestamp as an identity.
      id: "",
      ticketId: submission.ticketId,
      templateCode: submission.templateCode,
      version: submission.version,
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
    const template = await this.templates.get(response.templateCode, response.version);
    if (!template || template.status === "Draft") return { valid: false };
    if (action && template.action !== action) return { valid: false };
    const fields = sortFieldDefinitions(
      await this.templates.getFields(response.templateCode, response.version),
    );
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
