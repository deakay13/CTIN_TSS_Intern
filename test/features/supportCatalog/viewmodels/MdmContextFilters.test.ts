import { renderHook } from "../../../helpers/renderHook";
import { useCategoryList } from "../../../../src/features/supportCatalog/viewmodels/useCategoryList";
import { useProjectList } from "../../../../src/features/supportCatalog/viewmodels/useProjectList";
import { useAssetList } from "../../../../src/features/supportCatalog/viewmodels/useAssetList";
import { resolveProjectCustomer } from "../../../../src/features/supportCatalog/helpers/projectCustomerResolver";
import type { ISupportCategory } from "../../../../src/features/supportCatalog/models/ISupportCategory";
import type { ISupportProject } from "../../../../src/features/supportCatalog/models/ISupportProject";
import type { IAsset } from "../../../../src/features/supportCatalog/models/IAsset";

describe("MDM contextual list filters", () => {
  it("filters Customers by exact normalized Customer code and rejects invalid context", async () => {
    const records = [
      { id: 1, code: "KH-001", name: "Khách hàng Một", isActive: true },
      { id: 2, code: "KH-002", name: "Khách hàng Hai", isActive: true },
    ];

    const filtered = await renderHook(
      (props: { invalid: boolean }) =>
        useCategoryList(
          { records },
          { customerCode: " kh-002 ", invalid: props.invalid },
        ),
      { invalid: false },
    );
    expect(filtered.getResult().filteredCategories.map((item) => item.code)).toEqual([
      "KH-002",
    ]);
    expect(filtered.getResult().contextMatchCount).toBe(1);

    await filtered.rerender({ invalid: true });
    expect(filtered.getResult().filteredCategories).toEqual([]);
    expect(filtered.getResult().contextMatchCount).toBe(0);
    filtered.unmount();
  });

  it("filters Projects by the resolved Customer code and intersects both context keys", async () => {
    const categories: ISupportCategory[] = [
      { id: 11, code: "KH-001", name: "Khách hàng Một", isActive: true },
      { id: 22, code: "KH-002", name: "Khách hàng Hai", isActive: true },
      { id: 31, code: "KH-003", name: "Khách hàng Trùng", isActive: true },
      { id: 32, code: "KH-004", name: "Khách hàng Trùng", isActive: true },
    ];
    const projects: ISupportProject[] = [
      {
        id: 101,
        code: "DA-001",
        customerName: "11",
        owningRegion: "North" as ISupportProject["owningRegion"],
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        isActive: true,
      },
      {
        id: 102,
        code: "DA-002",
        customerName: "kh-002",
        owningRegion: "North" as ISupportProject["owningRegion"],
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        isActive: true,
      },
      {
        id: 103,
        code: "DA-003",
        customerName: "Khách hàng Trùng",
        owningRegion: "North" as ISupportProject["owningRegion"],
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        isActive: true,
      },
    ];

    const filtered = await renderHook(
      (context: { customerCode?: string; projectId?: number; invalid?: boolean }) =>
        useProjectList({ records: projects }, categories, context),
      { customerCode: " KH-002 ", projectId: 102 },
    );

    expect(filtered.getResult().filteredProjects.map((item) => item.id)).toEqual([102]);
    expect(filtered.getResult().contextMatchCount).toBe(1);
    expect(filtered.getResult().contextProjectCode).toBe("DA-002");
    expect(resolveProjectCustomer(projects[2], categories)).toBeUndefined();
    filtered.unmount();
  });

  it("filters Projects by a Device linked from the Project lookup side", async () => {
    const projects: ISupportProject[] = [
      {
        id: 101,
        code: "DA-001",
        customerName: "KH-001",
        owningRegion: "North" as ISupportProject["owningRegion"],
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        isActive: true,
        deviceIds: [21, 22],
      },
      {
        id: 102,
        code: "DA-002",
        customerName: "KH-002",
        owningRegion: "North" as ISupportProject["owningRegion"],
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        isActive: true,
        deviceId: 23,
      },
    ];

    const filtered = await renderHook(
      (context: { deviceId?: number; invalid?: boolean }) =>
        useProjectList({ records: projects }, [], context),
      { deviceId: 21 },
    );

    expect(filtered.getResult().filteredProjects.map((item) => item.id)).toEqual([101]);
    expect(filtered.getResult().contextMatchCount).toBe(1);
    filtered.unmount();
  });

  it("filters Devices by an exact Project ID and rejects invalid context", async () => {
    // TSS_Devices has no ProjectId field; the Project -> Device relationship is
    // owned by TSS_Projects.DeviceId, so the association is set on the project
    // (project.deviceId), not on the asset (asset.supportProjectId is not a
    // real SharePoint column and is never populated from Device data).
    const projects: ISupportProject[] = [
      {
        id: 101,
        code: "DA-001",
        customerName: "KH-001",
        owningRegion: "North" as ISupportProject["owningRegion"],
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        isActive: true,
        deviceId: 1,
      },
      {
        id: 102,
        code: "DA-002",
        customerName: "KH-002",
        owningRegion: "North" as ISupportProject["owningRegion"],
        customerServiceStartAt: new Date("2026-01-01"),
        customerServiceEndAt: new Date("2026-12-31"),
        isActive: true,
        deviceIds: [2, 3],
      },
    ];
    const assets: IAsset[] = [
      {
        id: 1,
        assetCode: "TB-001",
        assetName: "Thiết bị Một",
        assetType: "Switch",
        vendorName: "Cisco",
        partNumber: "PN-001",
        status: "Operating",
      },
      {
        id: 2,
        assetCode: "TB-002",
        assetName: "Thiết bị Hai",
        assetType: "Switch",
        vendorName: "Cisco",
        partNumber: "PN-002",
        status: "Operating",
      },
    ];

    const filtered = await renderHook(
      (context: { projectId?: number; invalid?: boolean }) =>
        useAssetList({}, { records: assets }, projects, [], context),
      { projectId: 102 },
    );
    expect(filtered.getResult().filteredAssets.map((item: IAsset) => item.assetCode)).toEqual([
      "TB-002",
    ]);
    expect(filtered.getResult().contextProjectCode).toBe("DA-002");
    expect(filtered.getResult().deviceProjectsMap.get(2)?.map((project: ISupportProject) => project.id)).toEqual([102]);

    await filtered.rerender({ projectId: 102, invalid: true });
    expect(filtered.getResult().filteredAssets).toEqual([]);
    expect(filtered.getResult().contextMatchCount).toBe(0);
    filtered.unmount();
  });
});
