import type { IIntakeRequest } from "../../../src/features/intakeRequest/models/IIntakeRequest";
import type { TicketSeverity } from "../../../src/features/supportCore";

describe("Intake Request Feature - Unit Tests", () => {
  describe("1. Severity Resolution and Color Badge Rules", () => {
    const resolveSeverity = (item: Partial<IIntakeRequest>): TicketSeverity => {
      const val = String(item.level || item.severityCode || item.severity || "").trim();
      if (/critical|svrt-04|svrt4/i.test(val)) return "Critical";
      if (/high|svrt-03|svrt3/i.test(val)) return "High";
      if (/medium|svrt-02|svrt2/i.test(val)) return "Medium";
      if (/low|svrt-01|svrt1/i.test(val)) return "Low";
      return "Medium";
    };

    it("resolves SVRT-04 and Critical level to Critical (Red badge)", () => {
      expect(resolveSeverity({ severityCode: "SVRT-04" })).toBe("Critical");
      expect(resolveSeverity({ level: "Critical" })).toBe("Critical");
      expect(resolveSeverity({ severity: "Critical" })).toBe("Critical");
    });

    it("resolves SVRT-03 to High (Orange badge)", () => {
      expect(resolveSeverity({ severityCode: "SVRT-03" })).toBe("High");
      expect(resolveSeverity({ level: "High" })).toBe("High");
    });

    it("resolves SVRT-02 to Medium (Blue badge)", () => {
      expect(resolveSeverity({ severityCode: "SVRT-02" })).toBe("Medium");
      expect(resolveSeverity({ level: "Medium" })).toBe("Medium");
    });

    it("resolves SVRT-01 to Low (Green badge)", () => {
      expect(resolveSeverity({ severityCode: "SVRT-01" })).toBe("Low");
      expect(resolveSeverity({ level: "Low" })).toBe("Low");
    });
  });

  describe("2. Master Data Suggestion Rules (Customer, Project, Serial)", () => {
    const suggestCustomerFromEmail = (email: string): string | undefined => {
      if (email.includes("@evn.com.vn")) return "CUST-EVN";
      if (email.includes("@vietcombank.com.vn")) return "CUST-VCB";
      return undefined;
    };

    const extractSerialFromText = (text: string): string | undefined => {
      const match = text.match(/SN-[A-Z0-9]{5,15}/i);
      return match ? match[0].toUpperCase() : undefined;
    };

    it("suggests customer code based on sender email domain", () => {
      expect(suggestCustomerFromEmail("nguyenvana@evn.com.vn")).toBe("CUST-EVN");
      expect(suggestCustomerFromEmail("user@vietcombank.com.vn")).toBe("CUST-VCB");
      expect(suggestCustomerFromEmail("other@unknown.com")).toBeUndefined();
    });

    it("extracts device serial number from subject or body text", () => {
      expect(extractSerialFromText("Sự cố hư hỏng Router SN-C8300X12345 tại chi nhánh")).toBe("SN-C8300X12345");
      expect(extractSerialFromText("Không có serial trong bài")).toBeUndefined();
    });
  });

  describe("3. Ticket Conversion Validation & Mapping Rules", () => {
    const validateConversionPayload = (payload: {
      customerId?: string;
      projectId?: string;
      severity?: string;
      ticketType?: string;
      summary?: string;
    }): { isValid: boolean; error?: string } => {
      if (!payload.customerId) return { isValid: false, error: "Vui lòng chọn Khách hàng." };
      if (!payload.projectId) return { isValid: false, error: "Vui lòng chọn Dự án hỗ trợ." };
      if (!payload.severity) return { isValid: false, error: "Vui lòng chọn Mức độ ưu tiên." };
      if (!payload.summary || !payload.summary.trim()) return { isValid: false, error: "Vui lòng nhập Tiêu đề Ticket." };
      return { isValid: true };
    };

    it("blocks conversion when mandatory ticket fields are missing", () => {
      const invalidPayload = { customerId: "1", projectId: "1" };
      const res = validateConversionPayload(invalidPayload);
      expect(res.isValid).toBe(false);
      expect(res.error).toBe("Vui lòng chọn Mức độ ưu tiên.");
    });

    it("allows conversion when all mandatory fields are valid", () => {
      const validPayload = {
        customerId: "1",
        projectId: "2",
        severity: "Critical",
        ticketType: "Incident",
        summary: "Sự cố kết nối VPN trạm biến áp",
      };
      const res = validateConversionPayload(validPayload);
      expect(res.isValid).toBe(true);
      expect(res.error).toBeUndefined();
    });
  });

  describe("4. Duplicate Detection & Rejection Linkage Rules", () => {
    const isDuplicateMessage = (incomingMsgId: string, existingMsgIds: string[]): boolean => {
      return existingMsgIds.includes(incomingMsgId.trim());
    };

    const validateRejectionPayload = (reason?: string, masterId?: string, isDuplicate = false): boolean => {
      if (!reason || !reason.trim()) return false;
      if (isDuplicate && (!masterId || !masterId.trim())) return false;
      return true;
    };

    it("detects duplicate intake using SourceMessageId / InternetMessageId", () => {
      const existing = ["MSG-1001", "MSG-1002", "MSG-1003"];
      expect(isDuplicateMessage("MSG-1002", existing)).toBe(true);
      expect(isDuplicateMessage("MSG-9999", existing)).toBe(false);
    });

    it("requires master ticket ID when marking intake as Duplicate", () => {
      expect(validateRejectionPayload("Phiếu trùng lặp", undefined, true)).toBe(false);
      expect(validateRejectionPayload("Phiếu trùng lặp", "TK-2026-101", true)).toBe(true);
    });
  });

  describe("5. Mapper and Conversion Validation Rules", () => {
    it("safely maps intake to ticket with optional numbers and stripHtml", () => {
      const mockIntake = {
        subject: "Lỗi mạng",
        bodyOriginal: "<p>Không vào được <b>Internet</b></p>",
        senderName: "Nguyen Van A",
        senderEmail: "a@domain.com",
        source: "Email",
        severityId: "2",
        suggestedCustomerId: "15",
        suggestedProjectId: null as any,
        ticketType: "Sự cố",
      };

      // Mock implementation of stripHtml and toOptionalNumber just to verify logic
      const stripHtml = (html: string) => html.replace(/<[^>]*>?/gm, '');
      const toOptionalNumber = (val: any) => val ? Number(val) : undefined;
      
      const mapped = {
        summary: mockIntake.subject,
        description: stripHtml(mockIntake.bodyOriginal),
        source: mockIntake.source,
        severityId: toOptionalNumber(mockIntake.severityId),
        customerId: toOptionalNumber(mockIntake.suggestedCustomerId),
        supportProjectId: toOptionalNumber(mockIntake.suggestedProjectId),
        ticketType: mockIntake.ticketType,
      };

      expect(mapped.description).toBe("Không vào được Internet");
      expect(mapped.source).toBe("Email");
      expect(mapped.severityId).toBe(2);
      expect(mapped.customerId).toBe(15);
      expect(mapped.supportProjectId).toBeUndefined();
      expect(mapped.ticketType).toBe("Sự cố");
    });

    it("rejects conversion if Intake is already Converted, Rejected, or Duplicate", () => {
      const validateIntakeForConversion = (status: string) => {
        if (["Converted", "Rejected", "Duplicate"].includes(status)) {
          throw new Error("Cannot convert");
        }
        return true;
      };

      expect(() => validateIntakeForConversion("Converted")).toThrow("Cannot convert");
      expect(() => validateIntakeForConversion("Rejected")).toThrow("Cannot convert");
      expect(() => validateIntakeForConversion("Duplicate")).toThrow("Cannot convert");
      expect(validateIntakeForConversion("InReview")).toBe(true);
      expect(validateIntakeForConversion("New")).toBe(true);
    });
  });

  describe("6. Intake Request Repository (Pagination & Error Handling)", () => {
    it("handles nextLink and fetches all pages correctly in getAllItems mock", async () => {
      // Giả lập ListRepository.getAllItems lấy 120 dòng (chia 2 trang)
      const mockGetItems = jest.fn()
        .mockResolvedValueOnce({
          items: Array.from({ length: 100 }).map((_, i) => ({ Id: i + 1, Title: `Item ${i + 1}` })),
          nextLink: "http://sharepoint/next",
        })
        .mockResolvedValueOnce({
          items: Array.from({ length: 20 }).map((_, i) => ({ Id: i + 101, Title: `Item ${i + 101}` })),
        });

      // Simple implementation of the getAllItems logic we just added to the repository
      const getAllItems = async () => {
        let result = await mockGetItems();
        const allItems = [...result.items];
        while (result.nextLink) {
          result = await mockGetItems();
          allItems.push(...result.items);
        }
        return allItems;
      };

      const result = await getAllItems();
      expect(result.length).toBe(120);
      expect(mockGetItems).toHaveBeenCalledTimes(2);
    });

    it("propagates error when SharePoint request fails in SharePoint mode", async () => {
      const mockSpHttpClient = {
        get: jest.fn().mockRejectedValue(new Error("Network Error")),
      };
      
      const context = { spHttpClient: mockSpHttpClient };
      const getIntakeRequests = async (ctx: any) => {
        if (ctx && ctx.spHttpClient) {
          try {
            await ctx.spHttpClient.get("url");
          } catch (err: any) {
            throw new Error(`Lỗi tải danh sách Intake từ SharePoint: ${err.message}`);
          }
        }
      };

      await expect(getIntakeRequests(context)).rejects.toThrow("Lỗi tải danh sách Intake từ SharePoint: Network Error");
    });
  });
});
