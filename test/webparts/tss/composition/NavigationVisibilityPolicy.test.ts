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
      admIntakeEmailExclusions: false,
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
      "admIntakeEmailExclusions",
    ]);
  });

  it("keeps core operation items visible while loading, but hides privileged destinations under zero-trust", () => {
    expect(resolveHiddenSidebarItems({
      reportView: undefined,
      ticketRead: undefined,
      intakeRead: undefined,
      mdmCustomerView: undefined,
      rmaRead: undefined,
      slaView: undefined,
      mdmImportExecute: undefined,
      admEmployeeRead: undefined,
      admEmployeeSync: undefined,
      admTeamManage: undefined,
      admRoleManage: undefined,
      admPermissionView: undefined,
      admRoutingEvaluate: undefined,
      admIntakeEmailExclusions: undefined,
    })).toEqual([
      "rma",
      "projectDataImport",
      "slaPolicies",
      "admEmployees",
      "admTeams",
      "admTaxonomy",
      "admRbac",
      "admDataScope",
      "admRouting",
      "admIntakeEmailExclusions",
    ]);
  });

  it("reveals privileged destinations when explicitly granted", () => {
    expect(resolveHiddenSidebarItems({
      rmaRead: true,
      slaView: true,
      mdmImportExecute: true,
      admEmployeeRead: true,
      admTeamManage: true,
      admRoleManage: true,
      admPermissionView: true,
      admRoutingEvaluate: true,
      admIntakeEmailExclusions: true,
    })).toEqual([]);
  });

  it("uses the same combined ADM tab permissions as the ADM hub", () => {
    expect(resolveHiddenSidebarItems({
      admEmployeeRead: false,
      admEmployeeSync: true,
      admRoleManage: false,
      admPermissionView: true,
      admTeamManage: true,
      admRoutingEvaluate: true,
      admIntakeEmailExclusions: true,
      rmaRead: true,
      slaView: true,
      mdmImportExecute: true,
    })).toEqual([]);

    expect(resolveHiddenSidebarItems({
      admEmployeeRead: false,
      admEmployeeSync: false,
      admRoleManage: false,
      admPermissionView: false,
      admTeamManage: true,
      admRoutingEvaluate: true,
      admIntakeEmailExclusions: true,
      rmaRead: true,
      slaView: true,
      mdmImportExecute: true,
    })).toEqual(["admEmployees", "admRbac", "admDataScope"]);
  });

  it("hides the ticket channel destination before or without a view grant", () => {
    expect(resolveHiddenSidebarItems({
      mdmTicketChannelView: false,
      rmaRead: true,
      slaView: true,
      mdmImportExecute: true,
      admEmployeeRead: true,
      admTeamManage: true,
      admRoleManage: true,
      admPermissionView: true,
      admRoutingEvaluate: true,
      admIntakeEmailExclusions: true,
    })).toEqual(["ticketChannels"]);
    expect(resolveHiddenSidebarItems({
      mdmTicketChannelView: true,
      rmaRead: true,
      slaView: true,
      mdmImportExecute: true,
      admEmployeeRead: true,
      admTeamManage: true,
      admRoleManage: true,
      admPermissionView: true,
      admRoutingEvaluate: true,
      admIntakeEmailExclusions: true,
    })).toEqual([]);
    expect(resolveHiddenSidebarItems({
      mdmTicketChannelView: undefined,
      rmaRead: true,
      slaView: true,
      mdmImportExecute: true,
      admEmployeeRead: true,
      admTeamManage: true,
      admRoleManage: true,
      admPermissionView: true,
      admRoutingEvaluate: true,
      admIntakeEmailExclusions: true,
    })).toEqual([]);
  });

  it("preserves and de-duplicates caller-supplied hidden ids", () => {
    expect(resolveHiddenSidebarItems(
      {
        ticketRead: false,
        rmaRead: true,
        slaView: true,
        mdmImportExecute: true,
        admEmployeeRead: true,
        admTeamManage: true,
        admRoleManage: true,
        admPermissionView: true,
        admRoutingEvaluate: true,
        admIntakeEmailExclusions: true,
      },
      ["custom", "tickets"],
    )).toEqual(["custom", "tickets"]);
  });
});
