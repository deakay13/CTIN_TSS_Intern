import type {
  IFormTemplateDraftInput,
  IFormTemplateVersion,
} from "../../models/formTemplate";

export const normalizeTemplateCode = (templateCode: string): string =>
  templateCode.trim().toUpperCase();

export const getTemplateCodeVersionKey = (
  templateCode: string,
  version: number,
): string => `${normalizeTemplateCode(templateCode)}_${version}`;

export const parseTemplateCodeVersionKey = (
  value: string,
): { templateCode: string; version: number } => {
  const separator = value.lastIndexOf("_");
  const templateCode = normalizeTemplateCode(value.slice(0, separator));
  const version = Number(value.slice(separator + 1));
  if (
    separator <= 0 ||
    !templateCode ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    throw new Error("Khóa phiên bản biểu mẫu không hợp lệ.");
  }
  return { templateCode, version };
};
const normalizeScopeValueKey = (
  type: IFormTemplateDraftInput["scope"]["type"],
  valueKey: string | undefined,
): string | undefined => {
  if (type === "Default") return undefined;
  const normalized = valueKey?.trim();
  return normalized || undefined;
};

export const normalizeFormTemplateDraft = (
  draft: IFormTemplateVersion,
): IFormTemplateVersion => ({
  ...draft,
  templateCode: normalizeTemplateCode(draft.templateCode),
  name: draft.name.trim(),
  scope: {
    type: draft.scope.type,
    valueKey: normalizeScopeValueKey(draft.scope.type, draft.scope.valueKey),
  },
});

export const createInitialFormTemplateDraft = (
  input: IFormTemplateDraftInput,
): IFormTemplateVersion => normalizeFormTemplateDraft({
  ...input,
  // A SharePoint Draft has a technical revision, but no business release yet.
  version: 0,
  status: "Draft",
});

export const getFormTemplateFamily = (
  versions: readonly IFormTemplateVersion[],
  templateCode: string,
): readonly IFormTemplateVersion[] => {
  const normalizedCode = normalizeTemplateCode(templateCode);
  return versions.filter(
    (template) => normalizeTemplateCode(template.templateCode) === normalizedCode,
  );
};
