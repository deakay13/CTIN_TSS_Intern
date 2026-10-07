import { isExpectedTicketVersion, nextTicketVersion } from "@features/tickets/services/policies/TicketVersionPolicy";
import { getTicketCreateRequester, validateTicketCreateInput } from "@features/tickets/services/policies/TicketCreateInputPolicy";
import { hasFinalResolution, mergeResolutionContent, toPersistedResolutionChanges } from "@features/tickets/services/policies/TicketResolutionContentPolicy";
import { normalizeWorklogLinks, validWorklogAttachments } from "@features/tickets/services/policies/TicketWorklogInputPolicy";
import { TICKET_ATTACHMENT_MAX_BYTES, validateTicketAttachment } from "@features/tickets/services/policies/TicketAttachmentPolicy";
import { classifyTicketMasterDataError } from "@features/tickets/services/policies/TicketMasterDataErrorPolicy";
import { getTicketProjectServiceWindowState, isTicketProjectServiceActive } from "@features/tickets/services/policies/TicketProjectServiceWindowPolicy";
import { buildTicketRoutingContext, resolveTicketRoutingDomainKey, resolveTicketRoutingRegion } from "@features/tickets/services/policies/TicketRoutingContextPolicy";
import {
  getTicketEmailTemplateType,
  type TicketNotificationEventType,
  canTransitionTktStatus,
  evaluateTktTransition,
} from "@features/tickets";
import { createTicketDiagnostics } from "@features/tickets/services/ticketDiagnostics";
import {
  formatSlaConfigurationIssue,
  getTicketActionAvailability,
  getTicketActionCatalogMode,
  hasTicketActionCapability,
} from "@features/tickets/components/TicketActionPanel/ticketActionPanelPolicy";
import type { ITicketReadModel } from "@features/tickets/contracts/ITicketContracts";
import { createTicketQueryFallbackPage } from "@features/tickets/services/policies/TicketQueryFallbackPolicy";
import {
  initializeTicketDynamicFormAnswers,
  supplementalFormFields,
  syncTicketResolutionAnswers,
  validateTicketResolutionFields,
} from "@features/tickets/components/TicketActionPanel/ticketResolutionFormSync";
import type { ITicketDynamicFormField } from "@features/tickets/contracts/ITicketDependencyGateways";

