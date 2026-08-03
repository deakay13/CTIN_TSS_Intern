import type { IFrmFinding } from "../../models/frmFinding";

const parseDate = (value: string | undefined): number | undefined => {
  if (!value) return undefined;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : Number.NaN;
};

export const validateEffectivePeriod = (
  effectiveFrom: string | undefined,
  effectiveTo: string | undefined,
): readonly IFrmFinding[] => {
  const findings: IFrmFinding[] = [];
  const from = parseDate(effectiveFrom);
  const to = parseDate(effectiveTo);

  if (from !== undefined && Number.isNaN(from)) {
    findings.push({
      code: "INVALID_EFFECTIVE_FROM",
      severity: "blocking",
      fieldCode: "EffectiveFrom",
      message: "Hiệu lực từ không phải là ngày giờ hợp lệ.",
    });
  }
  if (to !== undefined && Number.isNaN(to)) {
    findings.push({
      code: "INVALID_EFFECTIVE_TO",
      severity: "blocking",
      fieldCode: "EffectiveTo",
      message: "Hiệu lực đến không phải là ngày giờ hợp lệ.",
    });
  }
  if (
    from !== undefined &&
    to !== undefined &&
    Number.isFinite(from) &&
    Number.isFinite(to) &&
    to <= from
  ) {
    findings.push({
      code: "INVALID_EFFECTIVE_PERIOD",
      severity: "blocking",
      fieldCode: "EffectiveTo",
      message: "Hiệu lực đến phải muộn hơn Hiệu lực từ.",
    });
  }

  return findings;
};
