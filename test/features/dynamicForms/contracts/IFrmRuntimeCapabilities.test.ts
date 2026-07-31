import {
  FRM_MOCK_CAPABILITIES,
  FRM_SHAREPOINT_CAPABILITIES,
} from "@features/dynamicForms";

describe("IFrmRuntimeCapabilities", () => {
  it("verifies FRM_MOCK_CAPABILITIES settings", () => {
    expect(FRM_MOCK_CAPABILITIES).toEqual({
      canCreateIndependentFormVersions: true,
      canCreateIndependentEmailVersions: true,
      canPersistAudit: false,
      canPublishTemplates: true,
    });
  });

  it("verifies FRM_SHAREPOINT_CAPABILITIES settings", () => {
    expect(FRM_SHAREPOINT_CAPABILITIES).toEqual({
      canCreateIndependentFormVersions: true,
      canCreateIndependentEmailVersions: true,
      canPersistAudit: false,
      canPublishTemplates: true,
    });
  });
});
