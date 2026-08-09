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

export const buildSlaCodeVersion = (
  code: string,
  version: number,
): string => {
  if (!Number.isInteger(version) || version <= 0) {
    throw new Error("VersionSLA phải là số nguyên dương.");
  }
  return `${normalizeSlaCode(code)}-${version}`;
};

export class SlaCodeAlreadyExistsError extends Error {
  public constructor(code: string) {
    super(
      `Mã SLA '${normalizeSlaCode(code)}' đã tồn tại. ` +
      "Hãy dùng chức năng Tạo version mới.",
    );
    this.name = "SlaCodeAlreadyExistsError";
  }
}

export class SlaCodeVersionConflictError extends Error {
  public constructor(versionKey: string) {
    super(
      `Version SLA '${versionKey}' đã tồn tại. Dữ liệu có thể vừa được ` +
      "người khác publish; hãy tải lại danh sách và thử lại.",
    );
    this.name = "SlaCodeVersionConflictError";
  }
}
