import { createReportRuntimeAccess, createUnavailableReportRuntimeAccess } from "../../../../src/features/reporting/services/ReportServiceBundle";
import type { IReportAuthorizationSnapshot } from "../../../../src/features/reporting/domain/models/ReportAuthorization";

describe("ReportServiceBundle", () => {
  it("normalizes the personal Saved View principal while keeping sharing unavailable", () => {
    const access = createUnavailableReportRuntimeAccess("  Reporter@CTIN.VN  ");

    expect(access.savedViews).toEqual({
      principalEmail: "reporter@ctin.vn",
      canShare: false,
      visibleSharedScopes: [],
      sharedScopeOptions: [],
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
      "REPORT_PERMISSION_DENIED",
    );
    expect(access.maximumSynchronousRows).toBeUndefined();
  });

  describe("createReportRuntimeAccess", () => {
    const defaultDecisions = {
      "report.saved_view.share": { allowed: false, scope: { fingerprint: "a" } },
    } as any;

    it("filters out options with keys not in visibleSharedScopes", () => {
      const snapshot: IReportAuthorizationSnapshot = {
        principalEmail: "test@ctin.vn",
        decisions: {
          ...defaultDecisions,
          "report.saved_view.share": { allowed: true, scope: { fingerprint: "a" } },
        },
      };
      const access = createReportRuntimeAccess(snapshot, ["valid-token"], undefined, [
        { key: "valid-token", text: "Valid" },
        { key: "invalid-token", text: "Invalid" }
      ]);
      expect(access.savedViews.sharedScopeOptions).toEqual([
        { key: "valid-token", text: "Valid" }
      ]);
    });

    it("filters out empty options", () => {
      const snapshot: IReportAuthorizationSnapshot = {
        principalEmail: "test@ctin.vn",
        decisions: {
          ...defaultDecisions,
          "report.saved_view.share": { allowed: true, scope: { fingerprint: "a" } },
        },
      };
      const access = createReportRuntimeAccess(snapshot, ["token1", "token2"], undefined, [
        { key: "token1", text: "" },
        { key: "   ", text: "Invalid" },
        { key: "token2", text: "Valid" }
      ]);
      expect(access.savedViews.sharedScopeOptions).toEqual([
        { key: "token2", text: "Valid" }
      ]);
    });

    it("deduplicates options by key", () => {
      const snapshot: IReportAuthorizationSnapshot = {
        principalEmail: "test@ctin.vn",
        decisions: {
          ...defaultDecisions,
          "report.saved_view.share": { allowed: true, scope: { fingerprint: "a" } },
        },
      };
      const access = createReportRuntimeAccess(snapshot, ["token1"], undefined, [
        { key: "token1", text: "First" },
        { key: "token1", text: "Second" }
      ]);
      expect(access.savedViews.sharedScopeOptions).toHaveLength(1);
    });

    it("returns empty options when report.saved_view.share is denied", () => {
      const snapshot: IReportAuthorizationSnapshot = {
        principalEmail: "test@ctin.vn",
        decisions: {
          ...defaultDecisions,
          "report.saved_view.share": { allowed: false, scope: { fingerprint: "a" } },
        },
      };
      const access = createReportRuntimeAccess(snapshot, ["token1"], undefined, [
        { key: "token1", text: "Valid" }
      ]);
      expect(access.savedViews.sharedScopeOptions).toEqual([]);
      expect(access.savedViews.visibleSharedScopes).toEqual(["token1"]);
    });

    it("preserves maximumSynchronousRows correctly", () => {
       const snapshot: IReportAuthorizationSnapshot = {
        principalEmail: "test@ctin.vn",
        decisions: defaultDecisions,
      };
      const access = createReportRuntimeAccess(snapshot, [], 100);
      expect(access.maximumSynchronousRows).toBe(100);
    });
  });
});
