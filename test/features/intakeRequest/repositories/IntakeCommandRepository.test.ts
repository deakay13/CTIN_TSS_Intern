import { IntakeCommandRepository } from "../../../../src/features/intakeRequest/repositories/IntakeCommandRepository";
import type { IIntakeRequest } from "../../../../src/features/intakeRequest/models/IIntakeRequest";

describe("IntakeCommandRepository", () => {
  let localState: IIntakeRequest[];
  let mockListRepo: any;
  let mockContext: any;
  let repo: IntakeCommandRepository;

  beforeEach(() => {
    localState = [
      {
        id: 1,
        intakeCode: "INT-001",
        requestNumber: "INT-001",
        subject: "Test Subject",
        content: "Test Content",
        status: "New",
        source: "Email",
        sourceType: "Email",
        severity: "Medium",
        senderName: "Tester",
        senderEmail: "",
        bodyOriginal: "Test Content",
        receivedAt: new Date().toISOString(),
      },
    ];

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

    repo = new IntakeCommandRepository(mockListRepo as any, mockContext as any, localState);
  });

  describe("acknowledgeIntake", () => {
    it("updates local state to InReview and calls SP updateItem", async () => {
      mockListRepo.updateItem.mockResolvedValueOnce({});
      await repo.acknowledgeIntake(1);
      
      expect(localState[0].status).toBe("InReview");
      expect(mockListRepo.updateItem).toHaveBeenCalledWith(expect.any(String), 1, { Status: "InReview" });
    });

    it("rolls back local state and throws error if SP update fails", async () => {
      mockListRepo.updateItem.mockRejectedValueOnce(new Error("SP Error"));
      
      await expect(repo.acknowledgeIntake(1)).rejects.toThrow("Lỗi cập nhật trạng thái SharePoint (Acknowledge): SP Error");
      
      // Should rollback to "New"
      expect(localState[0].status).toBe("New");
    });
  });

  describe("submitQuickIntake", () => {
    const payload = {
      source: "Hotline" as const,
      senderName: "John Doe",
      senderEmail: "john@doe.com",
      subject: "Network down",
      content: "Can't access internet",
      severity: "High" as const,
    };

    it("adds item to local state and calls SP addItem", async () => {
      mockListRepo.getItems.mockResolvedValueOnce({ items: [] }); // severity lookup
      mockListRepo.addItem.mockResolvedValueOnce({ Id: 100 });

      const result = await repo.submitQuickIntake(payload);
      
      expect(result.id).toBe(100);
      expect(localState[0].id).toBe(100); // Unshifted to front
      expect(localState.length).toBe(2);
      expect(mockListRepo.addItem).toHaveBeenCalled();
    });

    it("removes item from local state and throws error if SP addItem fails", async () => {
      mockListRepo.getItems.mockResolvedValueOnce({ items: [] });
      mockListRepo.addItem.mockRejectedValueOnce(new Error("SP Add Error"));

      await expect(repo.submitQuickIntake(payload)).rejects.toThrow("Lỗi lưu danh sách SharePoint");
      
      // The unshifted item should be spliced out
      expect(localState.length).toBe(1);
      expect(localState[0].id).toBe(1); // Back to original item
    });
  });

  describe("updateIntakeRequest", () => {
    const updatePayload = {
      intakeId: 1,
      subject: "Updated Subject",
      content: "Updated Content",
      source: "Zalo" as const,
      severity: "High" as const,
      senderName: "Updated Name",
      senderEmail: "updated@domain.com",
    };

    it("updates local state and calls SP updateItem", async () => {
      mockListRepo.getItems.mockResolvedValueOnce({ items: [] });
      mockListRepo.updateItem.mockResolvedValueOnce({});

      await repo.updateIntakeRequest(1, updatePayload);

      expect(localState[0].subject).toBe("Updated Subject");
      expect(localState[0].source).toBe("Zalo");
      expect(mockListRepo.updateItem).toHaveBeenCalled();
    });

    it("rolls back local state and throws error if SP update fails", async () => {
      mockListRepo.getItems.mockResolvedValueOnce({ items: [] });
      mockListRepo.updateItem.mockRejectedValueOnce(new Error("SP Update Error"));

      await expect(repo.updateIntakeRequest(1, updatePayload)).rejects.toThrow("Lỗi cập nhật SharePoint: SP Update Error");

      // Should rollback to original values
      expect(localState[0].subject).toBe("Test Subject");
      expect(localState[0].source).toBe("Email");
    });
  });

  describe("convertIntakeToTicket", () => {
    it("updates local state and calls SP updateItem", async () => {
      mockListRepo.updateItem.mockResolvedValueOnce({});

      await repo.convertIntakeToTicket({ intakeId: 1, category: "Test", assignee: "KTV", priority: "High", slaHours: 4 });

      expect(localState[0].status).toBe("Confirmed");
      expect(localState[0].convertedTicketId).toBe("TK-2026-001");
      expect(mockListRepo.updateItem).toHaveBeenCalled();
    });

    it("rolls back local state and throws error if SP update fails", async () => {
      mockListRepo.updateItem.mockRejectedValueOnce(new Error("SP Convert Error"));

      await expect(repo.convertIntakeToTicket({ intakeId: 1, category: "Test", assignee: "KTV", priority: "High", slaHours: 4 })).rejects.toThrow("Lỗi cập nhật SharePoint: SP Convert Error");

      // Should rollback to original values
      expect(localState[0].status).toBe("New");
      expect(localState[0].convertedTicketId).toBeUndefined();
    });
  });

  describe("rejectIntakeRequest", () => {
    it("updates local state and calls SP updateItem", async () => {
      mockListRepo.updateItem.mockResolvedValueOnce({});

      await repo.rejectIntakeRequest({ intakeId: 1, type: "Reject", reason: "Spam" });

      expect(localState[0].status).toBe("Rejected");
      expect(mockListRepo.updateItem).toHaveBeenCalled();
    });

    it("rolls back local state and throws error if SP update fails", async () => {
      mockListRepo.updateItem.mockRejectedValueOnce(new Error("SP Reject Error"));

      await expect(repo.rejectIntakeRequest({ intakeId: 1, type: "Reject", reason: "Spam" })).rejects.toThrow("Lỗi cập nhật SharePoint: SP Reject Error");

      // Should rollback to original values
      expect(localState[0].status).toBe("New");
    });
  });
});
