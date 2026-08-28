import {
  normalizeSearchText,
  matchesSearch,
  parseDateFilter,
  toDateValue,
  formatDateDisplay,
  parseExcelDate,
} from "../../../../src/features/supportCatalog/helpers/utils";

describe("supportCatalog/helpers/utils - Unit Tests", () => {
  describe("normalizeSearchText", () => {
    it("strips Vietnamese diacritics and converts to lowercase", () => {
      expect(normalizeSearchText("Hệ thống Hỗ trợ CTIN")).toBe("he thong ho tro ctin");
      expect(normalizeSearchText("Đà Nẵng")).toBe("da nang");
      expect(normalizeSearchText(undefined)).toBe("");
    });
  });

  describe("matchesSearch", () => {
    it("returns true when term is empty", () => {
      expect(matchesSearch("Router Cisco", "")).toBe(true);
      expect(matchesSearch("Router Cisco", "  ")).toBe(true);
    });

    it("matches Vietnamese text regardless of diacritics", () => {
      expect(matchesSearch("Dự án Nâng cấp Hệ thống", "nang cap")).toBe(true);
      expect(matchesSearch("Tài sản Thiết bị NOC", "thiet bi")).toBe(true);
      expect(matchesSearch("Cisco Catalyst", "Juniper")).toBe(false);
    });
  });

  describe("parseDateFilter", () => {
    it("parses DD/MM/YYYY date strings into Date objects", () => {
      const d = parseDateFilter("15/08/2026");
      expect(d).not.toBeNull();
      expect(d?.getDate()).toBe(15);
      expect(d?.getMonth()).toBe(7); // 0-indexed
      expect(d?.getFullYear()).toBe(2026);
    });

    it("returns null for invalid date strings", () => {
      expect(parseDateFilter("invalid-date")).toBeNull();
      expect(parseDateFilter("")).toBeNull();
    });
  });

  describe("toDateValue & formatDateDisplay", () => {
    it("converts Date to YYYY-MM-DD input string", () => {
      const d = new Date(Date.UTC(2026, 7, 15));
      expect(toDateValue(d)).toBe("2026-08-15");
    });

    it("formats Date into DD/MM/YYYY display string", () => {
      const d = new Date(2026, 7, 15);
      expect(formatDateDisplay(d)).toBe("15/08/2026");
      expect(formatDateDisplay(undefined)).toBe("—");
    });
  });

  describe("parseExcelDate", () => {
    it("parses Excel date values in DD/MM/YYYY or ISO format", () => {
      const date1 = parseExcelDate("25/12/2026");
      expect(date1.getUTCDate()).toBe(25);
      expect(date1.getUTCMonth()).toBe(11);
      expect(date1.getUTCFullYear()).toBe(2026);

      const now = new Date();
      const date2 = parseExcelDate(now);
      expect(date2.getTime()).toBe(now.getTime());
    });
  });
});
