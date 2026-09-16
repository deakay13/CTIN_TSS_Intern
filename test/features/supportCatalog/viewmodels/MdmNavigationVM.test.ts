import {
  MDM_PERMISSION_ACTION_CODES,
  type MdmPermissionActionCode,
} from "../../../../src/features/supportCatalog/constants";
import type { IMdmAccessSnapshot } from "../../../../src/features/supportCatalog/services/MdmAccessService";
import {
  buildMdmDestinationAccess,
  buildMdmNavigationItems,
} from "../../../../src/features/supportCatalog/viewmodels/useMdmNavigationVM";

const accessFor = (
  allowed: readonly MdmPermissionActionCode[],
): IMdmAccessSnapshot =>
  ({
    can: (action: MdmPermissionActionCode) => allowed.indexOf(action) >= 0,
  } as IMdmAccessSnapshot);

describe("buildMdmNavigationItems", () => {
  it("returns permitted destinations in business order and uses the compact Project label", () => {
    const items = buildMdmNavigationItems(
      "/support-projects",
      accessFor([
        MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
      ]),
    );

    expect(items.map((item) => item.key)).toEqual([
      "supportCategories",
      "supportProjects",
      "assets",
    ]);
    expect(items.map((item) => item.label)).toEqual([
      "Khách hàng",
      "Dự án",
      "Thiết bị",
    ]);
    expect(items.find((item) => item.isActive)?.key).toBe("supportProjects");
  });

  it("does not expose the retired Import route", () => {
    const items = buildMdmNavigationItems(
      "/import-reconciliation",
      accessFor([MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW]),
    );

    expect(items.map((item) => item.key)).toEqual(["supportCategories"]);
    expect(items.some((item) => item.path === "/import-reconciliation")).toBe(false);
  });

  it("shows the ticket-channel destination only with its view permission", () => {
    const visible = buildMdmNavigationItems(
      "/ticket-channels",
      accessFor([MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_VIEW]),
    );
    const manageOnly = buildMdmNavigationItems(
      "/ticket-channels",
      accessFor([MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_MANAGE]),
    );

    expect(visible).toEqual([expect.objectContaining({
      key: "ticketChannels",
      path: "/ticket-channels",
      label: "Kênh tiếp nhận",
      isActive: true,
    })]);
    expect(manageOnly).toEqual([]);
  });

  it("exposes exact record-link destination flags without leaking RBAC into pages", () => {
    expect(
      buildMdmDestinationAccess(
        accessFor([
          MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
          MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
          MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE,
          MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
        ]),
      ),
    ).toEqual({
      canViewCustomers: true,
      canViewProjects: true,
      canViewDevices: true,
      canCreateProjects: true,
      canCreateDevices: false,
    });
  });

  it("requires both destination view and manage rights for guided creation", () => {
    expect(
      buildMdmDestinationAccess(
        accessFor([MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE]),
      ).canCreateDevices,
    ).toBe(false);
  });
});
