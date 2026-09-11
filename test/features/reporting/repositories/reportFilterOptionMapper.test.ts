import ReportFilterOptionMapper from "../../../../src/features/reporting/repositories/reportFilterOptionMapper";

describe("ReportFilterOptionMapper ticket types", () => {
  const mapper = new ReportFilterOptionMapper();

  it("accepts Software and exposes the localized ticket-type labels", () => {
    expect(mapper.mapTicketTypes(["Service Request", "Software", "Incident"])).toEqual({
      ticketTypes: [
        { key: "Incident", label: "Sự cố" },
        { key: "Service Request", label: "Dịch vụ" },
        { key: "Software", label: "Phần mềm" },
      ],
    });
  });

  it("accepts the pre-migration choices without inventing Software", () => {
    expect(mapper.mapTicketTypes(["Incident", "Service Request"])).toEqual({
      ticketTypes: [
        { key: "Incident", label: "Sự cố" },
        { key: "Service Request", label: "Dịch vụ" },
      ],
    });
  });

  it.each([
    ["unknown choice", ["Incident", "Service Request", "Legacy Choice"]],
    ["missing Incident", ["Service Request"]],
    ["missing Service Request", ["Incident"]],
    ["whitespace choice", ["Incident", "Service Request "]],
    ["non-string choice", ["Incident", "Service Request", 1]],
    ["empty metadata", []],
  ])("rejects %s metadata", (_caseName, values) => {
    expect(() => mapper.mapTicketTypes(values)).toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
  });

  it("deduplicates repeated canonical choices", () => {
    expect(mapper.mapTicketTypes(["Incident", "Service Request", "Incident"]).ticketTypes)
      .toEqual([
        { key: "Incident", label: "Sự cố" },
        { key: "Service Request", label: "Dịch vụ" },
      ]);
  });
});
