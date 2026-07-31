export interface IFrmRuntimeCapabilities {
  canCreateIndependentFormVersions: boolean;
  canCreateIndependentEmailVersions: boolean;
  canPersistAudit: boolean;
}

export const FRM_SHAREPOINT_CAPABILITIES: IFrmRuntimeCapabilities = {
  canCreateIndependentFormVersions: true,
  canCreateIndependentEmailVersions: true,
  canPersistAudit: false,
};

export const FRM_MOCK_CAPABILITIES: IFrmRuntimeCapabilities = {
  canCreateIndependentFormVersions: true,
  canCreateIndependentEmailVersions: true,
  canPersistAudit: false,
};
