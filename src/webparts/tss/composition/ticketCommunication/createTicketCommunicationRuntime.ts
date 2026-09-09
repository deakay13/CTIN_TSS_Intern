import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_POWER_AUTOMATE_FLOW_URL,
  ENV_TSS_CUSTOMER_COMM_MAILBOX,
  ENV_TSS_DATA_SOURCE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_COMM_ARCHIVE_LIBRARY_TITLE,
} from "@config/EnvConfig";
import type { ICurrentUser } from "@core/models";
import { PowerAutomateEmailService } from "@core/services";
import { AuthorizationService } from "@features/supportAccess/services";
import {
  SharePointPermissionActionRepository,
  SharePointPermissionAssignmentRepository,
  SharePointPermissionSetRepository,
} from "@features/supportAccess/repositories";
import {
  SharePointSupportTeamRepository,
} from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";
import type { IRmaRuntime } from "@features/rma";
import type { ITicketUiRuntime } from "@features/tickets";
import SharePointTicketStore from "@features/tickets/adapters/sharepointAdapter/SharePointTicketStore";
import type { ITicketCommunicationReadApi } from "@features/ticketCommunication/contracts/TicketCommunicationReadApi";
import type {
  ITicketCommunicationArchivePort,
  ITicketCommunicationAuthorizationPort,
  ITicketCommunicationCommandTransport,
  ITicketCommunicationNotificationPort,
  ITicketCommunicationTicketPort,
  IVendorCommunicationMailboxReadinessPort,
} from "@features/ticketCommunication/contracts/TicketCommunicationPorts";
import type { ITicketCommunicationMessage, ITicketCommunicationTicketSnapshot, ITicketCommunicationTransportResult } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { TICKET_COMMUNICATION_ACTION_CODES, TicketCommunicationError } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import type { ITicketCommunicationOverview, ITicketCommunicationUiRuntime } from "@features/ticketCommunication/contracts/TicketCommunicationUiRuntime";
import {
  InMemoryCommunicationMessageRepository,
  InMemoryCommunicationThreadRepository,
  InMemoryVendorCommunicationProfileRepository,
} from "@features/ticketCommunication/repositories/mock/InMemoryTicketCommunicationRepositories";
import { SharePointCommunicationArchiveRepository } from "@features/ticketCommunication/repositories/SharePointCommunicationArchiveRepository";
import { SharePointCommunicationMessageRepository } from "@features/ticketCommunication/repositories/SharePointCommunicationMessageRepository";
import { SharePointCommunicationThreadRepository } from "@features/ticketCommunication/repositories/SharePointCommunicationThreadRepository";
import { SharePointVendorCommunicationProfileRepository } from "@features/ticketCommunication/repositories/SharePointVendorCommunicationProfileRepository";
import { TicketCommunicationMessageService } from "@features/ticketCommunication/services/TicketCommunicationMessageService";
import { TicketCommunicationReconciliationService } from "@features/ticketCommunication/services/TicketCommunicationReconciliationService";
import { TicketCommunicationReadApiService } from "@features/ticketCommunication/services/TicketCommunicationReadApiService";
import { TicketCommunicationThreadService } from "@features/ticketCommunication/services/TicketCommunicationThreadService";
import { VendorCommunicationProfileService } from "@features/ticketCommunication/services/VendorCommunicationProfileService";

import {
  PowerAutomateTicketCommunicationTransport,
  validateTicketCommunicationEmailConfig,
} from "./PowerAutomateTicketCommunicationTransport";
import { TicketCommunicationAuthorizationAdapter } from "./TicketCommunicationAuthorizationAdapter";
import { TicketCommunicationNotificationAdapter } from "./TicketCommunicationNotificationAdapter";
import { TicketCommunicationRmaAdapter } from "./TicketCommunicationRmaAdapter";
import { TicketCommunicationTicketAdapter } from "./TicketCommunicationTicketAdapter";

