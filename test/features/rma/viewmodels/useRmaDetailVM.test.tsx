/** @jest-environment jsdom */
import { act } from "react-test-renderer";
import { useRmaDetailVM } from "@features/rma/viewmodels/useRmaDetailVM";
import { flushPromises, renderHook } from "../../../helpers/renderHook";

const rma = {
  id: 31, code: "RMA-31", ticketId: 42, customerId: 2, projectId: 3,
  oldDeviceId: 501, oldSerialSnapshot: "OLD", ownerId: 17, vendorId: 7,
  rmaCreatedAt: "2026-08-20", outcomeType: "Pending", status: "Draft",
  openOperationKey: "open", consistencyState: "Failed", pendingOperationKey: "op-1",
  lastErrorCode: "RMA_OPERATION_FAILED", version: 'W/"1"', modifiedAt: "2026-08-28T08:00:00Z",
} as any;

describe("useRmaDetailVM", () => {
  test("keeps RMA data and dialog drafts when Communication is unavailable", async () => {
    const communication = {
      getLinkedThread: jest.fn().mockResolvedValue({ state: "Unavailable" }),
      listEvidenceCandidates: jest.fn().mockResolvedValue([]), resolveEvidence: jest.fn(),
    };
    const actor = { email: "user@ctin.vn", displayName: "A" };
    const caseService = { getById: jest.fn().mockResolvedValue(rma) } as any;
    const events = { listPage: jest.fn().mockResolvedValue({ items: [{ id: 1 }], visibleCount: 1 }) } as any;
    const attachments = { list: jest.fn().mockResolvedValue([]) } as any;
    const authorization = { evaluateMany: jest.fn().mockResolvedValue({ "rma.transition": true, "rma.cancel": true, "rma.correct": true }) } as any;
    const hook = await renderHook(() => useRmaDetailVM({
      rmaCaseId: 31,
      actor, caseService, events, attachments, authorization,
      communication: communication as any,
      workflow: {} as any, replacement: {} as any,
    }), {});
    expect(hook.getResult().state).toBe("ready");
    expect(hook.getResult().rmaCase?.id).toBe(31);
    expect(hook.getResult().timeline).toHaveLength(1);
    expect(hook.getResult().communicationState).toBe("unavailable");
    expect(hook.getResult().consistencyAlert).toMatchObject({ state: "Failed", operationKey: "op-1" });
    act(() => hook.getResult().setDialogDraft("cancel", { reason: "Giữ lý do" }));
    await act(async () => { await hook.getResult().retryCommunication(); await flushPromises(); });
    expect(hook.getResult().dialogDrafts.cancel).toEqual({ reason: "Giữ lý do" });
    hook.unmount();
  });

  test("loads evidence lazily and stores only stable reference keys", async () => {
    const candidate = {
      referenceKey: "COMM:TH-1:MSG-1", source: "TicketCommunication", threadKey: "TH-1", messageKey: "MSG-1",
      label: "Email", occurredAt: "2026-08-28T08:00:00Z", url: "https://safe/message",
    };
    const communication = {
      getLinkedThread: jest.fn().mockResolvedValue({ state: "Available", summary: { threadKey: "TH-1", ticketId: 42, rmaCaseId: 31, status: "Active", hasNewInbound: false, openThreadUrl: "https://safe/thread" } }),
      listEvidenceCandidates: jest.fn().mockResolvedValue([candidate]), resolveEvidence: jest.fn(),
    };
    const actor = { email: "user@ctin.vn", displayName: "A" };
    const caseService = { getById: jest.fn().mockResolvedValue({ ...rma, consistencyState: "Consistent" }) } as any;
    const events = { listPage: jest.fn().mockResolvedValue({ items: [], visibleCount: 0 }) } as any;
    const attachments = { list: jest.fn().mockResolvedValue([]) } as any;
    const authorization = { evaluateMany: jest.fn().mockResolvedValue({ "rma.transition": true, "rma.cancel": true, "rma.correct": true }) } as any;
    const hook = await renderHook(() => useRmaDetailVM({
      rmaCaseId: 31, actor, caseService, events, attachments, authorization,
      communication: communication as any, workflow: {} as any, replacement: {} as any,
    }), {});
    expect(communication.listEvidenceCandidates).not.toHaveBeenCalled();
    await act(async () => { await hook.getResult().loadEvidence(); await flushPromises(); });
    act(() => hook.getResult().toggleEvidence(candidate.referenceKey));
    expect(hook.getResult().selectedEvidenceKeys).toEqual(["COMM:TH-1:MSG-1"]);
    hook.unmount();
  });
});
