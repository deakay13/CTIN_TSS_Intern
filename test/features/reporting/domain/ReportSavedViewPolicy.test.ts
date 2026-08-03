import type { IReportSavedView, IReportSavedViewAccess, IReportSavedViewDraft } from "../../../../src/features/reporting/domain/models/ReportSavedView";
import type { IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import { ReportQueryService } from "../../../../src/features/reporting/services/ReportQueryService";
import ReportSavedViewPolicy from "../../../../src/features/reporting/domain/policies/ReportSavedViewPolicy";

const draft: IReportSavedViewDraft = {
  viewName: "Báo cáo tuần",
  reportType: "Dashboard",
  query: new ReportQueryService().createDefaultQuery(new Date("2026-08-01T10:00:00.000Z")),
};

const view: IReportSavedView = {
  id: 9,
  etag: '"2"',
  viewName: "Báo cáo tuần",
  ownerEmail: "owner@ctin.vn",
  reportType: "Dashboard",
  filterJson: "{}",
};

const access: IReportSavedViewAccess = {
  principalEmail: "owner@ctin.vn",
  canShare: true,
  visibleSharedScopes: ["team:l1"],
};

const snapshot: IReportFilterOptionSnapshot = {
  regions: [],
  customers: [{ id: 11, key: "CUS-A", label: "Customer A", regionKey: "North" }],
  projects: [
    { id: 21, key: "PRJ-A", label: "Project A", customerId: 11 },
    { id: 22, key: "PRJ-B", label: "Project B", customerId: 12 },
  ],
  teams: [{ id: 31, key: "L1", label: "Team L1" }],
  assignees: [
    { id: 41, key: "a@ctin.vn", label: "A", teamIds: [31] },
    { id: 42, key: "b@ctin.vn", label: "B", teamIds: [32] },
  ],
  ticketTypes: [{ key: "Incident", label: "Incident" }],
  severities: [{ id: 51, key: "Critical", label: "Critical" }],
  statuses: [{ key: "Open", label: "Open" }],
  slaStatuses: [{ key: "Breached", label: "Breached" }],
};

describe("ReportSavedViewPolicy", () => {
  it("rejects a non-owner update after normalizing owner email", () => {
    const policy = new ReportSavedViewPolicy();

    expect(() => policy.assertCanUpdate(view, " other@ctin.vn ")).toThrow("FORBIDDEN");
    expect(() => policy.assertCanUpdate({ ...view, ownerEmail: " OWNER@CTIN.VN " }, "owner@ctin.vn"))
      .not.toThrow();
  });

  it.each([
    ["blank stored owner", " ", "owner@ctin.vn"],
    ["blank principal", "owner@ctin.vn", ""],
    ["both normalized identities blank", " \t ", " \r\n "],
  ])("rejects an update with %s", (_caseName, ownerEmail, principalEmail) => {
    const policy = new ReportSavedViewPolicy();

    expect(() => policy.assertCanUpdate({ ...view, ownerEmail }, principalEmail)).toThrow("FORBIDDEN");
  });

  it("requires a bounded name and an authorized exact shared scope", () => {
    const policy = new ReportSavedViewPolicy();

    expect(() => policy.assertCanSave({ ...draft, viewName: " " }, access)).toThrow("INVALID_SAVED_VIEW");
    expect(() => policy.assertCanSave({ ...draft, viewName: "x".repeat(121) }, access)).toThrow("INVALID_SAVED_VIEW");
    expect(() => policy.assertCanSave({ ...draft, sharedScope: "team:l2" }, access)).toThrow("FORBIDDEN");
    expect(() => policy.assertCanSave({ ...draft, sharedScope: "team:l1" }, {
      ...access,
      canShare: false,
    })).toThrow("FORBIDDEN");
    expect(() => policy.assertCanSave({ ...draft, sharedScope: "team:l1" }, access)).not.toThrow();
  });

  it("compares a submitted name exactly with the stored trimmed name", () => {
    const policy = new ReportSavedViewPolicy();

    expect(() => policy.assertNameAvailable("Báo cáo tuần", { ...view, viewName: " Báo cáo tuần " }))
      .toThrow("SAVED_VIEW_NAME_EXISTS");
    expect(() => policy.assertNameAvailable("báo cáo tuần", view)).not.toThrow();
  });

  it("drops stale filter values and mismatched project and assignee children", () => {
    const policy = new ReportSavedViewPolicy();

    expect(policy.sanitizeFilter({
      regionKeys: [],
      customerCodes: ["CUS-A", "Missing"],
      projectCodes: ["PRJ-A", "PRJ-B", "Missing"],
      teamKeys: ["L1", "Missing"],
      assigneeEmails: ["a@ctin.vn", "b@ctin.vn", "missing@ctin.vn"],
      ticketTypeKeys: ["Incident", "Missing"],
      severityKeys: ["Critical", "Missing"],
      statusKeys: ["Open", "Missing"],
      slaStatusKeys: ["Breached", "Missing"],
    }, snapshot)).toEqual({
      regionKeys: [],
      customerCodes: ["CUS-A"],
      projectCodes: ["PRJ-A"],
      teamKeys: ["L1"],
      assigneeEmails: ["a@ctin.vn"],
      ticketTypeKeys: ["Incident"],
      severityKeys: ["Critical"],
      statusKeys: ["Open"],
      slaStatusKeys: ["Breached"],
    });
  });

  it("keeps an assignee in its current team when the option email uses different casing", () => {
    const policy = new ReportSavedViewPolicy();

    expect(policy.sanitizeFilter({
      regionKeys: [],
      customerCodes: [],
      projectCodes: [],
      teamKeys: ["L1"],
      assigneeEmails: ["a@ctin.vn"],
      ticketTypeKeys: [],
      severityKeys: [],
      statusKeys: [],
      slaStatusKeys: [],
    }, {
      ...snapshot,
      assignees: [{ id: 41, key: "A@CTIN.VN", label: "A", teamIds: [31] }],
    })).toMatchObject({
      teamKeys: ["L1"],
      assigneeEmails: ["A@CTIN.VN"],
    });
  });
});
