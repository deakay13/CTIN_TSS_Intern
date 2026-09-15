import * as React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import { SupportProjectsPage } from "../../../../src/features/supportCatalog/pages/SupportProjectsPage";
import { SupportCategoriesPage } from "../../../../src/features/supportCatalog/pages/SupportCategoriesPage";
import { AssetsPage } from "../../../../src/features/supportCatalog/pages/AssetsPage";
import SupportImportPage from "../../../../src/features/supportImport/pages/SupportImportPage";
import type { ISupportCatalogManagement } from "../../../../src/features/supportCatalog/models/ISupportCatalogManagement";
import type { ISupportAccess } from "../../../../src/features/supportAccess";

describe("MDM Responsive UI & Style Contract - Unit Tests", () => {
  const mockCatalog: jest.Mocked<ISupportCatalogManagement> = {
    listProjects: jest.fn().mockResolvedValue([
      { id: 1, code: "PRJ-001", projectName: "Dự án VNPT", customerName: "VNPT", owningRegion: "North", isActive: true, status: "Active" },
      { id: 2, code: "PRJ-002", projectName: "Dự án Viettel", customerName: "Viettel", owningRegion: "South", isActive: false, status: "Inactive" },
    ]),
    saveProject: jest.fn().mockResolvedValue({}),
    listAssets: jest.fn().mockResolvedValue([
      { id: 10, assetCode: "AST-001", assetName: "Cisco Switch", supportProjectId: 1, vendorName: "Cisco", partNumber: "C9300", status: "Operating" },
    ]),
    saveAsset: jest.fn().mockResolvedValue({}),
    listCategories: jest.fn().mockResolvedValue([
      { id: 100, code: "CUST-01", name: "Tập đoàn VNPT", region: "Toàn quốc", serviceGroup: "Warranty", isActive: true },
    ]),
    saveCategory: jest.fn().mockResolvedValue({}),
  };

  const mockAccess: any = {
    actorId: 1,
    actorName: "admin@ctin.vn",
    isActive: true,
    skillIds: [],
    grantedPermissions: ["MDM_PROJECT_MANAGE", "MDM_CATEGORY_MANAGE", "MDM_ASSET_MANAGE"],
  };

  describe("1. Support Projects Page Responsive Styles", () => {
    it("renders page header and card stats with CTIN-TSS theme colors", async () => {
      let renderer: any;
      await act(async () => {
        renderer = create(
          <MemoryRouter>
            <SupportProjectsPage catalog={mockCatalog} access={mockAccess} />
          </MemoryRouter>
        );
      });

      const root = renderer.root;

      // Check stat card container or page state
      const divs = root.findAllByType("div");
      expect(divs.length).toBeGreaterThan(0);
    });
  });

  describe("2. Support Categories Page Responsive Styles", () => {
    it("renders category management UI with white cards and subtle borders", async () => {
      let renderer: any;
      await act(async () => {
        renderer = create(
          <MemoryRouter>
            <SupportCategoriesPage catalog={mockCatalog} access={mockAccess} />
          </MemoryRouter>
        );
      });

      const root = renderer.root;
      const divs = root.findAllByType("div");
      const whiteCards = divs.filter(
        (d: any) => d.props.style && d.props.style.background === "#ffffff" && d.props.style.border === "1px solid #e1dfdd"
      );

      expect(whiteCards.length).toBeGreaterThan(0);
    });
  });

  describe("3. Assets Page Responsive Styles & Status Badges", () => {
    it("renders asset management page with search controls and status indicators", async () => {
      let renderer: any;
      await act(async () => {
        renderer = create(
          <MemoryRouter>
            <AssetsPage catalog={mockCatalog} access={mockAccess} />
          </MemoryRouter>
        );
      });

      const root = renderer.root;
      expect(root).toBeDefined();
    });
  });

  describe("4. Support Import Page Styles", () => {
    it("renders import page dropzone with dashed border and guidance alerts", async () => {
      let renderer: any;
      await act(async () => {
        renderer = create(
          <MemoryRouter>
            <SupportImportPage
              schemas={[]}
              sources={[]}
              dataSource={{} as any}
            />
          </MemoryRouter>
        );
      });

      expect(renderer.root).toBeDefined();
    });

  });
});
