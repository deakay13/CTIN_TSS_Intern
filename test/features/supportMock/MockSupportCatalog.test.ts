import MockJsonStore, { type IKeyValueStore } from "@features/supportMock/MockJsonStore";
import MockSupportCatalog from "@features/supportMock/MockSupportCatalog";
import SupportProjectService from "@features/supportCatalog/services/SupportProjectService";
import type { ISupportProject } from "@features/supportCatalog/models/ISupportProject";

class MemoryStore implements IKeyValueStore {
  private readonly values = new Map<string, string>();

  public get(key: string): string | undefined { return this.values.get(key); }
  public set(key: string, value: string): void { this.values.set(key, value); }
}

const seedProject: ISupportProject = {
  id: 1,
  code: "HTKT-N-01",
  customerName: "Khách hàng Bắc",
  owningRegion: "North",
  customerServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
  customerServiceEndAt: new Date("2026-12-31T00:00:00.000Z"),
  isActive: true,
};

const allowAllAuthorizer = { require: jest.fn() };

describe("MockSupportCatalog", () => {
  it("notifies runtime consumers after catalog data changes", async () => {
const catalog = new MockSupportCatalog(new Map<string, string>(), {
      projects: [seedProject],
      assets: [],
      categories: [],
    });
    const listener = jest.fn();
    catalog.subscribe(listener);

    await catalog.saveCategory({ code: "NETWORK", name: "Network", isActive: true });

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("persists a validated support project and rehydrates its service dates", async () => {
    const storage = new MemoryStore();
    const catalog = new MockSupportCatalog(storage, { projects: [seedProject], assets: [], categories: [] });
    const service = new SupportProjectService(catalog, allowAllAuthorizer);

    const created = await service.save({
      code: " htkt-c-01 ",
      customerName: " Khách hàng Trung ",
      owningRegion: "Central",
      customerServiceStartAt: new Date("2026-02-01T00:00:00.000Z"),
      customerServiceEndAt: new Date("2026-12-31T00:00:00.000Z"),
      isActive: true,
    });

    const restored = new MockSupportCatalog(storage, { projects: [], assets: [], categories: [] });
    await expect(restored.listProjects()).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.id, code: "HTKT-C-01", owningRegion: "Central" }),
    ]));
  });

  it("adds Device IDs to an existing Project without replacing its links", async () => {
    const catalog = new MockSupportCatalog(new MemoryStore(), {
      projects: [{ ...seedProject, deviceIds: [10] }],
      assets: [],
      categories: [],
    });

    await expect(catalog.addDeviceIdsToProject(1, [10, 11])).resolves.toEqual(
      expect.objectContaining({ deviceIds: [10, 11] }),
    );
  });

  it("rejects a service window ending before its start", async () => {
    const catalog = new MockSupportCatalog(new MemoryStore(), { projects: [], assets: [], categories: [] });
    const service = new SupportProjectService(catalog, allowAllAuthorizer);

    await expect(service.save({
      code: "HTKT-N-01",
      customerName: "Khách hàng Bắc",
      owningRegion: "North",
      customerServiceStartAt: new Date("2026-12-31T00:00:00.000Z"),
      customerServiceEndAt: new Date("2026-01-01T00:00:00.000Z"),
      isActive: true,
    })).rejects.toThrow("Ngày kết thúc dịch vụ không thể trước ngày bắt đầu.");
  });
});
