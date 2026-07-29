import type { IFormTemplateVersion } from "../../models/formTemplate";
import { assertSafePlainText } from "./safeContentPolicy";

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]*$/;

export const validateTemplateDraft = (
  template: IFormTemplateVersion,
): readonly string[] => {
  const findings: string[] = [];
  const code = template.templateCode.trim();
  if (!code) findings.push("TemplateCode is required.");
  else if (!CODE_PATTERN.test(code.toUpperCase())) {
    findings.push("TemplateCode may contain only letters, numbers, hyphens, and underscores.");
  }
  if (!template.name.trim()) findings.push("Template name is required.");
  if (!Number.isInteger(template.version) || template.version < 1) {
    findings.push("Version must be a positive integer.");
  }
  if (!Number.isFinite(template.priority) || template.priority < 0) {
    findings.push("Priority must be zero or greater.");
  }
  if (template.scope.type === "Default" && template.scope.valueKey?.trim()) {
    findings.push("Default scope must not have ScopeValueKey.");
  }
  if (template.scope.type !== "Default" && !template.scope.valueKey?.trim()) {
    findings.push(`${template.scope.type} scope requires ScopeValueKey.`);
  }
  if (
    template.effectiveFrom &&
    template.effectiveTo &&
    new Date(template.effectiveFrom).getTime() > new Date(template.effectiveTo).getTime()
  ) {
    findings.push("EffectiveFrom must not be later than EffectiveTo.");
  }
  try {
    assertSafePlainText(template.name);
  } catch (error) {
    findings.push(error instanceof Error ? error.message : "Template name is unsafe.");
  }
  return findings;
};

export const assertDraftEditable = (template: IFormTemplateVersion): void => {
  if (template.status !== "Draft") {
    throw new Error("Only Draft templates can be edited.");
  }
};
