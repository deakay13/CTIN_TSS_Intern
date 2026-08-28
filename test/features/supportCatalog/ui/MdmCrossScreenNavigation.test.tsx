import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Link, MemoryRouter, useLocation } from "react-router-dom";

import { SupportCategoriesPage } from "../../../../src/features/supportCatalog/pages/SupportCategoriesPage";
import { SupportProjectsPage } from "../../../../src/features/supportCatalog/pages/SupportProjectsPage";
import { AssetsPage } from "../../../../src/features/supportCatalog/pages/AssetsPage";
import { MdmAccessProvider } from "../../../../src/features/supportCatalog/ui/MdmAccessContext";
import type { MdmAccessService } from "../../../../src/features/supportCatalog/services/MdmAccessService";
import {
  MDM_PERMISSION_ACTION_CODES,
  type MdmPermissionActionCode,
} from "../../../../src/features/supportCatalog/constants";
import type { ISupportProject } from "../../../../src/features/supportCatalog/models/ISupportProject";
import type { IAsset } from "../../../../src/features/supportCatalog/models/IAsset";
import type { ISupportCatalogManagement } from "../../../../src/features/supportCatalog/models/ISupportCatalogManagement";
import { ProjectMetricCards } from "../../../../src/features/supportCatalog/components/ProjectManager/ProjectMetricCards";
import { flushPromises } from "../../../helpers/renderHook";

initializeIcons(undefined, { disableWarnings: true });

const LocationProbe: React.FC = () => {
  const location = useLocation();
  return <output data-location="true">{`${location.pathname}${location.search}`}</output>;
};

const createAccessService = (
  allowed: readonly MdmPermissionActionCode[],
): MdmAccessService =>
  ({
    resolve: jest.fn().mockResolvedValue({
      context: {
        userEmail: "tester@ctin.vn",
        m365GroupIds: [],
        supportTeamKeys: [],
      },
      evaluations: {},
      hasAnyAccess: allowed.length > 0,
      can: (action: MdmPermissionActionCode) => allowed.includes(action),
      require: (action: MdmPermissionActionCode) => {
        if (!allowed.includes(action)) throw new Error("FORBIDDEN");
      },
    }),
  } as unknown as MdmAccessService);

const renderWithAccess = async (
  page: React.ReactElement,
  allowed: readonly MdmPermissionActionCode[],
  initialEntry: string,
): Promise<ReactTestRenderer> => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <MemoryRouter
        initialEntries={[initialEntry]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <MdmAccessProvider
          service={createAccessService(allowed)}
          userEmail="tester@ctin.vn"
        >
          {page}
          <LocationProbe />
        </MdmAccessProvider>
      </MemoryRouter>,
    );
    await flushPromises();
  });
  await act(async () => {
    await flushPromises();
  });
  return renderer;
};

const projects: ISupportProject[] = [
  {
    id: 201,
    code: "DA-001",
    customerName: "KH-001",
    customerCode: "KH-001",
    owningRegion: "North" as ISupportProject["owningRegion"],
    customerServiceStartAt: new Date("2026-01-01"),
    customerServiceEndAt: new Date("2026-12-31"),
    isActive: true,
  },
  {
    id: 202,
    code: "DA-002",
    customerName: "KH-002",
    customerCode: "KH-002",
    owningRegion: "North" as ISupportProject["owningRegion"],
    customerServiceStartAt: new Date("2026-01-01"),
    customerServiceEndAt: new Date("2026-12-31"),
    isActive: true,
  },
];

const assets: IAsset[] = [
  {
    id: 1,
    assetCode: "TB-201",
    assetName: "Thiết bị Dự án Một",
    assetType: "Switch",
    supportProjectId: 201,
    projectCode: "DA-001",
    vendorName: "Cisco",
    partNumber: "PN-201",
    status: "Operating",
  },
  {
    id: 2,
    assetCode: "TB-202",
    assetName: "Thiết bị Dự án Hai",
    assetType: "Switch",
    supportProjectId: 202,
    projectCode: "DA-002",
    vendorName: "Cisco",
    partNumber: "PN-202",
    status: "Operating",
  },
];

