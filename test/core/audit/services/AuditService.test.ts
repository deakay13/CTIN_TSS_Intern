import { AuditService } from "@core/audit/services/AuditService";
import { IAuditRepository } from "@core/audit/repositories/IAuditRepository";
import { IAuditVersion } from "@core/audit/models/IAuditVersion";

describe("AuditService", () => {
  let mockRepository: jest.Mocked<IAuditRepository>;
  let service: AuditService;

  beforeEach(() => {
    mockRepository = {
      getVersions: jest.fn(),
    };
    service = new AuditService(mockRepository);
  });

  it("returns versions: [] when repository returns 0 or 1 version (versions.length <= 1)", async () => {
    // Case 1: Empty []
    mockRepository.getVersions.mockResolvedValueOnce([]);
    let result = await service.getAuditHistory("TSS_SupportTeams", 1);
    expect(result).toEqual({
      listName: "TSS_SupportTeams",
      itemId: 1,
      versions: [],
    });

    // Case 2: Only 1 version "1.0"
    const singleVersion: IAuditVersion = {
      versionLabel: "1.0",
      created: new Date("2026-01-01T00:00:00Z"),
      createdByName: "Admin",
      createdByEmail: "admin@ctin.vn",
      fields: { Title: "Initial" },
    };
    mockRepository.getVersions.mockResolvedValueOnce([singleVersion]);
    result = await service.getAuditHistory("TSS_SupportTeams", 1);
    expect(result).toEqual({
      listName: "TSS_SupportTeams",
      itemId: 1,
      versions: [],
    });
  });

  it("returns all 3 versions with listName and itemId when repository returns 3 versions", async () => {
    const versions: IAuditVersion[] = [
      {
        versionLabel: "3.0",
        created: new Date("2026-03-01T00:00:00Z"),
        createdByName: "User C",
        createdByEmail: "c@ctin.vn",
        fields: { Title: "V3" },
      },
      {
        versionLabel: "2.0",
        created: new Date("2026-02-01T00:00:00Z"),
        createdByName: "User B",
        createdByEmail: "b@ctin.vn",
        fields: { Title: "V2" },
      },
      {
        versionLabel: "1.0",
        created: new Date("2026-01-01T00:00:00Z"),
        createdByName: "User A",
        createdByEmail: "a@ctin.vn",
        fields: { Title: "V1" },
      },
    ];

    mockRepository.getVersions.mockResolvedValueOnce(versions);

    const result = await service.getAuditHistory("TSS_SupportTeams", 42);

    expect(result.listName).toBe("TSS_SupportTeams");
    expect(result.itemId).toBe(42);
    expect(result.versions).toHaveLength(3);
    expect(result.versions).toEqual(versions);
    expect(mockRepository.getVersions).toHaveBeenCalledWith("TSS_SupportTeams", 42);
  });

  it("propagates error when repository throws error", async () => {
    const errorMessage = "Không có quyền truy cập lịch sử phiên bản của mục 5 trong danh sách TSS_SupportTeams.";
    mockRepository.getVersions.mockRejectedValueOnce(new Error(errorMessage));

    await expect(service.getAuditHistory("TSS_SupportTeams", 5)).rejects.toThrow(errorMessage);
    expect(mockRepository.getVersions).toHaveBeenCalledWith("TSS_SupportTeams", 5);
  });
});
