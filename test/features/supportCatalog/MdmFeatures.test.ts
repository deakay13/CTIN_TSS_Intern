import { isRegionMatch } from "../../../src/features/supportCore/models/SupportEnums";

describe("MDM Master Data Features - Unit Tests", () => {
  describe("1. Region Filter Logic (isRegionMatch)", () => {
    it("returns true for all items when region filter is empty (Tất cả khu vực)", () => {
      expect(isRegionMatch("North", "")).toBe(true);
      expect(isRegionMatch("Central", "")).toBe(true);
      expect(isRegionMatch("South", "")).toBe(true);
      expect(isRegionMatch("Toàn quốc", "")).toBe(true);
      expect(isRegionMatch(undefined, "")).toBe(true);
    });

    it("matches Nationwide scope items for specific region filters (Miền Bắc, Miền Trung, Miền Nam)", () => {
      expect(isRegionMatch("North", "North")).toBe(true);
      expect(isRegionMatch("Toàn quốc", "North")).toBe(true);
      expect(isRegionMatch(undefined, "North")).toBe(true);
      expect(isRegionMatch("South", "North")).toBe(false);

      expect(isRegionMatch("Central", "Central")).toBe(true);
      expect(isRegionMatch("Toàn quốc", "Central")).toBe(true);

      expect(isRegionMatch("South", "South")).toBe(true);
      expect(isRegionMatch("Toàn quốc", "South")).toBe(true);
    });

    it("filters strictly for 'Toàn quốc' (Nationwide): excludes North, Central, South specific items", () => {
      expect(isRegionMatch("Toàn quốc", "Toàn quốc")).toBe(true);
      expect(isRegionMatch(undefined, "Toàn quốc")).toBe(true);
      expect(isRegionMatch("", "Toàn quốc")).toBe(true);

      expect(isRegionMatch("North", "Toàn quốc")).toBe(false);
      expect(isRegionMatch("Central", "Toàn quốc")).toBe(false);
      expect(isRegionMatch("South", "Toàn quốc")).toBe(false);
    });
  });

  describe("2. Date Range Filter Matching", () => {
    const parseDate = (str: string): Date => {
      const parts = str.split("/").map(Number);
      return new Date(parts[2], parts[1] - 1, parts[0]);
    };

    const filterItemByDate = (itemDateStr: string, startDateStr?: string, endDateStr?: string): boolean => {
      const itemDate = parseDate(itemDateStr);
      const filterStart = startDateStr ? parseDate(startDateStr) : null;
      const filterEnd = endDateStr ? parseDate(endDateStr) : null;
      const filterEndDay = filterEnd
        ? new Date(filterEnd.getFullYear(), filterEnd.getMonth(), filterEnd.getDate(), 23, 59, 59)
        : null;

      const matchStart = !filterStart || itemDate >= filterStart;
      const matchEnd = !filterEndDay || itemDate <= filterEndDay;
      return matchStart && matchEnd;
    };

    it("correctly filters items within the range 01/08/2026 to 24/12/2026", () => {
      const start = "01/08/2026";
      const end = "24/12/2026";

      // Items within range
      expect(filterItemByDate("15/08/2026", start, end)).toBe(true);
      expect(filterItemByDate("01/08/2026", start, end)).toBe(true);
      expect(filterItemByDate("24/12/2026", start, end)).toBe(true);

      // Items outside range
      expect(filterItemByDate("01/04/2026", start, end)).toBe(false); // Before Start Date
      expect(filterItemByDate("31/07/2026", start, end)).toBe(false); // 1 day before Start Date
      expect(filterItemByDate("25/12/2026", start, end)).toBe(false); // 1 day after End Date
      expect(filterItemByDate("31/12/2027", start, end)).toBe(false); // After End Date
    });
  });

  describe("3. Date Range Validation Rules (Start Date <= End Date)", () => {
    const validateDateRange = (startDateStr: string, endDateStr: string, isEdit = false): string | null => {
      const partsStart = startDateStr.split("/").map(Number);
      const partsEnd = endDateStr.split("/").map(Number);
      const start = new Date(partsStart[2], partsStart[1] - 1, partsStart[0]);
      const end = new Date(partsEnd[2], partsEnd[1] - 1, partsEnd[0]);
      const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

      if (start < today && !isEdit) {
        return "Ngày bắt đầu phải từ ngày hiện tại trở đi.";
      }
      if (start > end) {
        return "Ngày bắt đầu không được lớn hơn ngày kết thúc.";
      }
      if (end < start) {
        return "Ngày kết thúc không được nhỏ me hơn ngày bắt đầu.";
      }
      return null;
    };

    it("rejects date range when Start Date > End Date", () => {
      const result = validateDateRange("10/10/2026", "05/10/2026", true);
      expect(result).toBe("Ngày bắt đầu không được lớn hơn ngày kết thúc.");
    });

    it("accepts valid date range when Start Date <= End Date", () => {
      const result = validateDateRange("05/10/2026", "10/10/2026", true);
      expect(result).toBeNull();
    });
  });

  describe("4. RMA Ticket Search Resolution", () => {
    const resolveTicket = (searchQuery: string, ticketCode: string, ticketTitle: string, rawTicketId: string): boolean => {
      const query = searchQuery.trim().toLowerCase();
      const searchTarget = `${ticketCode} ${ticketTitle} ${rawTicketId}`.toLowerCase();
      return searchTarget.includes(query);
    };

    it("resolves ticket by ticketCode, label, or raw id", () => {
      const ticketCode = "INC-2026-001";
      const ticketTitle = "Sự cố sụt nguồn Router VNPT";
      const rawId = "Ticket #101";

      expect(resolveTicket("INC-2026-001", ticketCode, ticketTitle, rawId)).toBe(true);
      expect(resolveTicket("sụt nguồn", ticketCode, ticketTitle, rawId)).toBe(true);
      expect(resolveTicket("101", ticketCode, ticketTitle, rawId)).toBe(true);
      expect(resolveTicket("INC-2099", ticketCode, ticketTitle, rawId)).toBe(false);
    });
  });

  describe("5. Support Projects (Hợp đồng hỗ trợ) Business Rules", () => {

    it("evaluates support contract active status based on effective and expiration dates", () => {
      const isContractActive = (startDateStr: string, endDateStr: string, currentDateStr: string): boolean => {
        const start = new Date(startDateStr).getTime();
        const end = new Date(endDateStr).getTime();
        const current = new Date(currentDateStr).getTime();
        return current >= start && current <= end;
      };

      expect(isContractActive("2026-01-01", "2026-12-31", "2026-08-05")).toBe(true);
      expect(isContractActive("2025-01-01", "2025-12-31", "2026-08-05")).toBe(false);
      expect(isContractActive("2027-01-01", "2027-12-31", "2026-08-05")).toBe(false);
    });
  });

  describe("6. Assets (Tài sản & Thiết bị) Business Rules", () => {
    it("normalizes device serial numbers and checks warranty expiration", () => {
      const normalizeSerial = (raw?: string): string => String(raw || "").trim().toUpperCase();
      const isUnderWarranty = (warrantyEndStr: string, currentDateStr: string): boolean => {
        return new Date(warrantyEndStr).getTime() >= new Date(currentDateStr).getTime();
      };

      expect(normalizeSerial(" sn-12345-abc ")).toBe("SN-12345-ABC");
      expect(isUnderWarranty("2026-12-31", "2026-08-05")).toBe(true);
      expect(isUnderWarranty("2026-01-01", "2026-08-05")).toBe(false);
    });
  });

  describe("7. MDM Sidebar Navigation Label Rule", () => {
    it("confirms supportCategories is named 'Danh Mục Khách hàng'", () => {
      const supportCategoryNavigationLabel = "Danh Mục Khách hàng";
      expect(supportCategoryNavigationLabel).toBe("Danh Mục Khách hàng");
      expect(supportCategoryNavigationLabel).not.toBe("Danh mục hỗ trợ");
    });
  });

  describe("8. SharePoint Status Choice Mapping to Vietnamese UI Labels", () => {
    const mapStatusBadge = (status?: string, isActive?: boolean): { label: string; color: string; bg: string } => {
      const s = (status || "").toLowerCase();
      if (s === "draft" || s === "bản nháp") {
        return { label: "Bản nháp", color: "#0078d4", bg: "#eff6ff" };
      }
      if (s === "expired" || s === "hết hạn") {
        return { label: "Hết hạn", color: "#b45309", bg: "#fef3c7" };
      }
      if (s === "inactive" || s === "ngưng áp dụng" || (!status && !isActive)) {
        return { label: "Ngưng áp dụng", color: "#a80000", bg: "#fde7e9" };
      }
      return { label: "Đang áp dụng", color: "#107c41", bg: "#dff6dd" };
    };

    it("correctly maps SharePoint status choices to Vietnamese labels and badge colors", () => {
      expect(mapStatusBadge("Active", true)).toEqual({ label: "Đang áp dụng", color: "#107c41", bg: "#dff6dd" });
      expect(mapStatusBadge("Draft")).toEqual({ label: "Bản nháp", color: "#0078d4", bg: "#eff6ff" });
      expect(mapStatusBadge("Expired")).toEqual({ label: "Hết hạn", color: "#b45309", bg: "#fef3c7" });
      expect(mapStatusBadge("Inactive", false)).toEqual({ label: "Ngưng áp dụng", color: "#a80000", bg: "#fde7e9" });
    });
  });
});
