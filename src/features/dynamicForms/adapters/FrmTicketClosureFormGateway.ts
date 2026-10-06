import type { FormResponseService, FormAnswerValue, FormAnswers, FormTemplateAction, IFormFieldDefinition, RuntimeFormService } from "@features/dynamicForms";
import { getTemplateCodeVersionKey } from "@features/dynamicForms/services/policies/templateVersionPolicy";
import type {
  ITicketWorkflowFormGateway,
  ITicketDynamicFormContext,
  ITicketDynamicFormField,
  ITicketDynamicFormSubmission,
  ITicketResolvedDynamicForm,
  ITicketStoredFormResponse,
  TicketDynamicFormAction,
} from "@features/tickets/contracts/ITicketDependencyGateways";

/**
 * Production FRM implementation of the TKT-owned workflow-form port.
 * TKT consumes this port; it does not construct FRM repositories/services.
 */
export class FrmTicketWorkflowFormGateway implements ITicketWorkflowFormGateway {
  public constructor(
    private readonly runtimeService: RuntimeFormService,
    private readonly responseService: FormResponseService,
  ) {}

  public async resolveForAction(
    context: ITicketDynamicFormContext,
  ): Promise<ITicketResolvedDynamicForm> {
    const resolved = await this.runtimeService.resolve({
      action: toFrmAction(context.action),
      ...(context.authorizationScope ? { authorizationScope: context.authorizationScope } : {}),
      customerKey: context.customerKey,
      projectKey: context.projectKey,
      ticketTypeKey: context.ticketTypeKey,
      severityCode: context.severityCode,
      statusKey: context.statusKey,
    });

    return {
      templateCode: resolved.template.templateCode,
      version: resolved.template.version,
      name: resolved.template.name,
      action: context.action,
      fields: resolved.fields.map((field) => mapField(field, context.action)),
    };
  }

  public async validateAndStore(
    input: ITicketDynamicFormSubmission,
  ): Promise<{
    response?: ITicketStoredFormResponse;
    findings: readonly { fieldCode?: string; code: string; message: string }[];
  }> {
    const current = await this.runtimeService.resolveForSubmission({
      action: toFrmAction(input.action),
      ...(input.authorizationScope ? { authorizationScope: input.authorizationScope } : {}),
      customerKey: input.customerKey,
      projectKey: input.projectKey,
      ticketTypeKey: input.ticketTypeKey,
      severityCode: input.severityCode,
      statusKey: input.statusKey,
    });
    if (current.template.templateCode !== input.templateCode || current.template.version !== input.version) {
      return {
        findings: [{
          code: "TEMPLATE_SELECTION_STALE",
          message: "Biểu mẫu áp dụng cho phiếu đã thay đổi. Hãy tải lại biểu mẫu trước khi gửi.",
        }],
      };
    }
    const result = await this.responseService.validateAndStore({
      ticketId: input.ticketId,
      templateCode: input.templateCode,
      version: input.version,
      answers: input.answers as unknown as FormAnswers,
    }, resolutionRequiredOverrides(input.action));

    return {
      response: result.response ? mapResponse(result.response) : undefined,
      findings: result.findings,
    };
  }

  public async validate(
    ticketId: number,
    responseId: number,
    context: ITicketDynamicFormContext,
  ): Promise<{ valid: boolean; responseId?: number; templateCodeVersion?: string }> {
    if (!Number.isInteger(responseId) || responseId <= 0) {
      return { valid: false };
    }

    // A response is not a reusable authorization grant. Re-resolve with a
    // refreshed runtime snapshot immediately before the owning TKT transition.
    const current = await this.runtimeService.resolveForSubmission({
      action: toFrmAction(context.action),
      ...(context.authorizationScope ? { authorizationScope: context.authorizationScope } : {}),
      customerKey: context.customerKey,
      projectKey: context.projectKey,
      ticketTypeKey: context.ticketTypeKey,
      severityCode: context.severityCode,
      statusKey: context.statusKey,
    });

    const validation = await this.responseService.validateStoredResponse(
      ticketId,
      responseId,
      toFrmAction(context.action),
    );
    if (!validation.valid || !validation.response ||
      validation.response.templateCode !== current.template.templateCode ||
      validation.response.version !== current.template.version) {
      return { valid: false };
    }
    return {
      valid: validation.valid,
      responseId: validation.response ? Number(validation.response.id) : undefined,
      templateCodeVersion: validation.response
        ? getTemplateCodeVersionKey(validation.response.templateCode, validation.response.version)
        : undefined,
    };
  }

  public async getResponse(
    ticketId: number,
    responseId: number,
  ): Promise<ITicketStoredFormResponse | undefined> {
    if (!Number.isInteger(responseId) || responseId <= 0) return undefined;
    const response = (await this.responseService.listByTicket(ticketId))
      .find((candidate) => Number(candidate.id) === responseId);
    return response ? mapResponse(response) : undefined;
  }
}

/** @deprecated Use FrmTicketWorkflowFormGateway for new code. */
export { FrmTicketWorkflowFormGateway as FrmTicketClosureFormGateway };

function toFrmAction(action: TicketDynamicFormAction): FormTemplateAction {
  return action;
}

function mapField(field: IFormFieldDefinition, action?: TicketDynamicFormAction): ITicketDynamicFormField {
  const requiredOverrides = action ? resolutionRequiredOverrides(action) : undefined;
  return {
    fieldCode: field.fieldCode,
    label: field.label,
    type: field.type,
    required: Object.prototype.hasOwnProperty.call(requiredOverrides || {}, field.fieldCode)
      ? Boolean(requiredOverrides?.[field.fieldCode])
      : field.required,
    defaultValue: toFormValue(field.defaultValue),
    choices: field.choices,
    helpText: field.helpText,
  };
}

function resolutionRequiredOverrides(action: TicketDynamicFormAction): Readonly<Record<string, boolean>> | undefined {
  return action === "Resolve" || action === "Close" || action === "Approve"
    ? { RootCause: false, Workaround: false, Resolution: true }
    : undefined;
}

function toFormValue(value: unknown): FormAnswerValue | undefined {
  if (value === null || value === undefined) return value as null | undefined;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value as readonly string[];
  return undefined;
}

function mapResponse(response: {
  id: string;
  ticketId: number;
  templateCode: string;
  version: number;
  responseSummary: string;
  templateSnapshot?: { fields: readonly IFormFieldDefinition[] };
  answers?: FormAnswers;
  submittedAt?: string;
}): ITicketStoredFormResponse {
  const responseId = Number(response.id);
  if (!Number.isInteger(responseId) || responseId <= 0) {
    throw new Error("FRM không trả về SharePoint response ID hợp lệ.");
  }
  return {
    responseId,
    ticketId: response.ticketId,
    templateCode: response.templateCode,
    version: response.version,
    templateCodeVersion: getTemplateCodeVersionKey(response.templateCode, response.version),
    responseSummary: response.responseSummary,
    fields: response.templateSnapshot?.fields.map((field) => mapField(field)),
    answers: response.answers as unknown as import("@features/tickets/contracts/ITicketDependencyGateways").TicketDynamicFormAnswers | undefined,
    submittedAt: response.submittedAt,
  };
}
