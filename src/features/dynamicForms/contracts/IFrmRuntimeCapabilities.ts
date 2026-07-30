export interface IFrmRuntimeCapabilities {
  canCreateIndependentFormVersions: boolean;
  canCreateIndependentEmailVersions: boolean;
  canPersistAudit: boolean;
}

export const FRM_SHAREPOINT_CAPABILITIES: IFrmRuntimeCapabilities = {
  canCreateIndependentFormVersions: false,
  canCreateIndependentEmailVersions: true,
  canPersistAudit: false,
};

