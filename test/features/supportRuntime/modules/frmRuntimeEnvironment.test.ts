import {
  FrmConfigurationError,
  isLocalhostOrWorkbench,
  normalizeFrmRuntimeMode,
  validateMockEnvironment,
} from "@features/supportRuntime/modules/frmRuntimeEnvironment";

describe("frmRuntimeEnvironment", () => {
  describe("normalizeFrmRuntimeMode", () => {
    it("normalizes sharepoint case-insensitively with whitespace and rejects mock", () => {
      expect(() => normalizeFrmRuntimeMode(" mock ")).toThrow(FrmConfigurationError);
      expect(normalizeFrmRuntimeMode("SHAREPOINT")).toBe("sharepoint");
    });

    it("throws FrmConfigurationError for invalid data source values", () => {
      expect(() => normalizeFrmRuntimeMode("invalid")).toThrow(
        FrmConfigurationError,
      );
      expect(() => normalizeFrmRuntimeMode("")).toThrow(
        "phải là 'sharepoint'",
      );
    });
  });

  describe("isLocalhostOrWorkbench", () => {
    it("returns true for localhost, 127.0.0.1, or workbench.aspx", () => {
      expect(isLocalhostOrWorkbench({ hostname: "localhost" })).toBe(true);
      expect(isLocalhostOrWorkbench({ hostname: "127.0.0.1" })).toBe(true);
      expect(
        isLocalhostOrWorkbench({
          hostname: "site.sharepoint.com",
          pathname: "/sites/test/_layouts/15/workbench.aspx",
        }),
      ).toBe(true);
    });

    it("returns false for production site pages or pathnames not ending with workbench.aspx", () => {
      expect(
        isLocalhostOrWorkbench({
          hostname: "ctinhn.sharepoint.com",
          pathname: "/sites/ho-tro-ky-thuat/SitePages/Home.aspx",
        }),
      ).toBe(false);
      expect(
        isLocalhostOrWorkbench({
          hostname: "ctinhn.sharepoint.com",
          pathname: "/workbench.aspx/extra/path",
        }),
      ).toBe(false);
      expect(isLocalhostOrWorkbench()).toBe(false);
    });
  });

  describe("validateMockEnvironment", () => {
    it("delegates to isLocalhostOrWorkbench", () => {
      expect(validateMockEnvironment({ hostname: "localhost" })).toBe(true);
      expect(
        validateMockEnvironment({ hostname: "ctinhn.sharepoint.com", pathname: "/SitePages/Home.aspx" }),
      ).toBe(false);
    });
  });
});
