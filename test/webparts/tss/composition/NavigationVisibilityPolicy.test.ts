import {
  resolveHiddenSidebarItems,
} from "../../../../src/webparts/tss/composition/NavigationVisibilityPolicy";

describe("resolveHiddenSidebarItems", () => {
  it("hides every permission-bound destination after explicit denial", () => {
    expect(resolveHiddenSidebarItems({
      reportView: false,
      intakeRead: false,
      ticketRead: false,
      rmaRead: false,
      mdmCustomerView: false,
      mdmDeviceView: false,
      mdmProjectView: false,
      mdmTicketChannelView: false,
      mdmImportExecute: false,
      slaView: false,
      frmTemplateView: false,
      admEmployeeRead: false,
      admEmployeeSync: false,
      admTeamManage: false,
      admRoleManage: false,
      admPermissionView: false,
      admRoutingEvaluate: false,
    })).toEqual([
      "dashboard",
      "intakeRequest",
      "tickets",
      "rma",
      "supportCategories",
      "assets",
      "supportProjects",
      "ticketChannels",
      "projectDataImport",
      "slaPolicies",
      "frmTemplates",
      "frmEmailTemplates",
      "admEmployees",
      "admTeams",
      "admTaxonomy",
      "admRbac",
      "admDataScope",
      "admRouting",
    ]);
  });

  it("keeps items visible while a decision is loading or unavailable", () => {
    expect(resolveHiddenSidebarItems({
      reportView: undefined,
      admEmployeeRead: false,
      admEmployeeSync: undefined,
      admRoleManage: undefined,
      admPermissionView: false,
    })).toEqual(["admDataScope"]);
  });

  it("uses the same combined ADM tab permissions as the ADM hub", () => {
    expect(resolveHiddenSidebarItems({
      admEmployeeRead: false,
      admEmployeeSync: true,
      admRoleManage: false,
      admPermissionView: true,
    })).toEqual([]);

    expect(resolveHiddenSidebarItems({
      admEmployeeRead: false,
      admEmployeeSync: false,
      admRoleManage: false,
      admPermissionView: false,
    })).toEqual(["admEmployees", "admRbac", "admDataScope"]);
  });

  it("hides the ticket channel destination before or without a view grant", () => {
    expect(resolveHiddenSidebarItems({ mdmTicketChannelView: false })).toEqual(["ticketChannels"]);
    expect(resolveHiddenSidebarItems({ mdmTicketChannelView: true })).toEqual([]);
    expect(resolveHiddenSidebarItems({ mdmTicketChannelView: undefined })).toEqual([]);
  });

  it("preserves and de-duplicates caller-supplied hidden ids", () => {
    expect(resolveHiddenSidebarItems(
      { ticketRead: false },
      ["custom", "tickets"],
    )).toEqual(["custom", "tickets"]);
  });
});
