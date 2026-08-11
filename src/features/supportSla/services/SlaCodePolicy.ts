/** SLA catalog codes must use the technical SLA-x format. */
const SLA_CODE_PATTERN = /^SLA-[A-Z0-9_]+(?:-[A-Z0-9_]+)*$/;

export const normalizeSlaCode = (code: string): string => {
  const normalized = code.trim().toUpperCase();
  if (!normalized || !SLA_CODE_PATTERN.test(normalized)) {
    throw new Error(
      "Mã SLA chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới.",
    );
  }
  return normalized;
};

export class SlaCodeAlreadyExistsError extends Error {
  public constructor(code: string) {
    super(
      `Mã SLA '${normalizeSlaCode(code)}' đã tồn tại. ` +
      "Hãy cập nhật item SLA hiện tại.",
    );
    this.name = "SlaCodeAlreadyExistsError";
  }
}
