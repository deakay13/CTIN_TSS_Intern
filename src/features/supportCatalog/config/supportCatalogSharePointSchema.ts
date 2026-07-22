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

export const SLA_POLICY_FIELDS = {
  id: "Id",
  code: "Code",
  supportProjectId: "SupportProjectId",
  severity: "Severity",
  calendarType: "CalendarType",
  responseMinutes: "ResponseMinutes",
  onsiteMinutes: "OnsiteMinutes",
  workaroundMinutes: "WorkaroundMinutes",
  resolutionMinutes: "ResolutionMinutes",
  updateMinutes: "UpdateMinutes",
  warningPercent: "WarningPercent",
  riskPercent: "RiskPercent",
  version: "Version",
  isActive: "IsActive",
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
