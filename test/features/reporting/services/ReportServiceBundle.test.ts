import { createUnavailableReportRuntimeAccess } from "../../../../src/features/reporting/services/ReportServiceBundle";

describe("ReportServiceBundle", () => {
  it("normalizes the personal Saved View principal while keeping sharing unavailable", () => {
    const access = createUnavailableReportRuntimeAccess("  Reporter@CTIN.VN  ");

    expect(access.savedViews).toEqual({
      principalEmail: "reporter@ctin.vn",
      canShare: false,
      visibleSharedScopes: [],
    });
  });

  it.each(["", " \t\r\n "])(
    "fails closed when the Saved View principal is blank: %j",
    (principalEmail) => {
      expect(() => createUnavailableReportRuntimeAccess(principalEmail)).toThrow(
        "SAVED_VIEW_REQUEST_INVALID",
      );
    },
  );

  it("denies export authorization before any export work can be configured", async () => {
    const access = createUnavailableReportRuntimeAccess("reporter@ctin.vn");

    await expect(access.assertExportAllowed()).rejects.toThrow(
      "REPORT_EXPORT_PERMISSION_UNAVAILABLE",
    );
    expect(access.maximumSynchronousRows).toBeUndefined();
  });
});
