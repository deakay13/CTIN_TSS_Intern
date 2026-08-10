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
  version: 1,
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

export const findExistingFormTemplateDraft = (
  versions: readonly IFormTemplateVersion[],
  templateCode: string,
): IFormTemplateVersion | undefined => {
  const drafts = getFormTemplateFamily(versions, templateCode)
    .filter((template) => template.status === "Draft");
  if (drafts.length > 1) {
    throw new Error(
      `Mã biểu mẫu '${normalizeTemplateCode(templateCode)}' có nhiều hơn một bản nháp.`,
    );
  }
  return drafts[0] ? normalizeFormTemplateDraft(drafts[0]) : undefined;
};

export const calculateNextFormTemplateVersion = (
  versions: readonly IFormTemplateVersion[],
  templateCode: string,
): number => {
  const family = getFormTemplateFamily(versions, templateCode);
  if (family.length === 0) return 1;
  return Math.max(...family.map((template) => template.version)) + 1;
};

export interface IFormTemplateDraftPlan {
  draft: IFormTemplateVersion;
  reused: boolean;
  source?: IFormTemplateVersion;
}

export const planNextFormTemplateDraft = (
  versions: readonly IFormTemplateVersion[],
  templateCode: string,
): IFormTemplateDraftPlan => {
  const normalizedCode = normalizeTemplateCode(templateCode);
  const family = getFormTemplateFamily(versions, normalizedCode);
  if (family.length === 0) {
    throw new Error(`Không tìm thấy biểu mẫu '${normalizedCode}'.`);
  }

  const existingDraft = findExistingFormTemplateDraft(family, normalizedCode);
  if (existingDraft) {
    return {
      draft: existingDraft,
      reused: true,
    };
  }

  const source = family
    .filter((template) =>
      template.status === "Published" || template.status === "Archived")
    .slice()
    .sort((left, right) => right.version - left.version)[0];
  if (!source) {
    throw new Error(
      `Biểu mẫu '${normalizedCode}' không có phiên bản Published hoặc Archived để tạo bản nháp mới.`,
    );
  }

  return {
    draft: normalizeFormTemplateDraft({
      ...source,
      templateCode: normalizedCode,
      version: calculateNextFormTemplateVersion(family, normalizedCode),
      status: "Draft",
    }),
    reused: false,
    source,
  };
};
