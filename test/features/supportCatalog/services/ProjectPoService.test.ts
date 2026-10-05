import { ProjectPoService } from "@features/supportCatalog/services/ProjectPoService";

const po = (changes: Record<string, unknown> = {}) => ({ id: 7, projectId: 10, poCode: "PO1", serviceStartAt: "", serviceEndAt: "", status: "Active", deviceCount: 0, ...changes });

describe("ProjectPoService", () => {
  it("does not use legacy dates when a relation exists with blank dates", async () => {
    const relation = { id: 1, projectId: 10, deviceId: 99, poCode: "", serialNumber: "SN1" };
    const legacy = { ...relation, id: -99, supportEndAt: "2030-01-01", source: "legacy-device" };
    const repository = { listSupportPeriods: jest.fn().mockResolvedValue([relation]), listLegacyDevicePeriods: jest.fn().mockResolvedValue([legacy, { ...legacy, id: -100, deviceId: 100 }]) };
    const periods = await new ProjectPoService(repository as any).listSupportPeriods(10);
    expect(periods).toHaveLength(1);
    expect(periods[0]).toEqual({ ...relation, source: "relation" });
    expect(repository.listLegacyDevicePeriods).not.toHaveBeenCalled();
  });
  it("rejects duplicate PO in the same project and invalid date order", async () => {
    const repository = { listForProject: jest.fn().mockResolvedValue([po()]), save: jest.fn() };
    const service = new ProjectPoService(repository as any);
    await expect(service.save(10, { poCode: " po1 ", serviceStartAt: "", serviceEndAt: "", status: "Active" })).rejects.toThrow("đã tồn tại");
    await expect(service.save(20, { poCode: "PO1", serviceStartAt: "2026-01-01", serviceEndAt: "2025-01-01", status: "Active" })).rejects.toThrow("Ngày bắt đầu");
  });

  it("allows the same PO code under another project", async () => {
    const repository = { listForProject: jest.fn().mockResolvedValue([]), save: jest.fn().mockResolvedValue(po({ projectId: 20 })) };
    const service = new ProjectPoService(repository as any);
    await expect(service.save(20, { poCode: "PO1", serviceStartAt: "", serviceEndAt: "", status: "Active" })).resolves.toEqual(expect.objectContaining({ projectId: 20 }));
  });

  it("blocks a foreign-project PO but allows multiple POs for the same device", async () => {
    const repository = { listForProject: jest.fn().mockResolvedValue([po()]), getActiveAssignments: jest.fn().mockResolvedValue([{ id: 1, projectPoId: 8, deviceId: 99 }]), ensureAssignment: jest.fn() };
    const service = new ProjectPoService(repository as any);
    await expect(service.assignDevices(10, 8, [99])).rejects.toThrow("không thuộc dự án");
    expect(repository.ensureAssignment).not.toHaveBeenCalled();
    await service.assignDevices(10, 7, [99]);
    expect(repository.ensureAssignment).toHaveBeenCalledWith(10, 7, 99);
  });

  it("creates missing device links with at most four concurrent requests", async () => {
    let active = 0;
    let maxActive = 0;
    const repository = {
      listForProject: jest.fn().mockResolvedValue([po()]),
      getActiveAssignments: jest.fn().mockResolvedValue([]),
      ensureAssignment: jest.fn(async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active -= 1;
      }),
    };

    await new ProjectPoService(repository as any).assignDevices(10, 7, [1, 2, 3, 4, 5, 6, 7, 8, 9]);

    expect(maxActive).toBe(4);
    expect(repository.ensureAssignment).toHaveBeenCalledTimes(9);
  });
});
