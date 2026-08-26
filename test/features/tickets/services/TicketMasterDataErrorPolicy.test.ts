import { classifyTicketMasterDataError } from "@features/tickets/services/policies/TicketMasterDataErrorPolicy";

const contextualError = (message: string, ticketContext?: Record<string, unknown>): Error =>
  Object.assign(new Error(message), { ticketContext });

describe("TicketMasterDataErrorPolicy", () => {
  it("classifies a Project-Customer mismatch without confusing it with device scope", () => {
    const result = classifyTicketMasterDataError(contextualError(
      "Project #61 does not belong to Customer #66.",
      { scope: "Project", customerId: 66, customerName: "VNPT", projectId: 61, projectCode: "PRJ-61" },
    ));

    expect(result).toEqual({
      code: "CustomerProjectMismatch",
      context: expect.objectContaining({
        scope: "Project",
        customerName: "VNPT",
        projectCode: "PRJ-61",
      }),
    });
  });

  it("classifies an expired Project and preserves service dates", () => {
    const result = classifyTicketMasterDataError(contextualError(
      "Project #61 is outside its service period.",
      { scope: "Project", projectId: 61, projectCode: "PRJ-61", serviceEndDate: "2026-08-20T23:59:59.000Z" },
    ));

    expect(result).toEqual(expect.objectContaining({
      code: "ProjectServiceExpired",
      context: expect.objectContaining({ projectCode: "PRJ-61", serviceEndDate: "2026-08-20T23:59:59.000Z" }),
    }));
  });

  it("classifies a Project whose service has not started and preserves the start date", () => {
    const result = classifyTicketMasterDataError(contextualError(
      "Project #61 has not started its service period.",
      { scope: "Project", projectId: 61, projectCode: "PRJ-61", serviceStartDate: "2099-01-01T00:00:00.000Z" },
    ));

    expect(result).toEqual(expect.objectContaining({
      code: "ProjectServiceNotStarted",
      context: expect.objectContaining({ projectCode: "PRJ-61", serviceStartDate: "2099-01-01T00:00:00.000Z" }),
    }));
  });

  it("distinguishes Project not found from inactive Project", () => {
    expect(classifyTicketMasterDataError(new Error("Project #61 was not found."))).toEqual({
      code: "ProjectNotFound",
      context: { scope: "Project" },
    });
  });

  it("classifies an inactive Customer", () => {
    expect(classifyTicketMasterDataError(new Error("Customer #66 is not active."))).toEqual({
      code: "CustomerInactive",
      context: { scope: "Customer" },
    });
  });

  it("keeps Device-Project mismatch separate from Device not found", () => {
    expect(classifyTicketMasterDataError(new Error("Device #100 does not belong to Project #61."))).toEqual({
      code: "DeviceProjectMismatch",
      context: { scope: "Device" },
    });
    expect(classifyTicketMasterDataError(new Error("Device #100 was not found."))).toEqual({
      code: "DeviceNotFound",
      context: { scope: "Device" },
    });
  });

  it("classifies invalid Severity and missing SLA configuration", () => {
    expect(classifyTicketMasterDataError(new Error("Severity #2 was not found."))).toEqual({
      code: "SeverityNotFound",
      context: { scope: "Severity" },
    });
    expect(classifyTicketMasterDataError(new Error("No valid SLA mapping is configured for Project #61 and Severity #2."))).toEqual({
      code: "SlaNotConfigured",
      context: { scope: "SLA" },
    });
  });
});
