export const SUPPORT_ASSET_STATUS = {
  operating: "Operating",
  replaced: "Replaced",
  returned: "Returned",
  retired: "Retired",
} as const;

export const SUPPORT_ASSET_STATUSES = [
  SUPPORT_ASSET_STATUS.operating,
  SUPPORT_ASSET_STATUS.replaced,
  SUPPORT_ASSET_STATUS.returned,
  SUPPORT_ASSET_STATUS.retired,
] as const;

export type SupportAssetStatus = (typeof SUPPORT_ASSET_STATUSES)[number];

export const SUPPORT_ASSET_OPERATING_SHAREPOINT_VALUES = [
  SUPPORT_ASSET_STATUS.operating,
  "Đang hoạt động",
] as const;

const STATUS_BY_NORMALIZED_VALUE: Readonly<Record<string, SupportAssetStatus>> = {
  operating: SUPPORT_ASSET_STATUS.operating,
  "đang hoạt động": SUPPORT_ASSET_STATUS.operating,
  replaced: SUPPORT_ASSET_STATUS.replaced,
  "thay thế": SUPPORT_ASSET_STATUS.replaced,
  "đã thay thế": SUPPORT_ASSET_STATUS.replaced,
  returned: SUPPORT_ASSET_STATUS.returned,
  "trả lại": SUPPORT_ASSET_STATUS.returned,
  "đã trả lại": SUPPORT_ASSET_STATUS.returned,
  retired: SUPPORT_ASSET_STATUS.retired,
  "ngưng sử dụng": SUPPORT_ASSET_STATUS.retired,
  "ngừng hoạt động": SUPPORT_ASSET_STATUS.retired,
};

export function normalizeSupportAssetStatus(value: unknown): SupportAssetStatus | undefined {
  if (typeof value !== "string") return undefined;
  return STATUS_BY_NORMALIZED_VALUE[value.normalize("NFC").trim().toLocaleLowerCase("vi-VN")];
}

export function isOperatingSupportAssetStatus(value: unknown): boolean {
  return normalizeSupportAssetStatus(value) === SUPPORT_ASSET_STATUS.operating;
}

/** Physical values found in live catalogs and legacy data, grouped by domain status. */
export const SUPPORT_ASSET_SHAREPOINT_VALUES: Readonly<Record<SupportAssetStatus, readonly string[]>> = {
  Operating: ["Operating", "Đang hoạt động"],
  Replaced: ["Replaced", "Thay thế", "Đã thay thế"],
  Returned: ["Returned", "Trả lại", "Đã trả lại"],
  Retired: ["Retired", "Ngưng sử dụng", "Ngừng hoạt động"],
};

/** Write only a value actually offered by the target site's Choice field. */
export function selectSupportAssetStatusChoice(status: SupportAssetStatus, choices: readonly string[]): string {
  const choice = choices.find((value) => value === status)
    || choices.find((value) => normalizeSupportAssetStatus(value) === status);
  if (!choice) throw new Error(`Danh mục trạng thái thiết bị chưa cấu hình lựa chọn ${status}.`);
  return choice;
}
