import type {
  FormScopeType,
  IFormTemplateVersion,
} from "../../models/formTemplate";
import type { IRuntimeFormContext } from "../../models/runtimeForm";

const getContextScopeKey = (
  scopeType: FormScopeType,
  context: IRuntimeFormContext,
): string | undefined => {
  switch (scopeType) {
    case "Customer":
      return context.customerKey;
    case "Project":
      return context.projectKey;
    case "TicketType":
      return context.ticketTypeKey;
    case "Severity":
      return context.severityCode;
    case "Status":
      return context.statusKey;
    default:
      return undefined;
  }
};

const isEffective = (template: IFormTemplateVersion, at: Date): boolean => {
  const timestamp = at.getTime();
  if (template.effectiveFrom && new Date(template.effectiveFrom).getTime() > timestamp) return false;
  if (template.effectiveTo && new Date(template.effectiveTo).getTime() < timestamp) return false;
  return true;
};

const scopeRank = (template: IFormTemplateVersion): number =>
  template.scope.type === "Default" ? 1 : 0;

export class TemplateResolutionError extends Error {
  public constructor(
    public readonly code: "NO_TEMPLATE" | "AMBIGUOUS_TEMPLATE",
    message: string,
  ) {
    super(message);
    this.name = "TemplateResolutionError";
    Object.setPrototypeOf(this, TemplateResolutionError.prototype);
  }
}

export const resolveRuntimeTemplate = (
  templates: readonly IFormTemplateVersion[],
  context: IRuntimeFormContext,
): IFormTemplateVersion => {
  const at = context.at || new Date();
  const eligible = templates
    .filter((template) =>
      template.status === "Published" &&
      template.action === context.action &&
      isEffective(template, at),
    )
    .filter((template) => {
      if (template.scope.type === "Default") return true;
      return getContextScopeKey(template.scope.type, context) === template.scope.valueKey;
    })
    .sort((left, right) =>
      scopeRank(left) - scopeRank(right) ||
      left.priority - right.priority,
    );

  if (!eligible.length) {
    throw new TemplateResolutionError(
      "NO_TEMPLATE",
      `No Published template is eligible for action '${context.action}'.`,
    );
  }

  const winner = eligible[0];
  const next = eligible[1];
  if (
    next &&
    scopeRank(next) === scopeRank(winner) &&
    next.priority === winner.priority
  ) {
    throw new TemplateResolutionError(
      "AMBIGUOUS_TEMPLATE",
      `Multiple templates have the same scope rank and priority for action '${context.action}'.`,
    );
  }
  return winner;
};