describe("MDM cross-screen navigation", () => {
  it("only renders the Customer-to-Project link when the destination is permitted", async () => {
    const categories = [
      { id: 1, code: "KH-002", name: "Khách hàng Hai", isActive: true },
    ];
    const allowed = await renderWithAccess(
      <SupportCategoriesPage categories={categories} />,
      [
        MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
      ],
      "/support-categories",
    );

    const link = allowed.root
      .findAllByType(Link)
      .find((candidate) => candidate.props["aria-label"] === "Xem Dự án của Khách hàng KH-002");
    expect(link?.props.to).toBe("/support-projects?customerCode=KH-002");
    allowed.unmount();

    const denied = await renderWithAccess(
      <SupportCategoriesPage categories={categories} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW],
      "/support-categories",
    );
    expect(
      denied.root
        .findAllByType(Link)
        .some((candidate) => candidate.props.to === "/support-projects?customerCode=KH-002"),
    ).toBe(false);
    denied.unmount();
  });

  it("applies both Project context filters and clears only MDM-owned query keys", async () => {
    const renderer = await renderWithAccess(
      <SupportProjectsPage projects={projects} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW],
      "/support-projects?projectId=202&view=compact",
    );

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("DA-002");
    expect(output).not.toContain("DA-001");
    expect(renderer.root.findByType(ProjectMetricCards).props.totalCount).toBe(1);

    const clearButton = renderer.root
      .findAllByType("button")
      .find((button) => button.children.includes("Xóa bộ lọc"));
    expect(clearButton).toBeDefined();
    act(() => clearButton!.props.onClick());
    expect(renderer.root.findByProps({ "data-location": "true" }).children).toEqual([
      "/support-projects?view=compact",
    ]);
    renderer.unmount();
  });

  it("links a read-only Project to its Customer when the destination is permitted", async () => {
    const renderer = await renderWithAccess(
      <SupportProjectsPage projects={[projects[1]]} />,
      [
        MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
      ],
      "/support-projects",
    );

    expect(
      renderer.root
        .findAllByType(Link)
        .some((candidate) => candidate.props.to === "/support-categories?customerCode=KH-002"),
    ).toBe(true);
    renderer.unmount();
  });

  it("links a managed Project to its Device and uniquely resolved Customer only when permitted", async () => {
    const catalog: jest.Mocked<ISupportCatalogManagement> = {
      listProjects: jest.fn().mockResolvedValue([projects[1]]),
      saveProject: jest.fn(),
      listAssets: jest.fn().mockResolvedValue([]),
      saveAsset: jest.fn(),
      listCategories: jest.fn().mockResolvedValue([
        {
          id: 2,
          code: "KH-002",
          name: "Khách hàng Hai",
          isActive: true,
        },
      ]),
      saveCategory: jest.fn(),
    };
    const allowed = await renderWithAccess(
      <SupportProjectsPage catalog={catalog} />,
      [
        MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW,
      ],
      "/support-projects?customerCode=KH-002",
    );
    const destinations = allowed.root
      .findAllByType(Link)
      .map((candidate) => candidate.props.to);
    expect(destinations).toContain("/assets?projectId=202");
    expect(destinations).toContain("/support-categories?customerCode=KH-002");
    allowed.unmount();

    const denied = await renderWithAccess(
      <SupportProjectsPage catalog={catalog} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW],
      "/support-projects?customerCode=KH-002",
    );
    const deniedDestinations = denied.root
      .findAllByType(Link)
      .map((candidate) => String(candidate.props.to));
    expect(deniedDestinations.some((to) => to.indexOf("/assets") === 0)).toBe(false);
    expect(
      deniedDestinations.some(
        (to) => to.indexOf("/support-categories") === 0,
      ),
    ).toBe(false);
    expect(JSON.stringify(denied.toJSON())).toContain("DA-002");
    denied.unmount();
  });

  it("filters Devices by Project and links the visible Project only when allowed", async () => {
    const renderer = await renderWithAccess(
      <AssetsPage assets={assets} />,
      [
        MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW,
        MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW,
      ],
      "/assets?projectId=202",
    );

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("TB-202");
    expect(output).not.toContain("TB-201");
    expect(
      renderer.root
        .findAllByType(Link)
        .some((candidate) => candidate.props.to === "/support-projects?projectId=202"),
    ).toBe(true);
    expect(
      renderer.root
        .findAllByType(Link)
        .some(
          (candidate) =>
            candidate.props["aria-label"] === "Xem Dự án của Thiết bị TB-202" &&
            candidate.props.to === "/support-projects?projectId=202",
        ),
    ).toBe(true);

    const clearButton = renderer.root
      .findAllByType("button")
      .find((button) => button.children.includes("Xóa bộ lọc"));
    act(() => clearButton!.props.onClick());
    expect(renderer.root.findByProps({ "data-location": "true" }).children).toEqual([
      "/assets",
    ]);
    renderer.unmount();

    const denied = await renderWithAccess(
      <AssetsPage assets={assets} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW],
      "/assets?projectId=202",
    );
    expect(
      denied.root
        .findAllByType(Link)
        .some((candidate) => candidate.props.to === "/support-projects?projectId=202"),
    ).toBe(false);
    expect(JSON.stringify(denied.toJSON())).toContain("DA-002");
    denied.unmount();
  });

  it("uses the same non-fatal recovery for malformed and unmatched Device context", async () => {
    const visibleAssets = [assets[0]];
    const malformed = await renderWithAccess(
      <AssetsPage assets={visibleAssets} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW],
      "/assets?projectId=abc",
    );
    const malformedOutput = JSON.stringify(malformed.toJSON());
    expect(malformedOutput).toContain("Liên kết bộ lọc không hợp lệ");
    expect(malformedOutput).not.toContain("TB-201");
    expect(
      malformed.root
        .findAllByType("button")
        .some((button) => button.children.includes("Xem tất cả")),
    ).toBe(true);
    malformed.unmount();

    const unmatched = await renderWithAccess(
      <AssetsPage assets={visibleAssets} />,
      [MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW],
      "/assets?projectId=999",
    );
    const unmatchedOutput = JSON.stringify(unmatched.toJSON());
    expect(unmatchedOutput).toContain("Không tìm thấy thiết bị theo liên kết");
    expect(unmatchedOutput).not.toContain("TB-201");
    expect(
      unmatched.root
        .findAllByType("button")
        .some((button) => button.children.includes("Xem tất cả")),
    ).toBe(true);
    unmatched.unmount();
  });
});
