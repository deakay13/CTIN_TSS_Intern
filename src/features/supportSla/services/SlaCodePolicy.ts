export const normalizeSlaCode = (code: string): string => {
  const normalized = code.trim();
  if (!normalized) throw new Error("Mã SLA không được để trống.");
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
