export interface IFrmRuntimeCapabilities {
  canCreateIndependentFormVersions: boolean;
  canPersistAudit: boolean;
  canPublishTemplates: boolean;
}

export const FRM_SHAREPOINT_CAPABILITIES: IFrmRuntimeCapabilities = {
  canCreateIndependentFormVersions: true,
  canPersistAudit: false,
  canPublishTemplates: true,
};

export const FRM_MOCK_CAPABILITIES: IFrmRuntimeCapabilities = {
  canCreateIndependentFormVersions: true,
  canPersistAudit: false,
  canPublishTemplates: true,
};
