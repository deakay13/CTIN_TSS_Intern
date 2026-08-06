import ReportRootCauseSharePointMapper from "../../../../src/features/reporting/repositories/ReportRootCauseSharePointMapper";

const row = (responseJson: string): Record<string, unknown> => ({
  Id: 10,
  Created: "2026-07-31T10:00:00.000Z",
  TicketId: { Id: 20 },
  ResponseJson: responseJson,
});

describe("ReportRootCauseSharePointMapper", () => {
  it("projects only the configured RootCauseCategory answer", () => {
    expect(new ReportRootCauseSharePointMapper().map(row(JSON.stringify({
      RootCauseCategory: " Network ",
      RootCause: "must not be read",
    })))).toEqual({
      responseId: 10,
      ticketId: 20,
      submittedAt: "2026-07-31T10:00:00.000Z",
      category: "Network",
    });
  });

  it.each([
    JSON.stringify({}),
    JSON.stringify({ RootCauseCategory: "   " }),
    JSON.stringify({ RootCause: "Legacy value" }),
  ])("ignores an absent or blank RootCauseCategory", (responseJson) => {
    expect(new ReportRootCauseSharePointMapper().map(row(responseJson))).toBeUndefined();
  });

  it.each([
    "{broken",
    JSON.stringify({ RootCauseCategory: 42 }),
    JSON.stringify([]),
  ])("fails closed for invalid RootCause source data", (responseJson) => {
    expect(() => new ReportRootCauseSharePointMapper().map(row(responseJson)))
      .toThrow("REPORT_ROOT_CAUSE_SOURCE_INVALID");
  });
});