describe("Tickets - Policies Suite", () => {
  describe("TicketVersionPolicy", () => {
    it("requires an exact expected version and increments the command projection", () => {
      expect(isExpectedTicketVersion({ version: "4" } as any, "4")).toBe(true);
      expect(isExpectedTicketVersion({ version: "4" } as any, undefined)).toBe(false);
      expect(nextTicketVersion({ version: "4" } as any)).toBe("5");
    });

    it("preserves opaque SharePoint ETags in the command projection", () => {
      expect(nextTicketVersion({ version: '"4"' } as any)).toBe('"4"');
      expect(nextTicketVersion({ version: 'W/"4"' } as any)).toBe('W/"4"');
    });
  });

  describe("TicketCreateInputPolicy", () => {
    const makeCommand = (overrides: any = {}) => ({
      subject: "Issue",
      description: "Detail",
      ticketType: "Incident",
      priority: "Normal",
      source: "Portal",
      requesterEmail: "User@ctin.vn",
      ...overrides,
    });

    it("normalizes requester identity after accepting a valid command", () => {
      expect(validateTicketCreateInput(makeCommand())).toBeUndefined();
      expect(getTicketCreateRequester(makeCommand())).toEqual({ email: "user@ctin.vn", name: "" });
    });

    it("keeps the Email-channel requester constraint", () => {
      expect(validateTicketCreateInput(makeCommand({ source: "Email", requesterEmail: "" }))).toBe("Requester email or requester name is required.");
    });

    it("does not require classification data when creating a Ticket", () => {
      const command = makeCommand({ ticketType: undefined, priority: undefined, severityId: undefined });
      expect(validateTicketCreateInput(command)).toBeUndefined();
    });
  });

  describe("TicketResolutionContentPolicy", () => {
    it("merges omitted command fields from the stored Ticket and trims values", () => {
      const ticket = { rootCause: " cause ", workaround: " work ", resolution: " resolve " } as any;
      expect(mergeResolutionContent(ticket, { resolution: " new resolution " })).toEqual({
        rootCause: "cause",
        workaround: "work",
        resolution: "new resolution",
      });
    });

    it("requires only the final resolution and persists explicit empty values", () => {
      expect(hasFinalResolution({ resolution: "c" })).toBe(true);
      expect(hasFinalResolution({ rootCause: "a", workaround: "b", resolution: " " })).toBe(false);
      expect(toPersistedResolutionChanges({ rootCause: undefined, workaround: "b", resolution: "c" })).toEqual({
        rootCause: "",
        workaround: "b",
        resolution: "c",
      });
    });
  });

  describe("TicketWorklogInputPolicy", () => {
    it("retains only absolute HTTP(S) links and normalizes labels", () => {
      expect(normalizeWorklogLinks([
        { url: " https://ctin.vn/runbook ", label: " Runbook " },
        { url: "javascript:alert(1)" },
        { url: "relative/path" },
      ])).toEqual([{ url: "https://ctin.vn/runbook", label: "Runbook" }]);
    });

    it("accepts only supported attachment names, types, and sizes", () => {
      const file = new ArrayBuffer(4);
      expect(validWorklogAttachments([
        { name: "evidence.pdf", file, size: 4, contentType: "application/pdf" },
        { name: "bad.exe", file, size: 4 },
        { name: "too-large.pdf", file, size: 10 * 1024 * 1024 + 1 },
        { name: "folder/file.pdf", file, size: 4 },
      ])).toEqual([{ name: "evidence.pdf", file, size: 4, contentType: "application/pdf" }]);
    });
  });

  describe("TicketEmailTemplatePolicy", () => {
    it.each<readonly [TicketNotificationEventType, string]>([
      ["Created", "Acknowledgement"],
      ["Triaged", "Progress"],
      ["StatusChanged", "Progress"],
      ["Assigned", "Progress"],
      ["Worklog", "Progress"],
      ["Reopened", "Progress"],
      ["Cancelled", "Progress"],
      ["Rejected", "Progress"],
      ["Resolved", "Resolution"],
      ["Closed", "Closure"],
      ["Approved", "Closure"],
      ["Escalated", "Escalation"],
    ])("maps %s to %s", (eventType, templateType) => {
      expect(getTicketEmailTemplateType(eventType)).toBe(templateType);
    });
  });

  describe("TicketTransitionPolicy", () => {
    it("requires a waiting reason", () => {
      expect(evaluateTktTransition({ current: "InProgress", target: "Waiting" }).allowed).toBe(false);
      expect(evaluateTktTransition({ current: "InProgress", target: "Waiting", waitingReason: "InternalBlocker" }).allowed).toBe(true);
    });

    it("requires assignment before work", () => {
      expect(evaluateTktTransition({ current: "Assigned", target: "InProgress" }).allowed).toBe(false);
      expect(evaluateTktTransition({ current: "Assigned", target: "InProgress", hasAssignedTeam: true, hasPrimaryAssignee: true }).allowed).toBe(true);
    });

    it("supports approval and reopen paths", () => {
      expect(canTransitionTktStatus("InProgress", "Closed")).toBe(true);
      expect(canTransitionTktStatus("Resolved", "PendingApproval")).toBe(true);
      expect(canTransitionTktStatus("PendingApproval", "Closed")).toBe(true);
      expect(canTransitionTktStatus("Closed", "InProgress")).toBe(true);
      expect(canTransitionTktStatus("Cancelled", "InProgress")).toBe(true);
      expect(canTransitionTktStatus("Cancelled", "New")).toBe(true);
    });

    it("requires only the final resolution before closing", () => {
      expect(evaluateTktTransition({ current: "InProgress", target: "Closed", hasResolution: false }).allowed).toBe(false);
      expect(evaluateTktTransition({ current: "InProgress", target: "Closed", hasResolution: true }).allowed).toBe(true);
    });
  });

  describe("ticketDiagnostics", () => {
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

  describe("ticketActionPanelPolicy", () => {
    it("keeps status action restricted to InProgress and canWait", () => {
      expect(hasTicketActionCapability("status", { status: "InProgress" } as any, { canWait: true })).toBe(true);
      expect(hasTicketActionCapability("status", { status: "Waiting" } as any, { canWait: true })).toBe(false);
    });

    it.each(["Closed", "Cancelled"])("blocks scope correction on %s Tickets", (status) => {
      expect(hasTicketActionCapability("correctScope", { status } as any, { canCorrectScope: true })).toBe(false);
    });

    it("allows editMetadata for New, Triage, Triaged, and Assigned statuses while rejecting others", () => {
      expect(hasTicketActionCapability("editMetadata", { status: "New" } as any, undefined)).toBe(true);
      expect(hasTicketActionCapability("editMetadata", { status: "Triage" } as any, undefined)).toBe(true);
      expect(hasTicketActionCapability("editMetadata", { status: "Triaged" } as any, undefined)).toBe(true);
      expect(hasTicketActionCapability("editMetadata", { status: "Assigned" } as any, undefined)).toBe(true);
      expect(hasTicketActionCapability("editMetadata", { status: "InProgress" } as any, undefined)).toBe(false);
      expect(hasTicketActionCapability("editMetadata", { status: "Waiting" } as any, undefined)).toBe(false);
      expect(hasTicketActionCapability("editMetadata", { status: "PendingCustomer" } as any, undefined)).toBe(false);
      expect(hasTicketActionCapability("editMetadata", { status: "PendingVendor" } as any, undefined)).toBe(false);
      expect(hasTicketActionCapability("editMetadata", { status: "PendingChange" } as any, undefined)).toBe(false);
      expect(hasTicketActionCapability("editMetadata", { status: "PendingApproval" } as any, undefined)).toBe(false);
      expect(hasTicketActionCapability("editMetadata", { status: "Resolved" } as any, undefined)).toBe(false);
      expect(hasTicketActionCapability("editMetadata", { status: "Closed" } as any, undefined)).toBe(false);
      expect(hasTicketActionCapability("editMetadata", { status: "Cancelled" } as any, undefined)).toBe(false);
    });

    it("maps only triage and assignment to catalog modes", () => {
      expect(getTicketActionCatalogMode("triage")).toBe("triage");
      expect(getTicketActionCatalogMode("assign")).toBe("assignment");
      expect(getTicketActionCatalogMode("worklog")).toBe("idle");
    });

    it("uses the safe SLA configuration fallback message", () => {
      expect(formatSlaConfigurationIssue("MissingCalendar")).toContain("lịch làm việc");
      expect(formatSlaConfigurationIssue("unknown")).toContain("chưa có cấu hình SLA");
    });

    it("derives action availability without workflow side effects", () => {
      const availability = getTicketActionAvailability({
        ticket: { status: "InProgress", assigneeEmail: "engineer@ctin.vn" } as any,
        capabilities: { canResolve: true, canWorklog: true, canMilestone: true },
        hasTriageHandler: false,
        hasAssignmentHandler: false,
        hasResolveHandler: true,
        hasCloseHandler: false,
        hasWorklogHandler: true,
        hasResolutionContentHandler: false,
        hasMilestoneHandler: true,
      });
      expect(availability).toMatchObject({ isAssigned: true, canResolve: true, canWorklog: true, canMilestone: true, canClose: false });
    });

    it("offers direct closure while a Ticket is in progress when the handler and capability are available", () => {
      const availability = getTicketActionAvailability({
        ticket: { status: "InProgress", assigneeEmail: "engineer@ctin.vn" } as any,
        capabilities: { canClose: true },
        hasTriageHandler: false,
        hasAssignmentHandler: false,
        hasResolveHandler: false,
        hasCloseHandler: true,
        hasWorklogHandler: false,
        hasResolutionContentHandler: false,
        hasMilestoneHandler: false,
      });
      expect(availability.canClose).toBe(true);
    });
  });

  describe("createTicketQueryFallbackPage", () => {
    const makeTicket = (id: number, overrides: Partial<ITicketReadModel> = {}): ITicketReadModel => ({
      id,
      ticketCode: `TSS-${id}`,
      subject: `Subject ${id}`,
      source: "Portal",
      status: "New",
      approvalStatus: "NotRequired",
      customerId: 0,
      projectId: 0,
      priority: "Normal",
      ticketType: "Incident",
      createdAt: new Date(`2026-01-0${id}T00:00:00.000Z`),
      version: "1",
      ...overrides,
    } as ITicketReadModel);

    it("applies compatibility filters before bounded paging", () => {
      const page = createTicketQueryFallbackPage([
        makeTicket(1, { customerId: 1, requesterEmail: "engineer@ctin.vn" }),
        makeTicket(2, { customerId: 1, requesterEmail: "other@ctin.vn" }),
        makeTicket(3, { customerId: 2, requesterEmail: "engineer@ctin.vn" }),
      ], { customerId: 1, participantEmail: "engineer@ctin.vn", pageSize: 1 });

      expect(page.items.map((item) => item.id)).toEqual([1]);
      expect(page.hasNextPage).toBe(false);
    });
  });

  describe("ticketResolutionFormSync", () => {
    it("keeps existing answers, applies defaults, and omits fields without values", () => {
      const fields: ITicketDynamicFormField[] = [
        { fieldCode: "Existing", label: "Existing", type: "SingleLine", required: false, defaultValue: "default" },
        { fieldCode: "Defaulted", label: "Defaulted", type: "YesNo", required: false, defaultValue: false },
        { fieldCode: "Unanswered", label: "Unanswered", type: "MultipleLines", required: false },
      ];

      expect(initializeTicketDynamicFormAnswers(fields, { Existing: "current" })).toEqual({
        Existing: "current",
        Defaulted: false,
      });
    });

    const fields: readonly ITicketDynamicFormField[] = [
      { fieldCode: "RootCause", label: "Nguyên nhân", type: "MultipleLines", required: true },
      { fieldCode: "Workaround", label: "Tạm thời", type: "MultipleLines", required: true },
      { fieldCode: "Resolution", label: "Cuối cùng", type: "MultipleLines", required: true },
      { fieldCode: "CustomerConfirmed", label: "Xác nhận", type: "YesNo", required: false },
    ];

    it("hides reserved fields from the dynamic area and stores them in the pinned response", () => {
      expect(supplementalFormFields(fields).map((field) => field.fieldCode)).toEqual(["CustomerConfirmed"]);
      expect(syncTicketResolutionAnswers(fields, { CustomerConfirmed: true }, {
        rootCause: "Cause",
        workaround: "Temporary",
        resolution: "Permanent",
      })).toEqual({
        CustomerConfirmed: true,
        RootCause: "Cause",
        Workaround: "Temporary",
        Resolution: "Permanent",
      });
    });

    it("allows templates without reserved fields", () => {
      const supplemental = fields.slice(3);
      expect(validateTicketResolutionFields(supplemental)).toBeUndefined();
      expect(syncTicketResolutionAnswers(supplemental, { CustomerConfirmed: false }, { resolution: "Fixed" }))
        .toEqual({ CustomerConfirmed: false });
    });

    it("rejects a reserved field configured with a non-MultipleLines type", () => {
      expect(validateTicketResolutionFields([
        { fieldCode: "Resolution", label: "Cuối cùng", type: "SingleLine", required: true },
      ])).toContain("MultipleLines");
    });
  });

  describe("TicketAttachmentPolicy", () => {
    it("accepts the same valid file contract used by Worklog", () => {
      expect(validateTicketAttachment({
        name: "evidence.pdf",
        file: new ArrayBuffer(1024),
        size: 1024,
        contentType: "application/pdf",
      })).toBeUndefined();
    });

    it("rejects files larger than 10 MB", () => {
      expect(validateTicketAttachment({
        name: "evidence.pdf",
        file: new ArrayBuffer(1),
        size: TICKET_ATTACHMENT_MAX_BYTES + 1,
        contentType: "application/pdf",
      })).toBe("TooLarge");
    });

    it("rejects unsupported extension and MIME type", () => {
      expect(validateTicketAttachment({
        name: "malware.exe",
        file: new ArrayBuffer(1),
        size: 1,
        contentType: "application/octet-stream",
      })).toBe("InvalidExtension");
    });

    it("rejects a valid extension with an unsupported declared MIME type", () => {
      expect(validateTicketAttachment({
        name: "evidence.pdf",
        file: new ArrayBuffer(1),
        size: 1,
        contentType: "application/octet-stream",
      })).toBe("InvalidMimeType");
    });
  });

  describe("TicketMasterDataErrorPolicy", () => {
    const contextualError = (message: string, ticketContext?: Record<string, unknown>): Error =>
      Object.assign(new Error(message), { ticketContext });

    it("classifies a Project-Customer mismatch without confusing it with device scope", () => {
      const result = classifyTicketMasterDataError(contextualError(
        "Project #61 does not belong to Customer #66.",
        { scope: "Project", customerId: 66, customerName: "VNPT", projectId: 61, projectCode: "PRJ-61" },
      ));

      expect(result).toEqual({
        code: "CustomerProjectMismatch",
        context: expect.objectContaining({
          scope: "Project",
          customerName: "VNPT",
          projectCode: "PRJ-61",
        }),
      });
    });

    it("classifies an expired Project and preserves service dates", () => {
      const result = classifyTicketMasterDataError(contextualError(
        "Project #61 is outside its service period.",
        { scope: "Project", projectId: 61, projectCode: "PRJ-61", serviceEndDate: "2026-08-20T23:59:59.000Z" },
      ));

      expect(result).toEqual(expect.objectContaining({
        code: "ProjectServiceExpired",
        context: expect.objectContaining({ projectCode: "PRJ-61", serviceEndDate: "2026-08-20T23:59:59.000Z" }),
      }));
    });

    it("classifies a Project whose service has not started and preserves the start date", () => {
      const result = classifyTicketMasterDataError(contextualError(
        "Project #61 has not started its service period.",
        { scope: "Project", projectId: 61, projectCode: "PRJ-61", serviceStartDate: "2099-01-01T00:00:00.000Z" },
      ));

      expect(result).toEqual(expect.objectContaining({
        code: "ProjectServiceNotStarted",
        context: expect.objectContaining({ projectCode: "PRJ-61", serviceStartDate: "2099-01-01T00:00:00.000Z" }),
      }));
    });

    it("distinguishes Project not found from inactive Project", () => {
      expect(classifyTicketMasterDataError(new Error("Project #61 was not found."))).toEqual({
        code: "ProjectNotFound",
        context: { scope: "Project" },
      });
    });

    it("classifies an inactive Customer", () => {
      expect(classifyTicketMasterDataError(new Error("Customer #66 is not active."))).toEqual({
        code: "CustomerInactive",
        context: { scope: "Customer" },
      });
    });
  });

  describe("TicketProjectServiceWindowPolicy", () => {
    it("treats both service boundary dates as inclusive", () => {
      expect(getTicketProjectServiceWindowState("2026-08-30", "2026-08-30", new Date("2026-08-30T23:59:59.000Z")))
        .toBe("Active");
      expect(isTicketProjectServiceActive("2026-08-01", "2026-08-30", Date.parse("2026-08-30T12:00:00.000Z")))
        .toBe(true);
    });

    it("distinguishes projects that have not started from expired projects", () => {
      expect(getTicketProjectServiceWindowState("2026-09-01", "2026-09-30", new Date("2026-08-30T00:00:00.000Z")))
        .toBe("NotStarted");
      expect(getTicketProjectServiceWindowState("2026-07-01", "2026-08-29", new Date("2026-08-30T00:00:00.000Z")))
        .toBe("Expired");
    });

    it("rejects missing, malformed, or reversed service windows", () => {
      expect(getTicketProjectServiceWindowState(undefined, "2026-08-30", new Date("2026-08-30T00:00:00.000Z")))
        .toBe("Invalid");
      expect(getTicketProjectServiceWindowState("2026-02-30", "2026-08-30", new Date("2026-08-30T00:00:00.000Z")))
        .toBe("Invalid");
      expect(getTicketProjectServiceWindowState("2026-09-01", "2026-08-30", new Date("2026-08-30T00:00:00.000Z")))
        .toBe("Invalid");
    });
  });

  describe("TicketRoutingContextPolicy", () => {
    it("keeps the canonical routing inputs including Domain and Specialization", () => {
      expect(buildTicketRoutingContext({
        customerKey: " MBF ",
        projectKey: " PRJ-001 ",
        region: " Bắc ",
        slaKey: " SLA-GOLD ",
        severity: " S2 ",
        domainKey: " INFRA ",
        specializationKey: " SYS-SRV-OS ",
      })).toEqual({
        customerKey: "MBF",
        projectKey: "PRJ-001",
        region: "Bắc",
        slaKey: "SLA-GOLD",
        severity: "S2",
        domainKey: "INFRA",
        specializationKey: "SYS-SRV-OS",
      });
    });

    it("does not send empty routing criteria to ADM", () => {
      expect(buildTicketRoutingContext({ customerKey: " ", region: "" })).toEqual({
        customerKey: undefined,
        projectKey: undefined,
        region: undefined,
        slaKey: undefined,
        severity: undefined,
        domainKey: undefined,
        specializationKey: undefined,
      });
    });

    it("uses the Project Region before Customer Region, with Customer as fallback", () => {
      expect(resolveTicketRoutingRegion(" Miền Bắc ", "Miền Nam")).toBe("Miền Bắc");
      expect(resolveTicketRoutingRegion(" ", " Miền Nam ")).toBe("Miền Nam");
      expect(resolveTicketRoutingRegion(undefined, undefined)).toBeUndefined();
    });

    it("resolves the hidden Domain from the selected Specialization", () => {
      expect(resolveTicketRoutingDomainKey(" sys-srv-os ", {
        specializations: [{
          id: 11,
          value: "SYS-SRV-OS",
          label: "Hệ điều hành máy chủ",
          domainValue: "INFRA",
          domainLabel: "Hạ tầng",
        }],
      })).toBe("INFRA");
      expect(resolveTicketRoutingDomainKey("UNKNOWN", { specializations: [] })).toBeUndefined();
    });
  });
});
