import * as React from "react";

import type { ITicketCommunicationUiRuntime } from "../contracts/TicketCommunicationUiRuntime";
import { toSupportDataAccessMessage } from "@features/supportCore";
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
  const [permissions, setPermissions] = React.useState({ canOpenCustomer: false, canOpenVendor: false, canSendCustomer: false, canSendVendor: false, canReconcileMessages: false, canConfigureProfile: false });
  const [ticketScope, setTicketScope] = React.useState<Awaited<ReturnType<ITicketCommunicationUiRuntime["loadOverview"]>>["ticketScope"]>();
  const [selectedThread, setSelectedThread] = React.useState<ITicketCommunicationThread>();
  const [messages, setMessages] = React.useState<readonly ITicketCommunicationMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = React.useState(false);
  const [messagesError, setMessagesError] = React.useState<string>();
  const [sending, setSending] = React.useState(false);
  const [retryingMessageKey, setRetryingMessageKey] = React.useState<string>();
  const [sendNotice, setSendNotice] = React.useState<string>();
  const [reconcilingMessageKey, setReconcilingMessageKey] = React.useState<string>();
  const [reconciliationNotice, setReconciliationNotice] = React.useState<string>();
  const [reconciliationError, setReconciliationError] = React.useState<string>();
  const reconciliationOperation = React.useRef<object>();
  const selectionVersion = React.useRef(0);
  const mounted = React.useRef(false);
  const currentContext = React.useRef({ runtime, ticketId });
  currentContext.current = { runtime, ticketId };

  const replaceThread = React.useCallback((thread: ITicketCommunicationThread): void => {
    if (thread.audience === "Customer") setCustomerThread(thread);
    else setVendorThreads((current) => current.map((item) => item.id === thread.id ? thread : item));
    setSelectedThread((current) => current?.id === thread.id ? thread : current);
  }, []);

  const loadMessages = React.useCallback(async (thread?: ITicketCommunicationThread): Promise<void> => {
    selectionVersion.current += 1;
    setReconciliationNotice(undefined);
    setReconciliationError(undefined);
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
      setMessagesError(toSupportDataAccessMessage(caught, "Không thể tải lịch sử email.", "Phiếu hỗ trợ kỹ thuật"));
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
        canReconcileMessages: overview.canReconcileMessages,
        canConfigureProfile: overview.canConfigureProfile === true,
      });
      setTicketScope(overview.ticketScope);
      if (overview.state !== "Available") {
        setState(overview.state === "Forbidden" ? "forbidden" : "unavailable");
        setError(overview.reason);
        return;
      }
      setState("ready");
      const preferred = (selectedThread
        ? [overview.customerThread, ...overview.vendorThreads].find((item) => item?.id === selectedThread.id)
        : undefined) || (audience === "Customer" ? overview.customerThread : overview.vendorThreads[0]);
      await loadMessages(preferred);
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể tải trao đổi email.", "Phiếu hỗ trợ kỹ thuật"));
      setState("error");
    }
  }, [audience, loadMessages, runtime, selectedThread, ticketId]);

  React.useEffect(() => {
    mounted.current = true;
    reconciliationOperation.current = undefined;
    setReconcilingMessageKey(undefined);
    setReconciliationNotice(undefined);
    setReconciliationError(undefined);
    void reload();
    return () => { mounted.current = false; selectionVersion.current += 1; };
  }, [runtime, ticketId]);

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

  const reconcilableMessageKeys = permissions.canReconcileMessages && !messagesLoading
    ? messages.filter((message) => message.threadId === selectedThread?.id && message.direction === "Outbound" &&
      (message.deliveryStatus === "Pending" || message.deliveryStatus === "Processing")).map((message) => message.messageKey)
    : [];

  const reconcile = React.useCallback(async (messageKey: string): Promise<void> => {
    if (!selectedThread || reconciliationOperation.current || reconcilableMessageKeys.indexOf(messageKey) < 0) return;
    const thread = selectedThread;
    const revision = selectionVersion.current;
    const operation = {};
    reconciliationOperation.current = operation;
    const isCurrent = () => mounted.current && reconciliationOperation.current === operation &&
      selectionVersion.current === revision && currentContext.current.runtime === runtime && currentContext.current.ticketId === ticketId;
    setReconcilingMessageKey(messageKey);
    setReconciliationNotice(undefined);
    setReconciliationError(undefined);
    try {
      const result = await runtime.reconcile({ threadId: thread.id, messageKey });
      if (isCurrent()) setReconciliationNotice(result.deliveryStatus === "Sent"
        ? "Đã xác nhận email đã gửi." : result.warning || "Chưa xác nhận được email đã gửi. Vui lòng kiểm tra lại sau.");
    } catch (caught) {
      if (isCurrent()) {
        setReconciliationError(toSupportDataAccessMessage(
          caught,
          "Không thể kiểm tra kết quả gửi. Vui lòng thử lại.",
          "Phiếu hỗ trợ kỹ thuật",
        ));
      }
    } finally {
      if (isCurrent()) {
        try {
          const overview = await runtime.loadOverview(ticketId);
          if (isCurrent()) {
            if (overview.state !== "Available") {
              setState(overview.state === "Forbidden" ? "forbidden" : "unavailable");
              setError(overview.reason);
              setMessages([]);
              setSelectedThread(undefined);
            } else {
              const refreshedMessages = await runtime.loadMessages({ ticketId, threadId: thread.id });
              if (isCurrent()) {
                const refreshedThread = [overview.customerThread, ...overview.vendorThreads].find((item) => item?.id === thread.id);
                setPermissions({
                  canOpenCustomer: overview.canOpenCustomer,
                  canOpenVendor: overview.canOpenVendor,
                  canSendCustomer: overview.canSendCustomer,
                  canSendVendor: overview.canSendVendor,
                  canReconcileMessages: overview.canReconcileMessages,
                  canConfigureProfile: overview.canConfigureProfile === true,
                });
                setTicketScope(overview.ticketScope);
                if (refreshedThread) {
                  replaceThread(refreshedThread);
                  setMessages(refreshedMessages);
                  setMessagesError(undefined);
                } else {
                  setSelectedThread(undefined);
                  setMessages([]);
                  setReconciliationError("Luồng trao đổi không còn khả dụng. Vui lòng tải lại lịch sử email.");
                }
              }
            }
          }
        } catch {
          if (isCurrent()) setReconciliationError("Chưa tải lại được lịch sử sau khi kiểm tra. Vui lòng thử lại.");
        }
      }
      if (reconciliationOperation.current === operation) {
        reconciliationOperation.current = undefined;
        if (mounted.current) setReconcilingMessageKey(undefined);
      }
    }
  }, [reconcilableMessageKeys, replaceThread, runtime, selectedThread, ticketId]);

  return {
    state, error, audience, customerThread, vendorThreads, profiles, permissions, ticketScope,
    selectedThread, messages, messagesLoading, messagesError, sending, retryingMessageKey, sendNotice,
    reload, switchAudience, selectThread: loadMessages, openCustomer, openVendor, send, retry,
    reconcilableMessageKeys, reconcilingMessageKey, reconciliationNotice, reconciliationError, reconcile,
  };
};
