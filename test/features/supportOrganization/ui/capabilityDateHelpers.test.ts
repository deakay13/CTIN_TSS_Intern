import {
  isoToDisplayDate,
  parseDisplayDate,
  displayDateToIso,
  displayDateToUtcIso,
  isValidDisplayDate,
  formatDisplayDate,
} from "@features/supportOrganization/ui/helpers/capabilityDateHelpers";

describe("capabilityDateHelpers", () => {
  describe("isoToDisplayDate", () => {
    it("converts full ISO datetime string to dd/MM/yyyy preserving exact calendar day", () => {
      expect(isoToDisplayDate("2026-08-25T00:00:00.000Z")).toBe("25/08/2026");
      expect(isoToDisplayDate("2026-01-05T23:59:59.999Z")).toBe("05/01/2026");
      expect(isoToDisplayDate("2026-12-31T14:30:00.000Z")).toBe("31/12/2026");
    });

    it("converts date-only YYYY-MM-DD string to dd/MM/yyyy", () => {
      expect(isoToDisplayDate("2026-08-25")).toBe("25/08/2026");
      expect(isoToDisplayDate("2026-02-09")).toBe("09/02/2026");
    });

    it("normalizes and preserves already-formatted dd/MM/yyyy string", () => {
      expect(isoToDisplayDate("25/08/2026")).toBe("25/08/2026");
      expect(isoToDisplayDate("5/8/2026")).toBe("05/08/2026");
    });

    it("returns empty string for date-prefixed non-date strings to preserve text integrity", () => {
      expect(isoToDisplayDate("2026-08-25 Network upgrade")).toBe("");
      expect(isoToDisplayDate("2026-08-25_extra")).toBe("");
      expect(isoToDisplayDate("25/08/2026 extra")).toBe("");
    });

    it("returns empty string for structurally invalid full datetime strings", () => {
      expect(isoToDisplayDate("2026-08-25T99:99:99Z")).toBe("");
      expect(isoToDisplayDate("2026-08-25T24:00:00Z")).toBe("");
      expect(isoToDisplayDate("2026-08-25T12:60:00Z")).toBe("");
      expect(isoToDisplayDate("2026-08-25T12:00:60Z")).toBe("");
      expect(isoToDisplayDate("2026-02-30T10:00:00Z")).toBe("");
    });

    it("handles null, undefined and empty string gracefully", () => {
      expect(isoToDisplayDate("")).toBe("");
      expect(isoToDisplayDate(null)).toBe("");
      expect(isoToDisplayDate(undefined)).toBe("");
      expect(isoToDisplayDate("  ")).toBe("");
    });
  });

  describe("parseDisplayDate", () => {
    it("parses valid dd/MM/yyyy dates across arbitrary valid calendar years", () => {
      expect(parseDisplayDate("25/08/2026")).toEqual({ day: 25, month: 8, year: 2026 });
      expect(parseDisplayDate("01/01/2026")).toEqual({ day: 1, month: 1, year: 2026 });
      expect(parseDisplayDate("25/08/1800")).toEqual({ day: 25, month: 8, year: 1800 });
      expect(parseDisplayDate("25/08/2150")).toEqual({ day: 25, month: 8, year: 2150 });
    });

    it("accepts leap day on leap years and rejects leap day on non-leap years", () => {
      expect(parseDisplayDate("29/02/2024")).toEqual({ day: 29, month: 2, year: 2024 });
      expect(parseDisplayDate("29/02/2000")).toEqual({ day: 29, month: 2, year: 2000 });
      expect(parseDisplayDate("29/02/1900")).toBeNull(); // 1900 is not a leap year in Gregorian calendar
      expect(parseDisplayDate("29/02/2023")).toBeNull();
      expect(parseDisplayDate("29/02/2026")).toBeNull();
    });

    it("rejects nonexistent calendar days like 31st of April, June, September, November", () => {
      expect(parseDisplayDate("31/04/2026")).toBeNull();
      expect(parseDisplayDate("31/06/2026")).toBeNull();
      expect(parseDisplayDate("31/09/2026")).toBeNull();
      expect(parseDisplayDate("31/11/2026")).toBeNull();
      expect(parseDisplayDate("30/02/2024")).toBeNull();
      expect(parseDisplayDate("32/01/2026")).toBeNull();
    });

    it("rejects invalid formats, negative values and non-four-digit years", () => {
      expect(parseDisplayDate("invalid")).toBeNull();
      expect(parseDisplayDate("2026-08-25")).toBeNull();
      expect(parseDisplayDate("00/08/2026")).toBeNull();
      expect(parseDisplayDate("25/13/2026")).toBeNull();
      expect(parseDisplayDate("25/08/99")).toBeNull();
      expect(parseDisplayDate("25/08/10000")).toBeNull();
      expect(parseDisplayDate("")).toBeNull();
      expect(parseDisplayDate(null)).toBeNull();
    });
  });

  describe("displayDateToIso", () => {
    it("converts dd/MM/yyyy to YYYY-MM-DD", () => {
      expect(displayDateToIso("25/08/2026")).toBe("2026-08-25");
      expect(displayDateToIso("01/05/2026")).toBe("2026-05-01");
      expect(displayDateToIso("25/08/1800")).toBe("1800-08-25");
    });

    it("accepts valid YYYY-MM-DD directly", () => {
      expect(displayDateToIso("2026-08-25")).toBe("2026-08-25");
      expect(displayDateToIso("1800-08-25")).toBe("1800-08-25");
    });

    it("returns null for invalid strings or nonexistent calendar dates", () => {
      expect(displayDateToIso("invalid")).toBeNull();
      expect(displayDateToIso("31/02/2026")).toBeNull();
      expect(displayDateToIso("2026-02-31")).toBeNull();
      expect(displayDateToIso("")).toBeNull();
      expect(displayDateToIso(null)).toBeNull();
    });
  });

  describe("displayDateToUtcIso", () => {
    it("converts dd/MM/yyyy to YYYY-MM-DDT00:00:00.000Z preserving calendar day", () => {
      expect(displayDateToUtcIso("25/08/2026")).toBe("2026-08-25T00:00:00.000Z");
      expect(displayDateToUtcIso("01/01/2026")).toBe("2026-01-01T00:00:00.000Z");
      expect(displayDateToUtcIso("25/08/1800")).toBe("1800-08-25T00:00:00.000Z");
    });

    it("returns null on invalid input", () => {
      expect(displayDateToUtcIso("31/02/2026")).toBeNull();
      expect(displayDateToUtcIso("")).toBeNull();
      expect(displayDateToUtcIso(null)).toBeNull();
    });
  });

  describe("isValidDisplayDate", () => {
    it("returns true for valid dates and false for invalid ones", () => {
      expect(isValidDisplayDate("25/08/2026")).toBe(true);
      expect(isValidDisplayDate("29/02/2024")).toBe(true);
      expect(isValidDisplayDate("25/08/1800")).toBe(true);
      expect(isValidDisplayDate("31/02/2026")).toBe(false);
      expect(isValidDisplayDate("")).toBe(false);
      expect(isValidDisplayDate(null)).toBe(false);
    });
  });

  describe("formatDisplayDate", () => {
    it("formats ISO strings to dd/MM/yyyy and fallback to dash", () => {
      expect(formatDisplayDate("2026-08-25T00:00:00.000Z")).toBe("25/08/2026");
      expect(formatDisplayDate(undefined)).toBe("—");
      expect(formatDisplayDate("")).toBe("—");
    });
  });
});
