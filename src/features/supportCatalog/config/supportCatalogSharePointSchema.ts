export const SUPPORT_PROJECT_FIELDS = {
  id: "Id",
  code: "Code",
  customerName: "CustomerName",
  owningRegion: "OwningRegion",
  customerServiceStartAt: "CustomerServiceStartAt",
  customerServiceEndAt: "CustomerServiceEndAt",
  vendorServiceStartAt: "VendorServiceStartAt",
  vendorServiceEndAt: "VendorServiceEndAt",
  isActive: "IsActive",
} as const;

export const SEVERITY_FIELDS = {
  id: "Id",
  code: "SeverityCode",
  level: "Level",
} as const;

export const ASSET_FIELDS = {
  id: "Id",
  assetCode: "AssetCode",
  supportProjectId: "SupportProjectId",
  serialNumber: "SerialNumber",
  vendorName: "VendorName",
  partNumber: "PartNumber",
  installationLocation: "InstallationLocation",
  warrantyEndAt: "WarrantyEndAt",
  status: "Status",
} as const;
