import ReportSavedViewMapper from "../../../../src/features/reporting/repositories/ReportSavedViewMapper";

describe("ReportSavedViewMapper", () => {
  it("maps the approved Saved View projection and preserves its ETag", () => {
    const result = new ReportSavedViewMapper().map({
      Id: 9,
      "@odata.etag": '"2"',
      ViewName: "Báo cáo tuần",
      Owner: { Id: 42, EMail: "owner@ctin.vn" },
      ReportType: "Dashboard",
      FilterJson: "{\"schemaVersion\":1}",
      SharedScope: null,
    });

    expect(result).toEqual({
      id: 9,
      etag: '"2"',
      viewName: "Báo cáo tuần",
      ownerEmail: "owner@ctin.vn",
      reportType: "Dashboard",
      filterJson: "{\"schemaVersion\":1}",
      sharedScope: undefined,
    });
  });

  it("rejects a saved view whose Owner projection is missing an email", () => {
    expect(() => new ReportSavedViewMapper().map({
      Id: 9,
      "@odata.etag": '"2"',
      ViewName: "Báo cáo tuần",
      Owner: { Id: 42 },
      ReportType: "Dashboard",
      FilterJson: "{\"schemaVersion\":1}",
    })).toThrow("SAVED_VIEW_SOURCE_INVALID");
  });
});
