import * as React from "react";

import type { ITicketCommunicationUiRuntime } from "../contracts/TicketCommunicationUiRuntime";
import type {
  ICommunicationUploadInput,
  ITicketCommunicationMessage,
  ITicketCommunicationThread,
} from "../contracts/TicketCommunicationContracts";

export type CommunicationVmState = "loading" | "ready" | "error" | "forbidden" | "unavailable";

export const useTicketCommunicationVM = (ticketId: number, runtime: ITicketCommunicationUiRuntime) => {
  const [state, setState] = React.useState<CommunicationVmState>("loading");
  const [error, setError] = React.useState<string>();
  const [audience, setAudience] = React.useState<"Customer" | "Vendor">("Customer");
  const [customerThread, setCustomerThread] = React.useState<ITicketCommunicationThread>();
  const [vendorThreads, setVendorThreads] = React.useState<readonly ITicketCommunicationThread[]>([]);
  const [profiles, setProfiles] = React.useState<Awaited<ReturnType<ITicketCommunicationUiRuntime["loadOverview"]>>["vendorProfiles"]>([]);
  const [permissions, setPermissions] = React.useState({ canOpenCustomer: false, canOpenVendor: false, canSendCustomer: false, canSendVendor: false });
  const [selectedThread, setSelectedThread] = React.useState<ITicketCommunicationThread>();
  const [messages, setMessages] = React.useState<readonly ITicketCommunicationMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = React.useState(false);
  const [messagesError, setMessagesError] = React.useState<string>();
  const [sending, setSending] = React.useState(false);
  const [retryingMessageKey, setRetryingMessageKey] = React.useState<string>();
  const [sendNotice, setSendNotice] = React.useState<string>();

  const replaceThread = React.useCallback((thread: ITicketCommunicationThread): void => {
    if (thread.audience === "Customer") setCustomerThread(thread);
    else setVendorThreads((current) => current.map((item) => item.id === thread.id ? thread : item));
    setSelectedThread((current) => current?.id === thread.id ? thread : current);
  }, []);

  const loadMessages = React.useCallback(async (thread?: ITicketCommunicationThread): Promise<void> => {
    setSelectedThread(thread);
    setMessages([]);
    setMessagesError(undefined);
    if (!thread) return;
    setMessagesLoading(true);
    try {
      setMessages(await runtime.loadMessages({ ticketId, threadId: thread.id }));
      if (thread.hasNewInbound) {
        try {
          replaceThread(await runtime.markRead({ threadId: thread.id, expectedVersion: thread.version }));
        } catch {
          // A concurrent inbound must keep the unread marker for the next refresh.
        }
      }
    } catch (caught) {
      setMessagesError(caught instanceof Error ? caught.message : "Không thể tải lịch sử email.");
    } finally {
      setMessagesLoading(false);
    }
  }, [replaceThread, runtime, ticketId]);

  const reload = React.useCallback(async (): Promise<void> => {
    setState("loading");
    setError(undefined);
    try {
      const overview = await runtime.loadOverview(ticketId);
      setCustomerThread(overview.customerThread);
      setVendorThreads(overview.vendorThreads);
      setProfiles(overview.vendorProfiles);
      setPermissions({
        canOpenCustomer: overview.canOpenCustomer,
        canOpenVendor: overview.canOpenVendor,
        canSendCustomer: overview.canSendCustomer,
        canSendVendor: overview.canSendVendor,
      });
      if (overview.state !== "Available") {
        setState(overview.state === "Forbidden" ? "forbidden" : "unavailable");
        setError(overview.reason);
        return;
      }
      setState("ready");
      const preferred = selectedThread
        ? [overview.customerThread, ...overview.vendorThreads].find((item) => item?.id === selectedThread.id)
        : audience === "Customer" ? overview.customerThread : overview.vendorThreads[0];
      await loadMessages(preferred);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể tải trao đổi email.");
      setState("error");
    }
  }, [audience, loadMessages, runtime, selectedThread, ticketId]);

  React.useEffect(() => { void reload(); }, [runtime, ticketId]);

  const switchAudience = React.useCallback((value: "Customer" | "Vendor") => {
    setAudience(value);
    void loadMessages(value === "Customer" ? customerThread : vendorThreads[0]);
  }, [customerThread, loadMessages, vendorThreads]);

  const openCustomer = React.useCallback(async (): Promise<void> => {
    setSending(true);
    try {
      const thread = await runtime.openCustomer(ticketId, `open-customer:${ticketId}`);
      setCustomerThread(thread);
      await loadMessages(thread);
    } finally { setSending(false); }
  }, [loadMessages, runtime, ticketId]);

  const openVendor = React.useCallback(async (profileId: number): Promise<void> => {
    const profile = profiles.find((item) => item.id === profileId);
    if (!profile) return;
    setSending(true);
    try {
      const thread = await runtime.openVendor({
        ticketId, vendorId: profile.vendorId, mailboxProfileId: profile.id,
        operationKey: `open-vendor:${ticketId}:${profile.id}:${Date.now()}`,
      });
      setVendorThreads((current) => [...current, thread]);
      await loadMessages(thread);
    } finally { setSending(false); }
  }, [loadMessages, profiles, runtime, ticketId]);

  const send = React.useCallback(async (input: {
    readonly to: readonly string[];
    readonly cc: readonly string[];
    readonly subject: string;
    readonly bodyHtml: string;
    readonly attachments: readonly ICommunicationUploadInput[];
  }): Promise<void> => {
    if (!selectedThread) return;
    setSending(true);
    setSendNotice(undefined);
    try {
      const result = await runtime.send({
        ...input,
        threadId: selectedThread.id,
        expectedThreadVersion: selectedThread.version,
        operationKey: `send:${selectedThread.threadKey}:${Date.now()}`,
      });
      setSendNotice(result.deliveryStatus === "Sent" ? "Email đã được gửi." : result.warning || "Email đã được ghi nhận và đang chờ gửi.");
      await reload();
    } finally { setSending(false); }
  }, [reload, runtime, selectedThread]);

  const retry = React.useCallback(async (messageKey: string): Promise<void> => {
    if (!selectedThread) return;
    setRetryingMessageKey(messageKey);
    setSendNotice(undefined);
    try {
      const result = await runtime.retry({ threadId: selectedThread.id, messageKey });
      setSendNotice(result.deliveryStatus === "Sent" ? "Email đã được gửi lại." : result.warning || "Email đang chờ gửi lại.");
      await loadMessages(selectedThread);
    } finally {
      setRetryingMessageKey(undefined);
    }
  }, [loadMessages, runtime, selectedThread]);

  return {
    state, error, audience, customerThread, vendorThreads, profiles, permissions,
    selectedThread, messages, messagesLoading, messagesError, sending, retryingMessageKey, sendNotice,
    reload, switchAudience, selectThread: loadMessages, openCustomer, openVendor, send, retry,
  };
};