export interface ITicketCommunicationRuntime {
  readonly ui: ITicketCommunicationUiRuntime;
  readonly readApi: ITicketCommunicationReadApi;
  readonly threadService: TicketCommunicationThreadService;
  readonly messageService: TicketCommunicationMessageService;
  readonly profileService: VendorCommunicationProfileService;
}

class TicketCommunicationUiFacade implements ITicketCommunicationUiRuntime {
  public constructor(
    public readonly actorEmail: string,
    private readonly enabled: boolean,
    private readonly disabledReason: string,
    private readonly threads: InMemoryCommunicationThreadRepository | SharePointCommunicationThreadRepository,
    private readonly messages: InMemoryCommunicationMessageRepository | SharePointCommunicationMessageRepository,
    private readonly profiles: InMemoryVendorCommunicationProfileRepository | SharePointVendorCommunicationProfileRepository,
    private readonly tickets: ITicketCommunicationTicketPort,
    private readonly authorization: ITicketCommunicationAuthorizationPort,
    private readonly archive: ITicketCommunicationArchivePort,
    private readonly threadService: TicketCommunicationThreadService,
    private readonly messageService: TicketCommunicationMessageService,
    private readonly reconciliationService: TicketCommunicationReconciliationService,
    private readonly initialization: Promise<void>,
    public readonly profileService?: VendorCommunicationProfileService,
  ) {}

  public async loadOverview(ticketId: number): Promise<ITicketCommunicationOverview> {
    await this.initialization;
    if (!this.enabled) return this.empty("Unavailable", this.disabledReason);
    const ticket = await this.tickets.getTicket(ticketId, this.actorEmail);
    if (!ticket) return this.empty("Forbidden", "Không có quyền truy cập phiếu.");
    const view = await this.authorization.can({ actorEmail: this.actorEmail, action: TICKET_COMMUNICATION_ACTION_CODES.view, ticket });
    if (!view) return this.empty("Forbidden", "Không có quyền xem trao đổi email.");
    const all = await this.threads.listByTicketId(ticketId);
    const actions = await Promise.all([
      TICKET_COMMUNICATION_ACTION_CODES.customerSend,
      TICKET_COMMUNICATION_ACTION_CODES.vendorOpenCase,
      TICKET_COMMUNICATION_ACTION_CODES.vendorSend,
      TICKET_COMMUNICATION_ACTION_CODES.retry,
      TICKET_COMMUNICATION_ACTION_CODES.configureProfile,
    ].map((action) => this.authorization.can({ actorEmail: this.actorEmail, action, ticket })));
    const vendorProfiles = ticket.vendorId ? await this.profiles.listActiveByVendorId(ticket.vendorId) : [];
    return {
      state: "Available",
      customerThread: all.find((item) => item.audience === "Customer"),
      vendorThreads: all.filter((item) => item.audience === "Vendor"),
      vendorProfiles,
      canOpenCustomer: actions[0],
      canOpenVendor: actions[1] && vendorProfiles.length > 0,
      canSendCustomer: actions[0],
      canSendVendor: actions[2],
      canReconcileMessages: actions[3],
      canConfigureProfile: actions[4],
      ticketScope: ticket,
    };
  }

