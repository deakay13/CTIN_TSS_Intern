import { RmaVendorCommunicationAdapter } from "../../../../src/webparts/tss/composition/rma/RmaVendorCommunicationAdapter";
import { createRmaRuntime } from "../../../../src/webparts/tss/composition/rma/RmaRuntime";

describe("RMA Vendor Communication isolation", () => {
  test("degrades to Unavailable when the TKT public read API is absent", async () => {
    const adapter = new RmaVendorCommunicationAdapter(undefined);
    await expect(adapter.getLinkedThread({ rmaCaseId: 31, ticketId: 42, actorEmail: "USER@CTIN.VN" }))
      .resolves.toEqual({ state: "Unavailable" });
    await expect(adapter.listEvidenceCandidates({ rmaCaseId: 31, ticketId: 42, actorEmail: "user@ctin.vn" }))
      .resolves.toEqual([]);
  });

  test("validates scope and intersects requested evidence with current authorized candidates", async () => {
    const api = {
      getVendorThreadByRmaCaseId: jest.fn().mockResolvedValue({
        state: "Available",
        thread: { threadKey: "TH-1", ticketId: 42, rmaCaseId: 31, status: "Active", hasNewInbound: true, openThreadUrl: "https://safe/thread" },
      }),
      listVendorEvidence: jest.fn().mockResolvedValue([
        { threadKey: "TH-1", messageKey: "MSG-1", label: "Email vendor", occurredAt: "2026-08-28T08:00:00Z", url: "https://safe/message" },
        { threadKey: "TH-1", messageKey: "MSG-1", attachmentKey: "ATT-1", label: "Bien-ban.pdf", occurredAt: "2026-08-28T08:00:00Z", url: "https://safe/file" },
      ]),
    };
    const adapter = new RmaVendorCommunicationAdapter(api as any);
    const candidates = await adapter.listEvidenceCandidates({ rmaCaseId: 31, ticketId: 42, actorEmail: "USER@CTIN.VN" });
    expect(api.listVendorEvidence).toHaveBeenCalledWith({ rmaCaseId: 31, ticketId: 42, actorEmail: "user@ctin.vn" });
    expect(candidates.map((item) => item.referenceKey)).toEqual([
      "COMM:TH-1:MSG-1", "COMM:TH-1:MSG-1:ATT:ATT-1",
    ]);
    const resolved = await adapter.resolveEvidence({
      rmaCaseId: 31, ticketId: 42, actorEmail: "user@ctin.vn", referenceKeys: ["COMM:TH-1:MSG-1"],
    });
    expect(resolved).toEqual([{ referenceKey: "COMM:TH-1:MSG-1", source: "TicketCommunication", threadKey: "TH-1", messageKey: "MSG-1", label: "Email vendor", occurredAt: "2026-08-28T08:00:00Z" }]);
    await expect(adapter.resolveEvidence({
      rmaCaseId: 31, ticketId: 42, actorEmail: "user@ctin.vn", referenceKeys: ["https://attacker/file"],
    })).rejects.toMatchObject({ code: "RMA_COMMUNICATION_REFERENCE_INVALID" });
  });

  test("rejects a mismatched RMA/Ticket thread and exposes no write API", async () => {
    const api = {
      getVendorThreadByRmaCaseId: jest.fn().mockResolvedValue({
        state: "Available",
        thread: { threadKey: "TH-X", ticketId: 999, rmaCaseId: 31, status: "Active", hasNewInbound: false, openThreadUrl: "https://safe/thread" },
      }),
      listVendorEvidence: jest.fn().mockResolvedValue([]),
    };
    const adapter = new RmaVendorCommunicationAdapter(api as any);
    await expect(adapter.getLinkedThread({ rmaCaseId: 31, ticketId: 42, actorEmail: "user@ctin.vn" }))
      .resolves.toEqual({ state: "Unavailable" });
    expect((adapter as any).send).toBeUndefined();
    expect((adapter as any).reply).toBeUndefined();
    expect((adapter as any).archive).toBeUndefined();
    expect((adapter as any).delete).toBeUndefined();
  });

  test("rejects unsafe thread and evidence URLs at the anti-corruption boundary", async () => {
    const unsafeThreadApi = {
      getVendorThreadByRmaCaseId: jest.fn().mockResolvedValue({
        state: "Available",
        thread: {
          threadKey: "TH-1", ticketId: 42, rmaCaseId: 31, status: "Active",
          hasNewInbound: false, openThreadUrl: "javascript:alert(1)",
        },
      }),
      listVendorEvidence: jest.fn().mockResolvedValue([]),
    };
    await expect(new RmaVendorCommunicationAdapter(unsafeThreadApi as any).getLinkedThread({
      rmaCaseId: 31, ticketId: 42, actorEmail: "user@ctin.vn",
    })).resolves.toEqual({ state: "Unavailable" });

    const unsafeEvidenceApi = {
      getVendorThreadByRmaCaseId: jest.fn().mockResolvedValue({
        state: "Available",
        thread: {
          threadKey: "TH-1", ticketId: 42, rmaCaseId: 31, status: "Active",
          hasNewInbound: false, openThreadUrl: "https://safe/thread",
        },
      }),
      listVendorEvidence: jest.fn().mockResolvedValue([
        { threadKey: "TH-1", messageKey: "MSG-1", label: "Unsafe", occurredAt: "2026-08-28T08:00:00Z", url: "data:text/html,bad" },
        { threadKey: "TH-1", messageKey: "MSG-2", label: "Safe", occurredAt: "2026-08-28T08:00:00Z", url: "/sites/tss/safe" },
      ]),
    };
    const candidates = await new RmaVendorCommunicationAdapter(unsafeEvidenceApi as any).listEvidenceCandidates({
      rmaCaseId: 31, ticketId: 42, actorEmail: "user@ctin.vn",
    });
    expect(candidates.map((item) => item.messageKey)).toEqual(["MSG-2"]);
  });

  test("composes a deterministic mock runtime without legacy operationsRuntime", async () => {
    const runtime = createRmaRuntime({
      pageContext: {
        web: { absoluteUrl: "https://tenant.sharepoint.com/sites/tss" },
        user: { email: "mock.user@ctin.vn" },
      },
      spHttpClient: {},
    } as any, { email: "mock.user@ctin.vn", displayName: "Người dùng mẫu" } as any, false);
    expect(runtime.caseService).toBeDefined();
    expect(runtime.workflowService).toBeDefined();
    expect(runtime.replacementCoordinator).toBeDefined();
    expect((runtime as any).operationsRuntime).toBeUndefined();
    await expect(runtime.accessService.resolve("mock.user@ctin.vn"))
      .resolves.toMatchObject({ hasAnyAccess: true });
  });
});
