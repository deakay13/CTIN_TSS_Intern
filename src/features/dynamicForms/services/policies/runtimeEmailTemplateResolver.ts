import type {
  IEmailTemplate,
  IRuntimeEmailTemplateContext,
} from "../../models/emailTemplate";
import type { FormScopeType } from "../../models/formTemplate";

export const EMAIL_RUNTIME_SCOPE_PRECEDENCE = [
  "Customer",
  "Project",
  "TicketType",
  "Severity",
  "Status",
  "Default",
] as const;

const normalizeKey = (value: string | undefined): string =>
  (value || "").trim().toLowerCase();

const contextKey = (
  scopeType: FormScopeType,
  context: IRuntimeEmailTemplateContext,
): string | undefined => {
  switch (scopeType) {
    case "Customer": return context.customerKey;
    case "Project": return context.projectKey;
    case "TicketType": return context.ticketTypeKey;
    case "Severity": return context.severityCode;
    case "Status": return context.statusKey;
    default: return undefined;
  }
};

const scopeRank = (template: IEmailTemplate): number => {
  const rank = EMAIL_RUNTIME_SCOPE_PRECEDENCE.indexOf(
    template.scope.type as never,
  );
  return rank < 0 ? EMAIL_RUNTIME_SCOPE_PRECEDENCE.length : rank;
};

export class EmailTemplateResolutionError extends Error {
  public constructor(
    public readonly code: "NO_TEMPLATE" | "AMBIGUOUS_TEMPLATE",
    message: string,
  ) {
    super(message);
    this.name = "EmailTemplateResolutionError";
    Object.setPrototypeOf(this, EmailTemplateResolutionError.prototype);
  }
}

export interface IRuntimeEmailTemplateCandidates {
  readonly candidates: readonly IEmailTemplate[];
  readonly recommended?: IEmailTemplate;
  readonly isAmbiguous: boolean;
}

export const selectRuntimeEmailTemplateCandidates = (
  templates: readonly IEmailTemplate[],
  context: IRuntimeEmailTemplateContext,
): IRuntimeEmailTemplateCandidates => {
  const candidates = templates
    .filter((template) =>
      template.status === "Published"
      && template.templateType === context.templateType)
    .filter((template) => {
      if (template.scope.type === "Default") return true;
      const expected = contextKey(template.scope.type, context);
      return !!expected?.trim()
        && normalizeKey(expected) === normalizeKey(template.scope.valueKey);
    })
    .sort((left, right) =>
      scopeRank(left) - scopeRank(right)
      || left.priority - right.priority);

  if (!candidates.length) {
    throw new EmailTemplateResolutionError(
      "NO_TEMPLATE",
      `Không có mẫu email đã phát hành phù hợp cho loại '${context.templateType}'.`,
    );
  }

  const winner = candidates[0];
  const isAmbiguous = candidates.filter((candidate) =>
    scopeRank(candidate) === scopeRank(winner)
    && candidate.priority === winner.priority).length > 1;

  return {
    candidates,
    recommended: isAmbiguous ? undefined : winner,
    isAmbiguous,
  };
};

export const resolveRuntimeEmailTemplate = (
  templates: readonly IEmailTemplate[],
  context: IRuntimeEmailTemplateContext,
): IEmailTemplate => {
  const selection = selectRuntimeEmailTemplateCandidates(templates, context);
  if (selection.isAmbiguous || !selection.recommended) {
    throw new EmailTemplateResolutionError(
      "AMBIGUOUS_TEMPLATE",
      `Có nhiều mẫu email cùng phạm vi và độ ưu tiên cho loại '${context.templateType}'.`,
    );
  }
  return selection.recommended;
};