  public async loadMessages(input: { readonly ticketId: number; readonly threadId: number }) {
    await this.initialization;
    if (!this.enabled) throw new Error(this.disabledReason);
    const ticket = await this.tickets.getTicket(input.ticketId, this.actorEmail);
    const canView = ticket && await this.authorization.can({
      actorEmail: this.actorEmail,
      action: TICKET_COMMUNICATION_ACTION_CODES.view,
      ticket,
    });
    if (!ticket || !canView) throw new Error("Không có quyền xem lịch sử email.");
    const thread = await this.threads.getById(input.threadId);
    if (!thread || thread.ticketId !== input.ticketId) throw new Error("Không có quyền xem lịch sử email.");
    const items: ITicketCommunicationMessage[] = [];
    const visited = new Set<string>();
    let token: string | undefined;
    do {
      const page = await this.messages.listByThreadId({ threadId: input.threadId, pageSize: 100, continuationToken: token });
      items.push(...page.items);
      if (page.continuationToken && visited.has(page.continuationToken)) throw new Error("Continuation token lịch sử email bị lặp.");
      if (page.continuationToken) visited.add(page.continuationToken);
      token = page.continuationToken;
    } while (token);
    return Promise.all(items.map(async (message) => ({
      ...message,
      originalEmlUrl: message.originalEmlUrl
        ? await this.archive.resolveAuthorizedUrl({
            url: message.originalEmlUrl, actorEmail: this.actorEmail, ticketId: input.ticketId,
            ticketCode: ticket.ticketCode, threadKey: thread.threadKey, messageKey: message.messageKey,
          })
        : undefined,
      bodyContentUrl: message.bodyContentUrl
        ? await this.archive.resolveAuthorizedUrl({
            url: message.bodyContentUrl, actorEmail: this.actorEmail, ticketId: input.ticketId,
            ticketCode: ticket.ticketCode, threadKey: thread.threadKey, messageKey: message.messageKey,
          })
        : undefined,
      attachments: await Promise.all(message.attachments.map(async (attachment) => ({
        ...attachment,
        url: attachment.url
          ? await this.archive.resolveAuthorizedUrl({
              url: attachment.url, actorEmail: this.actorEmail, ticketId: input.ticketId,
              ticketCode: ticket.ticketCode, threadKey: thread.threadKey, messageKey: message.messageKey,
            })
          : undefined,
      }))),
    })));
  }

  private async ensureReady() {
    await this.initialization;
    if (!this.enabled) {
      throw new TicketCommunicationError("TKT_COMM_DELIVERY_FAILED", this.disabledReason);
    }
  }

  public async openCustomer(ticketId: number, operationKey: string) {
    await this.ensureReady();
    return this.threadService.openCustomer({ ticketId, actorEmail: this.actorEmail, operationKey });
  }
  public async openVendor(command: Parameters<ITicketCommunicationUiRuntime["openVendor"]>[0]) {
    await this.ensureReady();
    return this.threadService.openVendor({ ...command, actorEmail: this.actorEmail });
  }
  public async send(command: Parameters<ITicketCommunicationUiRuntime["send"]>[0]) {
    await this.ensureReady();
    return this.messageService.send({ ...command, actorEmail: this.actorEmail });
  }
  public async retry(input: Parameters<ITicketCommunicationUiRuntime["retry"]>[0]) {
    await this.ensureReady();
    return this.messageService.retry({ ...input, actorEmail: this.actorEmail, operationKey: `retry:${input.messageKey}` });
  }
  public async markRead(input: Parameters<ITicketCommunicationUiRuntime["markRead"]>[0]) {
    await this.ensureReady();
    return this.threadService.markRead({ ...input, actorEmail: this.actorEmail });
  }

  public async reconcile(input: Parameters<ITicketCommunicationUiRuntime["reconcile"]>[0]) {
    await this.ensureReady();
    return this.reconciliationService.reconcile({ ...input, actorEmail: this.actorEmail });
  }

  private empty(state: "Forbidden" | "Unavailable", reason: string): ITicketCommunicationOverview {
    return {
      state,
      vendorThreads: [],
      vendorProfiles: [],
      canOpenCustomer: false,
      canOpenVendor: false,
      canSendCustomer: false,
      canSendVendor: false,
      canReconcileMessages: false,
      canConfigureProfile: false,
      ticketScope: undefined,
      reason,
    };
  }
}

class MockCommunicationTicketPort implements ITicketCommunicationTicketPort {
  public constructor(private readonly actorEmail: string) {}
  public async getTicket(ticketId: number): Promise<ITicketCommunicationTicketSnapshot> {
    return { ticketId, ticketCode: `TSS-${ticketId}`, requesterEmail: "customer@example.com", customerDomains: ["example.com"], vendorId: 1, ownerEmail: this.actorEmail };
  }
  public async appendCommunicationActivity(): Promise<void> { return undefined; }
}

