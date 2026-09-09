/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";
import { DefaultButton, MessageBar } from "@fluentui/react";
import type { ITicketCommunicationUiRuntime } from "@features/ticketCommunication/contracts/TicketCommunicationUiRuntime";
import type { ITicketCommunicationMessage, ITicketCommunicationThread, ITicketCommunicationSendResult } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { useTicketCommunicationVM } from "@features/ticketCommunication/viewmodels/useTicketCommunicationVM";
import { TicketCommunicationPanel } from "@features/ticketCommunication/components/TicketCommunicationPanel";

type Vm = ReturnType<typeof useTicketCommunicationVM>;
const Probe: React.FC<{ id: number; runtime: ITicketCommunicationUiRuntime; capture: (vm: Vm) => void }> = ({ id, runtime, capture }) => {
  capture(useTicketCommunicationVM(id, runtime));
  return null;
};
const customer = (ticketId: number): ITicketCommunicationThread => ({ id: ticketId === 10 ? 7 : 17, version: '"t1"',
  threadKey: `thread-${ticketId}`, ticketId, audience: "Customer", senderMailbox: "flow@example.com", status: "Active",
  hasNewInbound: false, idempotencyKey: `open-${ticketId}` });
const vendor: ITicketCommunicationThread = { ...customer(10), id: 8, threadKey: "vendor-10", audience: "Vendor", vendorId: 2, mailboxProfileId: 9 };
function history(threadId: number): ITicketCommunicationMessage[] {
  return (["Pending", "Processing", "Sent", "Failed", "Received"] as const).map((deliveryStatus, index) => ({
    id: threadId * 10 + index, version: '"m1"', messageKey: `M${threadId}-${index}`, threadId, threadKey: `thread-${threadId}`,
    ticketId: threadId < 10 ? 10 : 20, direction: index === 4 ? "Inbound" : "Outbound", fromAddress: "flow@example.com",
    to: [], cc: [], replyTo: [], subject: `Email ${index}`, bodyPreview: "Nội dung", attachments: [], archiveStatus: "Succeeded",
    archiveRetryCount: 0, deliveryStatus, references: [], occurredAt: "2026-09-07T00:00:00Z", idempotencyKey: `op-${index}`, correlationId: `op-${index}`,
  }));
}
const renderers: ReturnType<typeof create>[] = [];
afterEach(() => { act(() => renderers.splice(0).forEach((renderer) => renderer.unmount())); });

async function setup(canReconcileMessages = true, panel = false) {
  let rows = history(7);
  const overview = (id: number) => ({ state: "Available" as const, customerThread: customer(id), vendorThreads: [vendor], vendorProfiles: [],
    canOpenCustomer: false, canOpenVendor: false, canSendCustomer: false, canSendVendor: false, canReconcileMessages });
  const runtime = {
    actorEmail: "agent@example.com", loadOverview: jest.fn(async (id: number) => overview(id)),
    loadMessages: jest.fn(async ({ threadId }: { threadId: number }) => threadId === 7 ? rows : history(threadId)),
    openCustomer: jest.fn(), openVendor: jest.fn(), send: jest.fn(), retry: jest.fn(), markRead: jest.fn(),
    reconcile: jest.fn(async ({ messageKey }: { messageKey: string }): Promise<ITicketCommunicationSendResult> => {
      rows = rows.map((row) => row.messageKey === messageKey ? { ...row, deliveryStatus: "Sent" } : row);
      return { messageKey, deliveryStatus: "Sent" };
    }),
  };
  let current: Vm;
  const capture = (value: Vm) => { current = value; };
  let renderer: ReturnType<typeof create>;
  await act(async () => { renderer = create(panel ? <TicketCommunicationPanel ticketId={10} runtime={runtime} /> : <Probe id={10} runtime={runtime} capture={capture} />); });
  renderers.push(renderer!);
  return { runtime, renderer: renderer!, get vm() { return current!; }, capture };
}

