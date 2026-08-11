import { MockFrmStore } from "@features/dynamicForms/repositories/mock/MockFrmStore";
import MockFormResponseRepository from "@features/dynamicForms/repositories/mock/MockFormResponseRepository";
import type { IFormResponse } from "@features/dynamicForms";

describe("MockFormResponseRepository", () => {
  let store: MockFrmStore;
  let repo: MockFormResponseRepository;

  beforeEach(() => {
    store = new MockFrmStore();
    repo = new MockFormResponseRepository(store);
  });

  it("creates form response and pins historical templateCode and version", async () => {
    const responseInput: IFormResponse = {
      id: "",
      ticketId: 101,
      templateCode: "TMP01",
      version: 1,
      templateSnapshot: { templateCode: "TMP01", version: 1, revisionLabel: "1.0", action: "Create", fields: [] },
      answers: { SystemCode: "SYS-CRITICAL" },
      responseSummary: "Mã hệ thống: SYS-CRITICAL",
      submittedAt: new Date().toISOString(),
    };

    const created = await repo.create(responseInput);
    expect(created.id).toBeDefined();
    expect(created.ticketId).toBe(101);
    expect(created.templateCode).toBe("TMP01");
    expect(created.version).toBe(1);

    const ticketResponses = await repo.listByTicket(101);
    expect(ticketResponses.length).toBe(1);
    expect(ticketResponses[0].answers).toEqual({ SystemCode: "SYS-CRITICAL" });
  });

  it("filters responses strictly by ticketId", async () => {
    await repo.create({
      id: "R1",
      ticketId: 101,
      templateCode: "TMP01",
      version: 1,
      templateSnapshot: { templateCode: "TMP01", version: 1, revisionLabel: "1.0", action: "Create", fields: [] },
      answers: {},
      responseSummary: "",
      submittedAt: new Date().toISOString(),
    });
    await repo.create({
      id: "R2",
      ticketId: 102,
      templateCode: "TMP01",
      version: 1,
      templateSnapshot: { templateCode: "TMP01", version: 1, revisionLabel: "1.0", action: "Create", fields: [] },
      answers: {},
      responseSummary: "",
      submittedAt: new Date().toISOString(),
    });

    const ticket101Responses = await repo.listByTicket(101);
    expect(ticket101Responses.length).toBe(1);
    expect(ticket101Responses[0].id).toBe("R1");

    const ticket102Responses = await repo.listByTicket(102);
    expect(ticket102Responses.length).toBe(1);
    expect(ticket102Responses[0].id).toBe("R2");
  });
});
