import type {
  IIntakeEmailExclusionDraft,
  IIntakeEmailExclusionMatch,
  IIntakeEmailExclusionRule,
  INormalizedIntakeEmailExclusionDraft,
  IntakeEmailExclusionMatchType,
} from "../models/IntakeEmailExclusion";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const DOMAIN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const normalizeText = (value: string): string => value.trim().toLowerCase();

const normalizeValue = (
  matchType: IntakeEmailExclusionMatchType,
  rawValue: string,
): string => {
  const value = normalizeText(rawValue);

  if (matchType === "Email") {
    if (!EMAIL_PATTERN.test(value)) {
      throw new Error("Email không hợp lệ.");
    }
    return value;
  }

  const domain = value.replace(/^@+/, "").replace(/^\.+|\.+$/g, "");
  if (!DOMAIN_PATTERN.test(domain)) {
    throw new Error("Tên miền không hợp lệ.");
  }
  return domain;
};

export const buildIntakeEmailExclusionNormalizedKey = (
  matchType: IntakeEmailExclusionMatchType,
  value: string,
): string => `${matchType}:${value}`;

export const normalizeIntakeEmailExclusionDraft = (
  draft: IIntakeEmailExclusionDraft,
): INormalizedIntakeEmailExclusionDraft => {
  const value = normalizeValue(draft.matchType, draft.value);
  return {
    matchType: draft.matchType,
    value,
    isActive: draft.isActive,
    note: draft.note?.trim() || undefined,
    normalizedKey: buildIntakeEmailExclusionNormalizedKey(
      draft.matchType,
      value,
    ),
  };
};

export const assertUniqueIntakeEmailExclusion = (
  draft: INormalizedIntakeEmailExclusionDraft,
  rules: readonly IIntakeEmailExclusionRule[],
  currentId?: number,
): void => {
  if (
    rules.some(
      (rule) =>
        rule.id !== currentId && rule.normalizedKey === draft.normalizedKey,
    )
  ) {
    throw new Error("Quy tắc đã tồn tại.");
  }
};

export const getIntakeEmailExclusionRedundancyWarning = (
  draft: IIntakeEmailExclusionDraft,
  rules: readonly IIntakeEmailExclusionRule[],
): string | undefined => {
  let normalized: INormalizedIntakeEmailExclusionDraft;
  try {
    normalized = normalizeIntakeEmailExclusionDraft(draft);
  } catch (_) {
    return undefined;
  }

  if (normalized.matchType !== "Email") return undefined;
  const domain = normalized.value.split("@")[1];
  const covered = rules.some(
    (rule) =>
      rule.isActive &&
      rule.matchType === "Domain" &&
      (domain === rule.value || domain.endsWith(`.${rule.value}`)),
  );
  return covered
    ? "Email này đã được bao phủ bởi một quy tắc tên miền đang hoạt động."
    : undefined;
};

export const matchIntakeEmailExclusion = (
  senderEmail: string,
  rules: readonly IIntakeEmailExclusionRule[],
  intakeId = 0,
): IIntakeEmailExclusionMatch | undefined => {
  const email = normalizeText(senderEmail || "");
  if (!EMAIL_PATTERN.test(email)) return undefined;

  const domain = email.split("@")[1];
  const matches = rules.filter((rule) => {
    if (!rule.isActive) return false;
    if (rule.matchType === "Email") return rule.value === email;
    return domain === rule.value || domain.endsWith(`.${rule.value}`);
  });

  matches.sort((left, right) => {
    if (left.matchType !== right.matchType) {
      return left.matchType === "Email" ? -1 : 1;
    }
    return right.value.length - left.value.length;
  });

  const rule = matches[0];
  if (!rule) return undefined;
  return {
    intakeId,
    ruleId: rule.id,
    matchType: rule.matchType,
    value: rule.value,
    label:
      rule.matchType === "Email"
        ? `Khớp email: ${rule.value}`
        : `Khớp tên miền: ${rule.value}`,
  };
};
