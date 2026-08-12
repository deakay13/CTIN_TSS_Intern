import MockFrmScopeCatalogPort from "@features/dynamicForms/repositories/mock/MockFrmScopeCatalogPort";
import type { IFrmScopeCatalogPort } from "@features/dynamicForms";

describe("MockFrmScopeCatalogPort", () => {
  let scopePort: MockFrmScopeCatalogPort;

  beforeEach(() => {
    scopePort = new MockFrmScopeCatalogPort();
  });

  it("validates Default scope only when valueKey is empty or whitespace", async () => {
    expect(await scopePort.isActiveScopeKey("Default", "")).toBe(true);
    expect(await scopePort.isActiveScopeKey("Default", "   ")).toBe(true);
    expect(await scopePort.isActiveScopeKey("Default", "ANYTHING")).toBe(false);
  });

  it("validates seeded scope keys for Project, Customer, Severity, TicketType, and Status", async () => {
    expect(await scopePort.isActiveScopeKey("Project", "MOCK-PRJ-01")).toBe(true);
    expect(await scopePort.isActiveScopeKey("Project", "mock-prj-01")).toBe(true);
    expect(await scopePort.isActiveScopeKey("Customer", "MOCK-CUS-01")).toBe(true);
    expect(await scopePort.isActiveScopeKey("Severity", "TEST-SEVERITY")).toBe(true);
    expect(await scopePort.isActiveScopeKey("TicketType", "MOCK-TICKET-TYPE")).toBe(true);
    expect(await scopePort.isActiveScopeKey("Status", "MOCK-STATUS")).toBe(true);
  });

  it("rejects non-seeded or arbitrary scope keys", async () => {
    expect(await scopePort.isActiveScopeKey("Project", "UNKN-PRJ-999")).toBe(false);
    expect(await scopePort.isActiveScopeKey("Customer", "RANDOM-CUSTOMER")).toBe(false);
    expect(await scopePort.isActiveScopeKey("Severity", "MAJOR")).toBe(false);
    expect(await scopePort.isActiveScopeKey("Project", "")).toBe(false);
  });

  it("does not expose hard-coded preview tickets", () => {
    expect((scopePort as IFrmScopeCatalogPort).listSampleTickets).toBeUndefined();
  });
});
