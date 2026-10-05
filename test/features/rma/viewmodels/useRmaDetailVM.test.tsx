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

  test("exposes the last non-terminal status and forwards the selected reopen target", async () => {
    const rejected = {
      ...rma,
      status: "VendorRejected",
      consistencyState: "Consistent",
      pendingOperationKey: undefined,
      lastErrorCode: undefined,
    };
    const caseService = { getById: jest.fn().mockResolvedValue(rejected) } as any;
    const events = { listPage: jest.fn().mockResolvedValue({ items: [
      { eventType: "SubmittedToVendor", statusBefore: "Draft", statusAfter: "SubmittedToVendor", occurredAt: "2026-08-21T08:00:00Z" },
      { eventType: "VendorRejected", statusBefore: "SubmittedToVendor", statusAfter: "VendorRejected", occurredAt: "2026-08-22T08:00:00Z" },
    ], visibleCount: 2 }) } as any;
    const attachments = { list: jest.fn().mockResolvedValue([]) } as any;
    const authorization = { evaluateMany: jest.fn().mockResolvedValue({
      "rma.reopen": true, "rma.correct": true,
    }) } as any;
    const workflow = { reopen: jest.fn().mockResolvedValue(rejected) } as any;
    const communication = { getLinkedThread: jest.fn().mockResolvedValue({ state: "Unavailable" }) } as any;
    const hook = await renderHook(() => useRmaDetailVM({
      rmaCaseId: 31,
      actor: { email: "user@ctin.vn", displayName: "A" },
      caseService,
      events,
      attachments,
      authorization,
      communication,
      workflow,
      replacement: {} as any,
    }), {});

    const reopen = hook.getResult().actions.find((action) => action.key === "reopen");
    expect(reopen?.reopenTargets).toEqual(["SubmittedToVendor"]);

    await act(async () => {
      await hook.getResult().submitAction({
        key: "reopen",
        operationKey: "reopen-ui",
        occurredAt: "2026-08-23T08:00:00Z",
        reason: "Hãng xem xét lại",
        targetStatus: "SubmittedToVendor",
      });
      await flushPromises();
    });

    expect(workflow.reopen).toHaveBeenCalledWith(expect.objectContaining({ targetStatus: "SubmittedToVendor" }));
    hook.unmount();
  });

  test("returns from a successful mutation before the background detail reload finishes", async () => {
    const reloadGate = (() => {
      let resolve!: (value: any) => void;
      const promise = new Promise<any>((settle) => { resolve = settle; });
      return { promise, resolve };
    })();
    const updated = { ...rma, status: "SubmittedToVendor", version: 'W/"2"' };
    const caseService = { getById: jest.fn()
      .mockResolvedValueOnce(rma)
      .mockImplementationOnce(() => reloadGate.promise) } as any;
    const events = { listPage: jest.fn().mockResolvedValue({ items: [], visibleCount: 0 }) } as any;
    const attachments = { list: jest.fn().mockResolvedValue([]) } as any;
    const authorization = { evaluateMany: jest.fn().mockResolvedValue({ "rma.transition": true, "rma.cancel": true, "rma.correct": true }) } as any;
    const workflow = { submitToVendor: jest.fn().mockResolvedValue(updated) } as any;
    const communication = { getLinkedThread: jest.fn().mockResolvedValue({ state: "Unavailable" }) } as any;
    const hook = await renderHook(() => useRmaDetailVM({
      rmaCaseId: 31,
      actor: { email: "user@ctin.vn", displayName: "A" },
      caseService, events, attachments, authorization, communication,
      workflow, replacement: {} as any,
    }), {});

    let result: boolean | undefined;
    await act(async () => {
      result = await hook.getResult().submitAction({
        key: "submit", operationKey: "submit-fast", occurredAt: "2026-08-29T08:00:00Z",
      });
    });

    expect(result).toBe(true);
    expect(hook.getResult().rmaCase).toMatchObject({ status: "SubmittedToVendor", version: 'W/"2"' });
    reloadGate.resolve(updated);
    await act(async () => { await flushPromises(); });
    hook.unmount();
  });

  test("offers a retry action for a failed Replacement installation with the same operation key", async () => {
    const failedReplacement = {
      ...rma,
      status: "GoodDeviceReceived",
      outcomeType: "Replacement",
      consistencyState: "Failed",
      pendingOperationKey: "replace-op-1",
      lastErrorCode: "RMA_OPERATION_FAILED",
    };
    const repairedReplacement = { ...failedReplacement, consistencyState: "Consistent", pendingOperationKey: undefined };
    const caseService = { getById: jest.fn()
      .mockResolvedValueOnce(failedReplacement)
      .mockResolvedValueOnce(repairedReplacement) } as any;
    const replacement = { finalize: jest.fn().mockResolvedValue(repairedReplacement) } as any;
    const communication = { getLinkedThread: jest.fn().mockResolvedValue({ state: "Unavailable" }) } as any;
    const events = { listPage: jest.fn().mockResolvedValue({ items: [], visibleCount: 0 }) } as any;
    const attachments = { list: jest.fn().mockResolvedValue([]) } as any;
    const authorization = { evaluateMany: jest.fn().mockResolvedValue({ "rma.transition": true, "rma.correct": true }) } as any;
    const hook = await renderHook(() => useRmaDetailVM({
      rmaCaseId: 31,
      actor: { email: "user@ctin.vn", displayName: "A" },
      caseService,
      events,
      attachments,
      authorization,
      communication,
      workflow: {} as any,
      replacement,
    }), {});

    expect(hook.getResult().canReconcile).toBe(true);
    await act(async () => {
      await hook.getResult().reconcilePending();
      await flushPromises();
    });

    expect(replacement.finalize).toHaveBeenCalledWith(expect.objectContaining({
      rmaCaseId: 31,
      operationKey: "replace-op-1",
      expectedVersion: failedReplacement.version,
    }));
    expect(hook.getResult().consistencyAlert).toBeUndefined();
    hook.unmount();
  });
});
