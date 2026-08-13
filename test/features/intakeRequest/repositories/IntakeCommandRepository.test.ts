import { IntakeCommandRepository } from "../../../../src/features/intakeRequest/repositories/IntakeCommandRepository";

import { ENV_TSS_INTAKE_REQUESTS_LIST_TITLE } from "../../../../src/config/EnvConfig";

describe("IntakeCommandRepository", () => {
  let mockListRepo: any;
  let mockContext: any;
  let repo: IntakeCommandRepository;

  beforeEach(() => {
    mockListRepo = {
      updateItem: jest.fn(),
      addItem: jest.fn(),
      getItems: jest.fn(),
    };

    mockContext = {
      spHttpClient: {
        post: jest.fn(),
      },
      pageContext: {
        web: { absoluteUrl: "https://mock" }
      }
    };

    repo = new IntakeCommandRepository(mockContext as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("createIntake calls addItem on list repository", async () => {
    const payload = {
      source: "Hotline",
      senderName: "Nguyen A",
      subject: "Test Intake",
      content: "Test Content"
    };

    // Replace internal list repo
    (repo as any).repo = mockListRepo;
    mockListRepo.addItem.mockResolvedValueOnce({ Id: 105 });

    const result = await repo.createIntake(payload as any);

    expect(result).toBe(105);
    expect(mockListRepo.addItem).toHaveBeenCalledWith(
      ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, 
      expect.objectContaining({
        SourceType: "Hotline",
        SenderName: "Nguyen A",
        Subject: "Test Intake",
        BodyOriginal: "Test Content"
      })
    );
  });

  it("updateIntake calls updateItem on list repository", async () => {
    (repo as any).repo = mockListRepo;
    mockListRepo.updateItem.mockResolvedValueOnce({});

    await repo.updateIntake(10, { Status: "InReview" });

    expect(mockListRepo.updateItem).toHaveBeenCalledWith(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, 10, { Status: "InReview" });
  });

  it("throws descriptive error when updateItem fails", async () => {
    (repo as any).repo = mockListRepo;
    mockListRepo.updateItem.mockRejectedValueOnce(new Error("SharePoint 400 Bad Request"));

    await expect(repo.updateIntake(10, { Status: "InReview" })).rejects.toThrow("SharePoint 400 Bad Request");
  });
});
