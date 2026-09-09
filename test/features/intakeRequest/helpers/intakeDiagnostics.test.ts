import { intakeDiagnosticError, intakeDiagnosticFilter, intakeDiagnosticUrl, logIntakeDiagnostic } from "../../../../src/features/intakeRequest/helpers/intakeDiagnostics";

describe("Intake diagnostics", () => {
  it("extracts SharePoint schema failure metadata without exposing the server response", () => {
    const error = new Error('Mã lỗi 400. {"error":{"code":"-1, Microsoft.SharePoint.SPException","message":{"value":"Field MatchedTicketId does not exist. private@example.com Bearer secret"}}}');
    const detail = intakeDiagnosticError(error);
    expect(detail).toMatchObject({ status: 400, category: "schema_or_query", code: "-1, Microsoft.SharePoint.SPException", fieldMentioned: "MatchedTicketId" });
    expect(JSON.stringify(detail)).not.toMatch(/private@example|Bearer|secret/);
  });

  it.each([
    [new Error("Mã lỗi 403. Access denied"), 403, "access_denied"],
    [Object.assign(new Error("Unavailable"), { status: 404 }), 404, "not_found"],
    [new Error("HTTP 429"), 429, "throttled"],
    [new Error("Failed to fetch"), null, "network"],
    [Object.assign(new Error("Operation stopped"), { name: "AbortError" }), null, "timeout"],
  ])("classifies failures using available evidence", (error, status, category) => {
    expect(intakeDiagnosticError(error)).toMatchObject({ status, category });
  });

  it("removes credentials and query strings and describes filters without logging search text", () => {
    expect(intakeDiagnosticUrl("https://user:secret@example.com/sites/TestSite?sig=secret#token"))
      .toBe("https://example.com/sites/TestSite");
    expect(intakeDiagnosticUrl("secret")).toBeNull();
    const filter = intakeDiagnosticFilter({ status: "All", keyword: "private@example.com", fromDate: "2026-09-08" });
    expect(filter).toMatchObject({ hasKeyword: true, hasStatus: false, hasFromDate: true });
    expect(JSON.stringify(filter)).not.toContain("private@example.com");
  });

  it("does not break data loading when a browser console hook throws", () => {
    const spy = jest.spyOn(console, "info").mockImplementation(() => { throw new Error("Console unavailable"); });
    try {
      expect(() => logIntakeDiagnostic("test", {})).not.toThrow();
    } finally { spy.mockRestore(); }
  });
});
