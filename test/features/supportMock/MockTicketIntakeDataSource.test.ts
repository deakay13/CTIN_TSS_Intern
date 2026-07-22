import type { ISupportCatalogManagement, ISupportProject } from "@features/supportCatalog";
import { MockTicketDataSource, MockTicketIntakeDataSource } from "@features/supportMock";

const project: ISupportProject = {
  id: 101,
  code: "DV-01",
  customerName: "Khách hàng A",
  owningRegion: "North",
  customerServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
  customerServiceEndAt: new Date("2027-01-01T00:00:00.000Z"),
  isActive: true,
};

const createCatalog = (): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue([project]),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue([]),
  saveAsset: jest.fn(),
  listCategories: jest.fn().mockResolvedValue([]),
  saveCategory: jest.fn(),
});

describe("MockTicketIntakeDataSource", () => {
  it("derives the ticket region from the selected active support project", async () => {
    const dataSource = new MockTicketIntakeDataSource(
      new MockTicketDataSource(new Map<string, string>(), { tickets: [], events: [] }),
      createCatalog(),
      { numberPrefix: "TSS" },
    );

    const ticket = await dataSource.createTicket({
      summary: "Không truy cập được ứng dụng",
      requesterEmail: "requester@ctin.vn",
      source: "Portal",
      severity: "Medium",
      supportProjectId: project.id,
    });

    expect(ticket).toMatchObject({
      ticketNumber: expect.stringMatching(/^TSS-\d{8}-0001$/),
      region: "North",
      supportProjectId: project.id,
    });
  });

  it("rejects an intake request without an active support project", async () => {
    const dataSource = new MockTicketIntakeDataSource(
      new MockTicketDataSource(new Map<string, string>(), { tickets: [], events: [] }),
      createCatalog(),
      { numberPrefix: "TSS" },
    );

    await expect(dataSource.createTicket({
      summary: "Thiếu dự án",
      requesterEmail: "requester@ctin.vn",
      source: "Portal",
      severity: "Medium",
      supportProjectId: undefined,
    })).rejects.toThrow("Support project is required");
  });
});
