import { MockAuditRepository } from "@core/audit/repositories/mock/MockAuditRepository";
import { IAuditVersion } from "@core/audit/models/IAuditVersion";

describe("MockAuditRepository", () => {
  let repository: MockAuditRepository;

  beforeEach(() => {
    repository = new MockAuditRepository();
  });

  it("returns 3 versions for list 'TSS_SupportTeams' with itemId = 1 and checks full IAuditVersion structure", async () => {
    const versions: IAuditVersion[] = await repository.getVersions("TSS_SupportTeams", 1);
    expect(versions).toBeDefined();
    expect(versions.length).toBe(3);

    versions.forEach((version) => {
      expect(typeof version.versionLabel).toBe("string");
      expect(version.created).toBeInstanceOf(Date);
      expect(typeof version.createdByName).toBe("string");
      expect(typeof version.createdByEmail).toBe("string");
      expect(typeof version.fields).toBe("object");
      expect(version.fields).not.toBeNull();
    });
  });

  it("returns [] when itemId = -1 (simulate empty history)", async () => {
    const versions = await repository.getVersions("TSS_SupportTeams", -1);
    expect(versions).toEqual([]);
  });

  it("returns [] for unknown listName (e.g., 'TSS_Unknown') without throwing error", async () => {
    const versions = await repository.getVersions("TSS_Unknown", 1);
    expect(versions).toEqual([]);
  });

  it("returns versions sorted newest first (versionLabel descending: '3.0' -> '2.0' -> '1.0')", async () => {
    const versions = await repository.getVersions("TSS_SupportTeams", 1);
    expect(versions.length).toBeGreaterThanOrEqual(3);
    const labels = versions.map((v: IAuditVersion) => v.versionLabel);
    expect(labels[0]).toBe("3.0");
    expect(labels[1]).toBe("2.0");
    expect(labels[2]).toBe("1.0");
  });
});
