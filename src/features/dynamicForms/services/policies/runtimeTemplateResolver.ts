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
    case "Customer": return context.customerKey;
    case "Project": return context.projectKey;
    case "TicketType": return context.ticketTypeKey;
    case "Severity": return context.severityCode;
    case "Status": return context.statusKey;
    default: return undefined;
  }
};

const isEffective = (template: IFormTemplateVersion, at: Date): boolean => {
  const timestamp = at.getTime();
  if (template.effectiveFrom && new Date(template.effectiveFrom).getTime() > timestamp) return false;
  if (template.effectiveTo && new Date(template.effectiveTo).getTime() < timestamp) return false;
  return true;
};

/** Fixed precedence required by FRM runtime resolution. */
export const RUNTIME_SCOPE_PRECEDENCE = [
  "Customer",
  "Project",
  "TicketType",
  "Severity",
  "Status",
  "Default",
] as const;

const scopeRank = (template: IFormTemplateVersion): number => {
  const index = RUNTIME_SCOPE_PRECEDENCE.indexOf(template.scope.type as never);
  return index < 0 ? RUNTIME_SCOPE_PRECEDENCE.length : index;
};

const normalizeScopeKey = (value: string | undefined): string =>
  (value || "").trim().toLocaleLowerCase();

export interface IRuntimeTemplateResolutionDiagnostics {
  readonly action: IRuntimeFormContext["action"];
  readonly selectedTemplateCode?: string;
  readonly selectedVersion?: number;
  readonly selectedScopeType?: IFormTemplateVersion["scope"]["type"];
  readonly selectedScopeValueKey?: string;
  readonly priority?: number;
  readonly usedDefaultFallback: boolean;
  readonly conflictTemplateKeys: readonly string[];
  readonly eligibleTemplateCount: number;
  readonly warning?: "NO_TEMPLATE" | "AMBIGUOUS_TEMPLATE";
}

export interface IRuntimeTemplateResolutionResult {
  readonly template?: IFormTemplateVersion;
  readonly diagnostics: IRuntimeTemplateResolutionDiagnostics;
}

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

export const resolveRuntimeTemplateWithDiagnostics = (
  templates: readonly IFormTemplateVersion[],
  context: IRuntimeFormContext,
): IRuntimeTemplateResolutionResult => {
  const at = context.at || new Date();
  const eligible = templates
    .filter((template) =>
      template.status === "Published" &&
      template.action === context.action &&
      isEffective(template, at),
    )
    .filter((template) => {
      if (template.scope.type === "Default") return true;
      const contextKey = getContextScopeKey(template.scope.type, context);
      const templateKey = template.scope.valueKey;
      return Boolean(contextKey?.trim() && templateKey?.trim()) &&
        normalizeScopeKey(contextKey) === normalizeScopeKey(templateKey);
    })
    .sort((left, right) =>
      scopeRank(left) - scopeRank(right) ||
      left.priority - right.priority,
    );

  const baseDiagnostics = {
    action: context.action,
    usedDefaultFallback: false,
    conflictTemplateKeys: [] as readonly string[],
    eligibleTemplateCount: eligible.length,
  };

  if (!eligible.length) {
    return { diagnostics: { ...baseDiagnostics, warning: "NO_TEMPLATE" } };
  }

  const winner = eligible[0];
  const conflictCandidates = eligible.filter((candidate) =>
    scopeRank(candidate) === scopeRank(winner) &&
    candidate.priority === winner.priority,
  );
  const conflictTemplateKeys = conflictCandidates.length > 1
    ? conflictCandidates.map((candidate) => `${candidate.templateCode} v${candidate.version}`)
    : [];
  const diagnostics: IRuntimeTemplateResolutionDiagnostics = {
    ...baseDiagnostics,
    selectedTemplateCode: winner.templateCode,
    selectedVersion: winner.version,
    selectedScopeType: winner.scope.type,
    selectedScopeValueKey: winner.scope.valueKey,
    priority: winner.priority,
    usedDefaultFallback: winner.scope.type === "Default",
    conflictTemplateKeys,
    warning: conflictTemplateKeys.length ? "AMBIGUOUS_TEMPLATE" : undefined,
  };

  return conflictTemplateKeys.length ? { diagnostics } : { template: winner, diagnostics };
};

export const resolveRuntimeTemplate = (
  templates: readonly IFormTemplateVersion[],
  context: IRuntimeFormContext,
): IFormTemplateVersion => {
  const result = resolveRuntimeTemplateWithDiagnostics(templates, context);
  if (result.diagnostics.warning === "NO_TEMPLATE") {
    throw new TemplateResolutionError(
      "NO_TEMPLATE",
      `Không có biểu mẫu đã phát hành phù hợp với thao tác '${context.action}'. ` +
      `Hãy phát hành ít nhất một biểu mẫu Action=${context.action}, Scope=Default còn hiệu lực.`,
    );
  }
  if (result.diagnostics.warning === "AMBIGUOUS_TEMPLATE") {
    throw new TemplateResolutionError(
      "AMBIGUOUS_TEMPLATE",
      `Có nhiều biểu mẫu cùng phạm vi và độ ưu tiên cho thao tác '${context.action}'. ` +
      "Hãy lưu trữ hoặc điều chỉnh độ ưu tiên của biểu mẫu bị xung đột.",
    );
  }
  if (!result.template) {
    throw new TemplateResolutionError(
      "NO_TEMPLATE",
      `Không có biểu mẫu đã phát hành phù hợp với thao tác '${context.action}'. ` +
      `Hãy phát hành ít nhất một biểu mẫu Action=${context.action}, Scope=Default còn hiệu lực.`,
    );
  }
  return result.template;
};
