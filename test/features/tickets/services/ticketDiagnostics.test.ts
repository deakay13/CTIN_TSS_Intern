import { createTicketDiagnostics } from "@features/tickets/services/ticketDiagnostics";

describe("ticket diagnostics", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("keeps trace and compatibility warnings silent by default", () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const diagnostics = createTicketDiagnostics(() => false);

    diagnostics.info("trace");
    diagnostics.warn("warning");

    expect(info).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("allows diagnostics through an explicit opt-in", () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const diagnostics = createTicketDiagnostics(() => true);

    diagnostics.info("trace");

    expect(info).toHaveBeenCalledWith("trace");
  });
});
