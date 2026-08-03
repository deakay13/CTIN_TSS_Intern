import { AuditHistoryViewModel } from "@core/ui/AuditHistoryPanel/AuditHistoryViewModel";
import { AuditService } from "@core/audit/services/AuditService";
import { IAuditVersion } from "@core/audit/models/IAuditVersion";

describe("AuditHistoryViewModel", () => {
  let mockAuditService: jest.Mocked<AuditService>;
  let viewModel: AuditHistoryViewModel;

  beforeEach(() => {
    mockAuditService = {
      getAuditHistory: jest.fn(),
    } as unknown as jest.Mocked<AuditService>;

    viewModel = new AuditHistoryViewModel(mockAuditService);
  });

  it("should have correct initial state", () => {
    expect(viewModel.isOpen).toBe(false);
    expect(viewModel.isLoading).toBe(false);
    expect(viewModel.versions).toEqual([]);
    expect(viewModel.errorMessage).toBeNull();
  });

  it("should handle open(listName, itemId, entityTitle) successfully", async () => {
    const mockVersions: IAuditVersion[] = [
      {
        versionLabel: "2.0",
        created: new Date("2026-03-01"),
        createdByName: "User B",
        createdByEmail: "b@ctin.vn",
        fields: { Title: "V2" },
      },
      {
        versionLabel: "1.0",
        created: new Date("2026-02-01"),
        createdByName: "User A",
        createdByEmail: "a@ctin.vn",
        fields: { Title: "V1" },
      },
    ];

    let resolvePromise: (value: any) => void;
    const pendingPromise = new Promise((resolve) => {
      resolvePromise = resolve;
    });

    mockAuditService.getAuditHistory.mockImplementationOnce(() => pendingPromise as any);

    const openPromise = viewModel.open("TSS_SupportTeams", 10, "Đội Hỗ Trợ 1");

    // Check loading state while open is pending
    expect(viewModel.isOpen).toBe(true);
    expect(viewModel.isLoading).toBe(true);
    expect(viewModel.errorMessage).toBeNull();

    // Resolve the promise
    resolvePromise!({
      listName: "TSS_SupportTeams",
      itemId: 10,
      versions: mockVersions,
    });

    await openPromise;

    expect(mockAuditService.getAuditHistory).toHaveBeenCalledWith("TSS_SupportTeams", 10);
    expect(viewModel.isOpen).toBe(true);
    expect(viewModel.isLoading).toBe(false);
    expect(viewModel.versions).toEqual(mockVersions);
    expect(viewModel.errorMessage).toBeNull();
  });

  it("should handle open() when AuditService throws error", async () => {
    const errorText = "Không có quyền truy cập lịch sử phiên bản";
    mockAuditService.getAuditHistory.mockRejectedValueOnce(new Error(errorText));

    await viewModel.open("TSS_SupportTeams", 99, "Mục không tồn tại");

    expect(viewModel.isOpen).toBe(true);
    expect(viewModel.isLoading).toBe(false);
    expect(viewModel.errorMessage).toBe(errorText);
    expect(viewModel.versions).toEqual([]);
  });

  it("should reset state to initial on close()", async () => {
    const mockVersions: IAuditVersion[] = [
      {
        versionLabel: "1.0",
        created: new Date(),
        createdByName: "Admin",
        createdByEmail: "admin@ctin.vn",
        fields: {},
      },
    ];

    mockAuditService.getAuditHistory.mockResolvedValueOnce({
      listName: "TSS_SupportTeams",
      itemId: 1,
      versions: mockVersions,
    });

    await viewModel.open("TSS_SupportTeams", 1, "Test Entity");
    expect(viewModel.isOpen).toBe(true);
    expect(viewModel.versions).toHaveLength(1);

    viewModel.close();

    expect(viewModel.isOpen).toBe(false);
    expect(viewModel.isLoading).toBe(false);
    expect(viewModel.versions).toEqual([]);
    expect(viewModel.errorMessage).toBeNull();
  });
});