describe("outbound reconciliation ViewModel and UI", () => {
  it("derives eligible Pending/Processing keys independently from compose permission", async () => {
    const f = await setup();
    expect(f.vm.permissions.canSendCustomer).toBe(false);
    expect(f.vm.reconcilableMessageKeys).toEqual(["M7-0", "M7-1"]);
    await act(async () => { await f.vm.reconcile("M7-2"); });
    expect(f.runtime.reconcile).not.toHaveBeenCalled();
  });

  it("denies both the action and a direct callback when capability is missing", async () => {
    const f = await setup(false);
    expect(f.vm.reconcilableMessageKeys).toEqual([]);
    await act(async () => { await f.vm.reconcile("M7-0"); });
    expect(f.runtime.reconcile).not.toHaveBeenCalled();
  });

  it("blocks duplicate clicks synchronously and refreshes message and thread data after success", async () => {
    const f = await setup();
    let finish!: (result: ITicketCommunicationSendResult) => void;
    f.runtime.reconcile.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    let first!: Promise<void>;
    await act(async () => {
      const action = f.vm.reconcile;
      first = action("M7-0");
      await action("M7-0");
    });
    expect(f.runtime.reconcile).toHaveBeenCalledTimes(1);
    expect(f.vm.reconcilingMessageKey).toBe("M7-0");
    await act(async () => { finish({ messageKey: "M7-0", deliveryStatus: "Sent" }); await first; });
    expect(f.vm.reconcilingMessageKey).toBeUndefined();
    expect(f.vm.reconciliationNotice).toBe("Đã xác nhận email đã gửi.");
    expect(f.runtime.loadOverview).toHaveBeenCalledTimes(2);
    expect(f.runtime.loadMessages).toHaveBeenCalledTimes(2);
  });

  it("keeps uncertain results actionable and catches errors without rejected UI promises", async () => {
    const f = await setup();
    f.runtime.reconcile.mockResolvedValueOnce({ messageKey: "M7-0", deliveryStatus: "Pending", warning: "Chưa xác nhận được kết quả." });
    await act(async () => { await f.vm.reconcile("M7-0"); });
    expect(f.vm.reconciliationNotice).toBe("Chưa xác nhận được kết quả.");
    f.runtime.reconcile.mockRejectedValueOnce(new Error("Không đủ quyền kiểm tra."));
    await act(async () => { await f.vm.reconcile("M7-0"); });
    expect(f.vm.reconciliationError).toBe("Không đủ quyền kiểm tra.");
    expect(f.vm.reconciliationNotice).toBeUndefined();
    expect(f.vm.reconcilingMessageKey).toBeUndefined();
    expect(f.runtime.loadMessages).toHaveBeenCalledTimes(3);
  });

  it.each(["thread", "ticket", "runtime", "unmount"])("discards late reconciliation after %s change", async (change) => {
    const f = await setup();
    let finish!: (result: ITicketCommunicationSendResult) => void;
    f.runtime.reconcile.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    let pending!: Promise<void>;
    await act(async () => { pending = f.vm.reconcile("M7-0"); });
    await act(async () => {
      if (change === "thread") await f.vm.selectThread(vendor);
      if (change === "ticket") f.renderer.update(<Probe id={20} runtime={f.runtime} capture={f.capture} />);
      if (change === "runtime") f.renderer.update(<Probe id={10} runtime={{ ...f.runtime }} capture={f.capture} />);
      if (change === "unmount") f.renderer.unmount();
    });
    const reads = f.runtime.loadMessages.mock.calls.length;
    await act(async () => { finish({ messageKey: "M7-0", deliveryStatus: "Sent" }); await pending; });
    expect(f.runtime.loadMessages).toHaveBeenCalledTimes(reads);
    expect(f.vm.reconciliationNotice).toBeUndefined();
    if (change === "thread") expect(f.vm.selectedThread?.id).toBe(8);
    if (change === "ticket") expect(f.vm.selectedThread?.id).toBe(17);
  });

  it("hides history when the overview revokes access without reading messages again", async () => {
    const f = await setup();
    (f.runtime.loadOverview as jest.Mock).mockResolvedValueOnce({ state: "Forbidden", vendorThreads: [], vendorProfiles: [], reason: "Không có quyền." });
    await act(async () => { await f.vm.reconcile("M7-0"); });
    expect(f.vm.state).toBe("forbidden");
    expect(f.vm.messages).toEqual([]);
    expect(f.vm.selectedThread).toBeUndefined();
    expect(f.runtime.loadMessages).toHaveBeenCalledTimes(1);
  });

  it("discards a late history refresh and releases the action after a selection change", async () => {
    const f = await setup();
    let finish!: (rows: ITicketCommunicationMessage[]) => void;
    f.runtime.loadMessages.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    let pending!: Promise<void>;
    await act(async () => { pending = f.vm.reconcile("M7-0"); });
    await act(async () => { await f.vm.selectThread(vendor); });
    await act(async () => { finish(history(7)); await pending; });
    expect(f.vm.selectedThread?.id).toBe(8);
    expect(f.vm.messages[0].threadId).toBe(8);
    expect(f.vm.reconcilingMessageKey).toBeUndefined();
    expect(f.vm.reconciliationNotice).toBeUndefined();
    await act(async () => { await f.vm.reconcile("M8-0"); });
    expect(f.runtime.reconcile).toHaveBeenCalledTimes(2);
  });

  it("renders supplied actions and an independent result notice when composing is unavailable", async () => {
    const f = await setup(true, true);
    const actions = f.renderer.root.findAllByType(DefaultButton).filter((button) => button.props.text === "Kiểm tra kết quả gửi");
    expect(actions).toHaveLength(2);
    expect(actions[0].props.ariaLabel).toBe("Kiểm tra kết quả gửi: Email 0");
    await act(async () => { actions[0].props.onClick(); });
    expect(f.runtime.reconcile).toHaveBeenCalledWith({ threadId: 7, messageKey: "M7-0" });
    expect(f.renderer.root.findAllByType(MessageBar).some((bar) => bar.props.children === "Đã xác nhận email đã gửi.")).toBe(true);
    expect(f.renderer.root.findAllByType(DefaultButton).filter((button) => button.props.text === "Kiểm tra kết quả gửi")).toHaveLength(1);
    expect(f.runtime.send).not.toHaveBeenCalled();
    expect(f.runtime.retry).not.toHaveBeenCalled();
  });

  it("renders busy buttons disabled and exposes a recoverable error", async () => {
    const f = await setup(true, true);
    let fail!: (error: Error) => void;
    f.runtime.reconcile.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    await act(async () => { f.renderer.root.findAllByType(DefaultButton).find((button) => button.props.text === "Kiểm tra kết quả gửi")!.props.onClick(); });
    const actions = f.renderer.root.findAllByType(DefaultButton);
    expect(actions.find((button) => button.props.text === "Đang kiểm tra...")?.props.disabled).toBe(true);
    expect(actions.find((button) => button.props.text === "Kiểm tra kết quả gửi")?.props.disabled).toBe(true);
    await act(async () => { fail(new Error("Chưa thể kiểm tra. Vui lòng thử lại.")); });
    expect(f.renderer.root.findAllByType(MessageBar).some((bar) => /Chưa thể kiểm tra/.test(String(bar.props.children)))).toBe(true);
    expect(f.renderer.root.findAllByType(DefaultButton).filter((button) => button.props.text === "Kiểm tra kết quả gửi").every((button) => !button.props.disabled)).toBe(true);
  });
});