class MockCommunicationArchive implements ITicketCommunicationArchivePort {
  public async archiveOutbound(input: Parameters<ITicketCommunicationArchivePort["archiveOutbound"]>[0]) {
    const base = `/TSS_TicketCommunicationArchive/ticket/${input.ticketCode}/thread/${input.threadKey}/message/${input.messageKey}`;
    return { bodyContentUrl: `${base}/body.html`, attachments: input.attachments.map((item) => ({ attachmentKey: item.attachmentKey, fileName: item.fileName, contentType: item.contentType, size: item.size, url: `${base}/attachments/${item.fileName}`, archiveStatus: "Succeeded" as const })) };
  }
  public async resolveAuthorizedUrl(input: Parameters<ITicketCommunicationArchivePort["resolveAuthorizedUrl"]>[0]) { return input.url; }
}

class MockCommunicationNotification implements ITicketCommunicationNotificationPort {
  private sequence = 0;
  public async enqueueOutbound() { return { id: ++this.sequence, created: true }; }
}

class MockCommunicationTransport implements ITicketCommunicationCommandTransport {
  public async send(input: Parameters<ITicketCommunicationCommandTransport["send"]>[0]): Promise<ITicketCommunicationTransportResult> {
    return { contractVersion: "1.0", idempotencyKey: input.idempotencyKey, outcome: "Sent", messageKey: input.messageKey, deliveryStatus: "Sent", correlationId: input.correlationId };
  }
}

class FeatureGatedMailboxReadiness implements IVendorCommunicationMailboxReadinessPort {
  public constructor(private readonly approvedMailboxes: readonly string[]) {}
  public async listApprovedMailboxes() {
    return this.approvedMailboxes.map((address) => ({ address, label: address }));
  }
  public async getReadiness(senderMailbox: string) {
    const approved = this.approvedMailboxes.indexOf(senderMailbox.trim().toLowerCase()) >= 0;
    return { approved, listenerHealthy: approved, sendPermissionVerified: approved };
  }
}

class FeatureGatedReadApi implements ITicketCommunicationReadApi {
  public constructor(private readonly enabled: boolean, private readonly delegate: ITicketCommunicationReadApi) {}
  public getVendorThreadByRmaCaseId(input: Parameters<ITicketCommunicationReadApi["getVendorThreadByRmaCaseId"]>[0]) {
    return this.enabled ? this.delegate.getVendorThreadByRmaCaseId(input) : Promise.resolve({ state: "Unavailable" as const });
  }
  public listVendorEvidence(input: Parameters<ITicketCommunicationReadApi["listVendorEvidence"]>[0]) {
    return this.enabled ? this.delegate.listVendorEvidence(input) : Promise.resolve([]);
  }
}

const appPageUrl = (context: WebPartContext): string => {
  if (typeof window !== "undefined" && /^https?:/i.test(window.location.href)) return window.location.href.split("#")[0];
  return `${context.pageContext.web.absoluteUrl.replace(/\/$/, "")}/SitePages/TSS.aspx`;
};

