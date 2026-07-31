export const SUPPORT_PROJECT_FIELDS = {
  id: "Id",
  code: "ProjectCode",
  projectName: "ProjectName",
  customerName: "CustomerId",
  owningRegion: "Region",
  customerServiceStartAt: "ServiceStartDate",
  customerServiceEndAt: "ServiceEndDate",
  vendorServiceStartAt: "VendorServiceStartAt",
  vendorServiceEndAt: "VendorServiceEndAt",
  slaPolicy: "SlaDefinitionId",
  supportTeam: "SupportTeamId",
  isActive: "Status",
} as const;

export const SEVERITY_FIELDS = {
  id: "Id",
  code: "SeverityCode",
  level: "Level",
} as const;

export const ASSET_FIELDS = {
  id: "Id",
  assetCode: "DeviceCode",
  assetName: "DeviceName",
  assetType: "DeviceType",
  techGroup: "TechnologyGroup",
  supportProjectId: "ProjectId",
  customerId: "CustomerId",
  serialNumber: "SerialNumberNormalized",
  vendorName: "VendorName",
  partNumber: "PartNumber",
  installationLocation: "InstallationLocation",
  warrantyStartAt: "SupportStartAt",
  warrantyEndAt: "SupportEndAt",
  status: "Status",
} as const;