export const createTicketCommunicationRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  rmaRuntime: IRmaRuntime,
  ticketUiRuntime?: ITicketUiRuntime,
): ITicketCommunicationRuntime => {
  const live = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "sharepoint";
  const actorEmail = (currentUser.email || context.pageContext.user.email || "mock.user@ctin.vn").trim().toLowerCase();
  const threads = live ? new SharePointCommunicationThreadRepository(context) : new InMemoryCommunicationThreadRepository();
  const messages = live ? new SharePointCommunicationMessageRepository(context) : new InMemoryCommunicationMessageRepository();
  const profiles = live ? new SharePointVendorCommunicationProfileRepository(context) : new InMemoryVendorCommunicationProfileRepository();
  let tickets: ITicketCommunicationTicketPort;
  let authorization: ITicketCommunicationAuthorizationPort;
  let archive: ITicketCommunicationArchivePort;
  let notifications: ITicketCommunicationNotificationPort;
  let transport: ITicketCommunicationCommandTransport;
  let mailboxReadiness: IVendorCommunicationMailboxReadinessPort;
  let initialization: Promise<void> = Promise.resolve();
  if (live) {
    if (!ticketUiRuntime) throw new Error("Ticket Communication cần Ticket runtime để kiểm tra Data Scope.");
    tickets = new TicketCommunicationTicketAdapter(
      context,
      new SharePointTicketStore(context),
      appPageUrl(context),
      ticketUiRuntime.queryService,
      ticketUiRuntime.actor,
    );
    authorization = new TicketCommunicationAuthorizationAdapter(
      new AuthorizationService(new SharePointPermissionActionRepository(context), new SharePointPermissionSetRepository(context), new SharePointPermissionAssignmentRepository(context)),
      new SupportOrganizationTeamMembershipProvider(new SharePointSupportTeamRepository(context)),
    );
    archive = new SharePointCommunicationArchiveRepository(context);
    notifications = new TicketCommunicationNotificationAdapter(context);
    transport = new PowerAutomateTicketCommunicationTransport(
      context,
      messages,
      tickets,
      archive,
      new PowerAutomateEmailService(context),
      ENV_TSS_TARGET_SITE_URL,
      ENV_TSS_TICKET_COMM_ARCHIVE_LIBRARY_TITLE,
    );
    // Mailbox/profile administration stays fail-closed until an approved
    // mailbox health catalog adapter is provisioned at the composition root.
    mailboxReadiness = new FeatureGatedMailboxReadiness([]);
  } else {
    tickets = new MockCommunicationTicketPort(actorEmail);
    authorization = { can: async () => true };
    archive = new MockCommunicationArchive();
    notifications = new MockCommunicationNotification();
    transport = new MockCommunicationTransport();
    mailboxReadiness = new FeatureGatedMailboxReadiness(["vendor.support@ctin.vn"]);
    const mockProfiles = profiles as InMemoryVendorCommunicationProfileRepository;
    initialization = mockProfiles.save({
      profileKey: "MOCK-VENDOR", profileName: "Hãng mẫu", vendorId: 1,
      to: [{ address: "vendor@example.com", source: "Profile" }], cc: [], replyTo: [],
      senderMailbox: "vendor.support@ctin.vn", scopeType: "Global", priority: 1, isActive: true,
    }).then(() => undefined);
  }
  const configStatus = live ? validateTicketCommunicationEmailConfig(ENV_POWER_AUTOMATE_FLOW_URL) : { valid: true, reason: "" };
  const enabled = configStatus.valid;
  const disabledReason = configStatus.reason || "Chức năng Email chưa được cấu hình hợp lệ.";

  const rma = new TicketCommunicationRmaAdapter(rmaRuntime);
  const threadService = new TicketCommunicationThreadService(threads, profiles, tickets, authorization, ENV_TSS_CUSTOMER_COMM_MAILBOX, rma);
  const messageService = new TicketCommunicationMessageService(threads, messages, profiles, tickets, authorization, archive, notifications, transport);
  const reconciliationService = new TicketCommunicationReconciliationService(threads, messages, tickets, authorization, transport);
  const profileService = new VendorCommunicationProfileService(profiles, authorization, mailboxReadiness);
  const readDelegate = new TicketCommunicationReadApiService(threads, messages, tickets, authorization, archive, (ticketId, threadKey) => `${appPageUrl(context)}#/tickets/${ticketId}?communicationThread=${encodeURIComponent(threadKey)}`);
  const readApi = new FeatureGatedReadApi(enabled, readDelegate);
  const ui = new TicketCommunicationUiFacade(actorEmail, enabled, disabledReason, threads, messages, profiles, tickets, authorization, archive, threadService, messageService, reconciliationService, initialization, profileService);
  return { ui, readApi, threadService, messageService, profileService };
};
