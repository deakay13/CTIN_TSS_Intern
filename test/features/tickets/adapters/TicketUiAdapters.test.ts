import {
  TicketCreateAdapter,
  TicketQueueAdapter,
  TicketDetailAdapter,
  TicketCatalogAdapter,
  mapReadModelToTicket,
  mapReadModelToQueueItem,
  mapCanonicalStatusToUiStatus,
  mapCatalogSeverities,
  mapCatalogPriorities,
  mapCatalogTicketTypes,
  getWorkflowCapabilities,
  dedupeTicketActivityRecords,
  type ITicketUiRuntime,
} from "@features/tickets/adapters/TicketUiAdapters";
import type { ITicketReadModel, ICreateTicketCommand, ITicketCommandResult, ITicketQueryInput } from "@features/tickets/contracts/ITicketContracts";
import type { ITicketSeverityOption, ITicketPriorityOption, ITicketTypeOption } from "@features/tickets/contracts/ITicketDependencyGateways";

const mockActor = {
  userId: "user-101",
  email: "agent@ctin.vn",
  roles: ["Agent"],
};

const sampleReadModel: ITicketReadModel = {
  id: 100,
  ticketCode: "TKT-2026-00100",
  subject: "Router connectivity issue",
  description: "Unable to connect to gateway",
  source: "Portal",
  status: "New",
  requesterEmail: "user@customer.vn",
  requesterName: "Customer User",
  customerId: 10,
  projectId: 20,
  deviceId: 30,
  severityId: 2,
  priority: "P2",
  ticketType: "Incident",
  createdAt: new Date("2026-08-04T10:00:00Z"),
};

describe("TicketUiAdapters", () => {
  describe("mapCanonicalStatusToUiStatus", () => {
    it("maps canonical statuses to legacy UI TicketStatus tokens accurately", () => {
      expect(mapCanonicalStatusToUiStatus("New")).toBe("New");
      expect(mapCanonicalStatusToUiStatus("Triage")).toBe("Triage");
      expect(mapCanonicalStatusToUiStatus("Assigned")).toBe("Assigned");
      expect(mapCanonicalStatusToUiStatus("InProgress")).toBe("InProgress");
      expect(mapCanonicalStatusToUiStatus("Waiting")).toBe("Waiting");
      expect(mapCanonicalStatusToUiStatus("Resolved")).toBe("Resolved");
      expect(mapCanonicalStatusToUiStatus("PendingApproval")).toBe("PendingApproval");
      expect(mapCanonicalStatusToUiStatus("Closed")).toBe("Closed");
      expect(mapCanonicalStatusToUiStatus("Cancelled")).toBe("Cancelled");
    });
  });

  describe("mapReadModelToTicket & mapReadModelToQueueItem", () => {
    it("maps ITicketReadModel without inserting fake default region or SLA", () => {
      const ticket = mapReadModelToTicket({
        ...sampleReadModel,
        participants: [
          { id: 1, email: "agent@ctin.vn", role: "Assignee", isActive: true },
          { id: 2, email: "support@ctin.vn", role: "Collaborator", isActive: true },
        ],
      });
      expect(ticket.id).toBe(100);
      expect(ticket.ticketNumber).toBe("TKT-2026-00100");
      expect(ticket.summary).toBe("Router connectivity issue");
      expect(ticket.region).toBeUndefined();
      expect(ticket.requesterEmail).toBe("user@customer.vn");
      expect(ticket.severityId).toBe(2);
      expect(ticket.supportProjectId).toBe(20);
      expect(ticket.assetId).toBe(30);
      expect(ticket.participants).toEqual([
        { id: 1, email: "agent@ctin.vn", role: "Assignee", isActive: true },
        { id: 2, email: "support@ctin.vn", role: "Collaborator", isActive: true },
      ]);
    });

    it("maps ITicketReadModel to ITicketQueueItem leaving missing SLA fields undefined", () => {
      const queueItem = mapReadModelToQueueItem(sampleReadModel);
      expect(queueItem.id).toBe(100);
      expect(queueItem.slaState).toBeUndefined();
      expect(queueItem.slaElapsedPercent).toBeUndefined();
    });

    it("preserves slaSnapshot state when available", () => {
      const readModelWithSla: ITicketReadModel = {
        ...sampleReadModel,
        slaSnapshot: {
          state: "AtRisk",
          policyCode: "POL-01",
        },
      };
      const queueItem = mapReadModelToQueueItem(readModelWithSla);
      expect(queueItem.slaState).toBe("AtRisk");
    });
  });

  describe("TicketCreateAdapter", () => {
    it("rejects scope override input while no authorized persistence contract is configured", async () => {
      const create = jest.fn();
      const adapter = new TicketCreateAdapter({
        commandService: { create } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      await expect(adapter.createTicket({
        summary: "Router issue",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial: "",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
        isOverride: true,
        overrideReason: "Approved exception",
      })).rejects.toThrow("TKT_SCOPE_OVERRIDE_NOT_CONFIGURED");
      expect(create).not.toHaveBeenCalled();
    });

    it("uses the Tiêu đề wording when Subject is empty", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const adapter = new TicketCreateAdapter(runtime);
      await expect(adapter.createTicket({
        summary: "",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial: "SN-SUBJECT",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
      })).rejects.toThrow("Vui lòng nhập tiêu đề yêu cầu.");
    });

    it("validates required inputs before attempting creation", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      };
      const adapter = new TicketCreateAdapter(runtime);

      await expect(
        adapter.createTicket({
          summary: "Router issue",
          description: "Details",
          source: "Portal",
          requesterEmail: "test@test.vn",
          customerId: undefined,
          supportProjectId: 20,
          serial: "SN-CUSTOMER",
          severityId: 2,
          priority: "P2",
          ticketType: "Incident",
        }),
      ).rejects.toThrow("Vui lòng chọn Customer hoặc hoàn tất tra cứu số sê-ri.");
    });

    it("rejects an Incident without a serial even when scope fields are omitted", async () => {
      const create = jest.fn();
      const adapter = new TicketCreateAdapter({
        commandService: { create } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      await expect(adapter.createTicket({
        summary: "Router issue",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial: "",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
      })).rejects.toThrow("Vui lòng nhập và kiểm tra số sê-ri thiết bị.");
      expect(create).not.toHaveBeenCalled();
    });

    it.each(["Software", "Service Request"])('allows %s without scope metadata when Customer and Project are selected', async (ticketType) => {
      const create = jest.fn().mockResolvedValue({ ok: true, value: { ...sampleReadModel, deviceId: undefined, serialNumber: undefined } });
      const triage = jest.fn().mockResolvedValue({ ok: true, value: { ...sampleReadModel, ticketType } });
      const adapter = new TicketCreateAdapter({
        commandService: { create, triage } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      await adapter.createTicket({
        summary: "Application request",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        deviceId: undefined,
        serial: "",
        severityId: 2,
        priority: "P2",
        ticketType,
      });

      expect(create).toHaveBeenCalledWith(expect.objectContaining({
        customerId: 10,
        projectId: 20,
        deviceId: undefined,
        serialNumber: "",
        creationContext: "Manual",
      }));
      expect(triage).toHaveBeenCalledWith(expect.objectContaining({ ticketType }));
    });

    it.each(["N/A", "NA", "UNKNOWN", "TEST"])('rejects serial placeholder %s before create', async (serial) => {
      const create = jest.fn();
      const adapter = new TicketCreateAdapter({
        commandService: { create } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      await expect(adapter.createTicket({
        summary: "Application request",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial,
        severityId: 2,
        priority: "P2",
        ticketType: "Software",
      })).rejects.toThrow("Số sê-ri không hợp lệ hoặc chưa được kiểm tra.");
      expect(create).not.toHaveBeenCalled();
    });

    it.each(["N/A", "NA", "UNKNOWN", "TEST"])('rejects serial placeholder %s even when scope metadata is present', async (serial) => {
      const create = jest.fn();
      const adapter = new TicketCreateAdapter({
        commandService: { create } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      await expect(adapter.createTicket({
        summary: "Application request",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial,
        severityId: 2,
        priority: "P2",
        ticketType: "Service Request",
        scopeStatus: "InScope",
        scopeResolutionState: "Matched",
      })).rejects.toThrow("Số sê-ri không hợp lệ hoặc chưa được kiểm tra.");
      expect(create).not.toHaveBeenCalled();
    });

    it("rejects an invalid attachment before persistence", async () => {
      const create = jest.fn();
      const adapter = new TicketCreateAdapter({
        commandService: { create } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });
      const largeFile = {
        name: "large.pdf",
        size: 10 * 1024 * 1024 + 1,
        type: "application/pdf",
      } as File;

      await expect(adapter.createTicket({
        summary: "Router issue",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial: "SN-ATTACHMENT",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
        attachments: [{
          id: "large-file",
          name: largeFile.name,
          size: largeFile.size,
          file: largeFile,
          status: "ready",
        }],
      })).rejects.toThrow("vượt quá giới hạn 10 MB");
      expect(create).not.toHaveBeenCalled();
    });

    it("uses injected idGenerator for deterministic correlationId and idempotencyKey", async () => {
      let passedCommand: ICreateTicketCommand | undefined;
      const mockCommandService = {
        create: jest.fn().mockImplementation((cmd: ICreateTicketCommand) => {
          passedCommand = cmd;
          return Promise.resolve<ITicketCommandResult<ITicketReadModel>>({
            ok: true,
            value: sampleReadModel,
          });
        }),
      } as any;

      const runtime: ITicketUiRuntime = {
        commandService: mockCommandService,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        idGenerator: () => ({
          correlationId: "fixed-corr-123",
          idempotencyKey: "fixed-idemp-456",
        }),
      };

      const adapter = new TicketCreateAdapter(runtime);
      await adapter.createTicket({
        summary: "Router issue",
        description: "Details here",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        requesterName: "Customer User",
        customerId: 10,
        supportProjectId: 20,
        deviceId: 30,
        serial: "SN-9999",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
      });

      expect(passedCommand?.correlationId).toBe("fixed-corr-123");
      expect(passedCommand?.idempotencyKey).toBe("fixed-idemp-456");
    });

    it("creates New first and then reuses the existing triage command", async () => {
      const created: ITicketReadModel = { ...sampleReadModel, status: "New", version: "1", severityId: undefined, priority: undefined, ticketType: undefined };
      const triaged = {
        ...created,
        status: "Triage" as const,
        version: "2",
        severityId: 2,
        priority: "P2" as const,
        ticketType: "Incident",
        slaSnapshot: { state: "OnTrack" as const, policyCode: "SLA-01" },
      };
      const create = jest.fn().mockResolvedValue({ ok: true, value: created });
      const triage = jest.fn().mockResolvedValue({ ok: true, value: triaged });
      const adapter = new TicketCreateAdapter({
        commandService: { create, triage } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        idGenerator: () => ({ correlationId: "create-corr", idempotencyKey: "create-idemp" }),
      });

      const result = await adapter.createTicket({
        summary: "Router issue",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial: "SN-TRIAGE",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
      });

      expect(create).toHaveBeenCalledTimes(1);
      expect(triage).toHaveBeenCalledWith(expect.objectContaining({
        ticketId: 100,
        expectedVersion: "1",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
      }));
      expect(result.status).toBe("Triage");
      expect(result.slaSnapshot?.policyCode).toBe("SLA-01");
    });

    it("assigns the selected staff after triage and returns the ticket InProgress", async () => {
      const created: ITicketReadModel = { ...sampleReadModel, status: "New", version: "1" };
      const triaged: ITicketReadModel = { ...created, status: "Triage", version: "2", severityId: 2, priority: "P2", ticketType: "Incident" };
      const inProgress: ITicketReadModel = {
        ...triaged,
        status: "InProgress",
        version: "3",
        assignedTeamId: 7,
        primaryAssigneeId: "agent@ctin.vn",
      };
      const create = jest.fn().mockResolvedValue({ ok: true, value: created });
      const triage = jest.fn().mockResolvedValue({ ok: true, value: triaged });
      const assign = jest.fn().mockResolvedValue({ ok: true, value: inProgress });
      const adapter = new TicketCreateAdapter({
        commandService: { create, triage, assign } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        idGenerator: () => ({ correlationId: "create-assign-corr", idempotencyKey: "create-assign-idemp" }),
      });

      const result = await adapter.createTicket({
        summary: "Router issue",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial: "SN-ASSIGN",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
        assignedTeamId: 7,
        primaryAssigneeId: "agent@ctin.vn",
        collaboratorIds: ["helper@ctin.vn"],
        routingRegion: "North",
        routingProjectKey: "PRJ-20",
        routingDomainKey: "Network",
        routingSpecializationKey: "Routing",
        routingTechnologyKey: "Cisco",
      });

      expect(assign).toHaveBeenCalledWith(expect.objectContaining({
        ticketId: 100,
        expectedVersion: "2",
        teamId: 7,
        assigneeId: "agent@ctin.vn",
        collaboratorIds: ["helper@ctin.vn"],
        routingRegion: "North",
        routingProjectKey: "PRJ-20",
        routingDomainKey: "Network",
        routingSpecializationKey: "Routing",
        routingTechnologyKey: "Cisco",
      }));
      expect(result.status).toBe("InProgress");
    });

    it("allows a matched Software ticket without a serial while preserving Customer and Project", async () => {
      const created: ITicketReadModel = {
        ...sampleReadModel,
        status: "New",
        version: "1",
        deviceId: undefined,
        serialNumber: undefined,
        ticketType: undefined,
      };
      const triaged: ITicketReadModel = {
        ...created,
        status: "Triage",
        version: "2",
        severityId: 2,
        priority: "P2",
        ticketType: "Software",
      };
      const create = jest.fn().mockResolvedValue({ ok: true, value: created });
      const triage = jest.fn().mockResolvedValue({ ok: true, value: triaged });
      const adapter = new TicketCreateAdapter({
        commandService: { create, triage } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      await expect(adapter.createTicket({
        summary: "Không đăng nhập được ứng dụng",
        description: "Người dùng không thể đăng nhập.",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        deviceId: undefined,
        serial: "",
        scopeResolutionState: "Matched",
        severityId: 2,
        priority: "P2",
        ticketType: "Software",
      })).resolves.toEqual(expect.objectContaining({ ticketType: "Software" }));

      expect(create).toHaveBeenCalledWith(expect.objectContaining({
        customerId: 10,
        projectId: 20,
        deviceId: undefined,
        serialNumber: "",
        scopeResolutionState: "Matched",
      }));
    });

    it("creates an OutOfScope Software ticket without serial, Customer, or Project", async () => {
      const created: ITicketReadModel = {
        ...sampleReadModel,
        status: "New",
        version: "1",
        customerId: undefined,
        projectId: undefined,
        deviceId: undefined,
        serialNumber: undefined,
        customerSnapshot: undefined,
        projectSnapshot: undefined,
        deviceSnapshot: undefined,
        severityId: 15,
        priority: "P2",
        ticketType: "Software",
        scopeStatus: "OutOfScope",
        scopeResolutionState: "OutOfScope",
      };
      const create = jest.fn().mockResolvedValue({ ok: true, value: created });
      const triage = jest.fn();
      const adapter = new TicketCreateAdapter({
        commandService: { create, triage } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      await expect(adapter.createTicket({
        summary: "Unsupported software",
        description: "The request is outside the supported scope.",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        serial: "",
        scopeResolutionState: "OutOfScope",
        priority: "P2",
        ticketType: "Software",
      })).resolves.toEqual(expect.objectContaining({ scopeResolutionState: "OutOfScope" }));

      expect(create).toHaveBeenCalledWith(expect.objectContaining({
        customerId: undefined,
        projectId: undefined,
        deviceId: undefined,
        serialNumber: "",
        scopeResolutionState: "OutOfScope",
      }));
      expect(triage).not.toHaveBeenCalled();
    });

    it("creates OutOfScope without Project triage and still uploads attachments", async () => {
      const created: ITicketReadModel = {
        ...sampleReadModel,
        customerId: undefined,
        projectId: undefined,
        deviceId: undefined,
        severityId: 15,
        priority: "P2",
        ticketType: "Incident",
        serialNumber: "UNKNOWN-SN",
        scopeStatus: "OutOfScope",
        slaSnapshot: { policyCode: "Out of scope", state: "OnTrack" },
        status: "New",
        version: "1",
      };
      const create = jest.fn().mockResolvedValue({ ok: true, value: created });
      const triage = jest.fn();
      const upload = jest.fn().mockResolvedValue({ id: "attachment-1", fileName: "evidence.txt" });
      const adapter = new TicketCreateAdapter({
        commandService: { create, triage } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        attachmentGateway: { list: jest.fn(), upload } as any,
      });
      const file = { name: "evidence.txt", size: 8, type: "text/plain" } as File;

      const result = await adapter.createTicket({
        summary: "Unknown serial",
        description: "Serial is not in the support catalogue",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        serial: "UNKNOWN-SN",
        scopeStatus: "OutOfScope",
        priority: "P2",
        ticketType: "Incident",
        attachments: [{ id: "evidence", name: "evidence.txt", size: file.size, file, status: "ready" }],
      });

      expect(create).toHaveBeenCalledWith(expect.objectContaining({ scopeStatus: "OutOfScope", serialNumber: "UNKNOWN-SN" }));
      expect(triage).not.toHaveBeenCalled();
      expect(upload).toHaveBeenCalledWith(created.id, "evidence.txt", file);
      expect(result.attachments).toEqual([{ id: "attachment-1", fileName: "evidence.txt" }]);
    });

    it("passes an optional OutOfScope Customer to the command service while omitting Project and Device", async () => {
      const created: ITicketReadModel = {
        ...sampleReadModel,
        customerId: 10,
        projectId: undefined,
        deviceId: undefined,
        customerSnapshot: { id: 10, code: "CUS-10", name: "Customer 10" },
        projectSnapshot: undefined,
        deviceSnapshot: undefined,
        severityId: 15,
        priority: "P2",
        ticketType: "Incident",
        serialNumber: "UNKNOWN-SN-CUSTOMER",
        scopeStatus: "OutOfScope",
        scopeResolutionState: "OutOfScope",
        slaSnapshot: { policyCode: "Out of scope", state: "OnTrack" },
        status: "New",
        version: "1",
      };
      const create = jest.fn().mockResolvedValue({ ok: true, value: created });
      const triage = jest.fn();
      const adapter = new TicketCreateAdapter({
        commandService: { create, triage } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      await adapter.createTicket({
        summary: "Unknown serial with customer",
        description: "Serial is outside the support catalogue.",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        serial: "UNKNOWN-SN-CUSTOMER",
        scopeStatus: "OutOfScope",
        priority: "P2",
        ticketType: "Incident",
      });

      expect(create).toHaveBeenCalledWith(expect.objectContaining({
        customerId: 10,
        projectId: undefined,
        deviceId: undefined,
        scopeStatus: "OutOfScope",
      }));
      expect(triage).not.toHaveBeenCalled();
    });

    it("keeps the created Ticket in New with a warning when automatic triage fails", async () => {
      const created: ITicketReadModel = { ...sampleReadModel, status: "New", version: "1", severityId: undefined, priority: undefined, ticketType: undefined };
      const adapter = new TicketCreateAdapter({
        commandService: {
          create: jest.fn().mockResolvedValue({ ok: true, value: created }),
          triage: jest.fn().mockResolvedValue({ ok: false, code: "SlaNotConfigured", message: "Missing SLA" }),
        } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      });

      const result = await adapter.createTicket({
        summary: "Router issue",
        description: "Details",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial: "SN-NO-SLA",
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
      });

      expect(result.status).toBe("New");
      expect(result.creationWarning).toContain("chưa thể tự động phân loại");
      expect(result.creationWarning).toContain("Dự án chưa có cấu hình SLA phù hợp");
    });

    it("reuses the idempotency identity when the same payload is retried", async () => {
      const commands: ICreateTicketCommand[] = [];
      const idGenerator = jest.fn()
        .mockReturnValueOnce({ correlationId: "retry-corr", idempotencyKey: "retry-idemp" })
        .mockReturnValueOnce({ correlationId: "wrong-corr", idempotencyKey: "wrong-idemp" });
      const runtime: ITicketUiRuntime = {
        commandService: {
          create: jest.fn().mockImplementation((command: ICreateTicketCommand) => {
            commands.push(command);
            return Promise.resolve({ ok: false, code: "DependencyUnavailable", message: "SLA failed" });
          }),
        } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        idGenerator,
      };
      const adapter = new TicketCreateAdapter(runtime);
      const values = { summary: "Retry", description: "Same payload", source: "Portal" as const, requesterEmail: "user@customer.vn", customerId: 10, supportProjectId: 20, serial: "SN-RETRY", severityId: 2, priority: "P2", ticketType: "Incident" };
      await expect(adapter.createTicket(values)).rejects.toThrow("SLA failed");
      await expect(adapter.createTicket(values)).rejects.toThrow("SLA failed");
      expect(idGenerator).toHaveBeenCalledTimes(1);
      expect(commands.map((command) => command.idempotencyKey)).toEqual(["retry-idemp", "retry-idemp"]);
    });

    it("shares one in-flight command for concurrent submissions with the same payload", async () => {
      let release: ((value: ITicketCommandResult<ITicketReadModel>) => void) | undefined;
      const create = jest.fn().mockImplementation(() => new Promise<ITicketCommandResult<ITicketReadModel>>((resolve) => {
        release = resolve;
      }));
      const runtime: ITicketUiRuntime = {
        commandService: { create } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        idGenerator: () => ({ correlationId: "single-flight-corr", idempotencyKey: "single-flight-idemp" }),
      };
      const adapter = new TicketCreateAdapter(runtime);
      const values = { summary: "Single flight", description: "Same payload", source: "Portal" as const, requesterEmail: "user@customer.vn", customerId: 10, supportProjectId: 20, serial: "SN-SINGLE", severityId: 2, priority: "P2", ticketType: "Incident" };

      const first = adapter.createTicket(values);
      const second = adapter.createTicket(values);
      expect(create).toHaveBeenCalledTimes(1);

      release!({ ok: true, value: sampleReadModel });
      const [firstTicket, secondTicket] = await Promise.all([first, second]);
      expect(firstTicket.id).toBe(secondTicket.id);
    });

    it("throws appropriate UI error on command failure", async () => {
      const mockCommandService = {
        create: jest.fn().mockResolvedValue({
          ok: false,
          code: "DuplicateRequest",
          message: "Request has already been created.",
        }),
      } as any;

      const runtime: ITicketUiRuntime = {
        commandService: mockCommandService,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const adapter = new TicketCreateAdapter(runtime);
      await expect(
        adapter.createTicket({
          summary: "Duplicate Test",
          description: "Description",
          source: "Portal",
          requesterEmail: "user@customer.vn",
          customerId: 10,
          supportProjectId: 20,
          serial: "SN-DUPLICATE",
          severityId: 2,
          priority: "P1",
          ticketType: "Incident",
        }),
      ).rejects.toThrow("Request has already been created.");
    });

    it("preserves master-data error code and context when adapting a failed command", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {
          create: jest.fn().mockResolvedValue({
            ok: false,
            code: "ProjectServiceExpired",
            message: "Project #20 is outside its service period.",
            context: {
              scope: "Project",
              projectId: 20,
              projectCode: "PRJ-20",
              serviceEndDate: "2026-08-20T23:59:59.000Z",
            },
          }),
        } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const adapter = new TicketCreateAdapter(runtime);
      await expect(adapter.createTicket({
        summary: "Expired project",
        description: "Description",
        source: "Portal",
        requesterEmail: "user@customer.vn",
        customerId: 10,
        supportProjectId: 20,
        serial: "SN-EXPIRED",
        severityId: 2,
        priority: "P1",
        ticketType: "Incident",
      })).rejects.toMatchObject({
        code: "ProjectServiceExpired",
        ticketContext: expect.objectContaining({ projectCode: "PRJ-20", serviceEndDate: "2026-08-20T23:59:59.000Z" }),
      });
    });
  });

  describe("TicketCatalogAdapter Facade", () => {
    it.each([{ periods: [] }, { periods: [{ id: 1, deviceId: 100 }] }, { periods: [{ id: 1, deviceId: 100, endAt: "2024-01-01" }, { id: 2, deviceId: 100, endAt: "2026-01-01" }] }])("uses contextual periods without choosing a date or falling back when a relation exists: %j", async ({ periods }) => {
      const gateway = {
        getDevices: jest.fn().mockResolvedValue([{ id: 100, projectId: 10, code: "D100", serialNumber: "SN100", isActive: true, supportEndAt: "2030-01-01" }]),
        getDeviceSupportPeriods: jest.fn().mockResolvedValue(periods),
      };
      const adapter = new TicketCatalogAdapter({ commandService: {} as any, queryService: {} as any, catalogGateway: gateway as any, actor: mockActor });
      const devices = await adapter.loadDevices(10);
      expect(gateway.getDeviceSupportPeriods).toHaveBeenCalledWith(10);
      expect(devices[0].supportSource).toBe("relation");
      expect(devices[0].supportEndAt).toBeUndefined();
      expect(devices[0].supportPeriods).toEqual(periods);
    });
    it("loads active and expired Project options from catalogGateway", async () => {
      const mockCatalogGateway = {
        getDeviceSupportPeriods: jest.fn().mockResolvedValue([]),
        getCustomers: jest.fn().mockResolvedValue([
          { id: 1, code: "C1", name: "Cust 1", email: "support@cust1.vn", isActive: true },
          { id: 2, code: "C2", name: "Cust 2", isActive: false },
        ]),
        getProjects: jest.fn().mockResolvedValue([
          { id: 10, customerId: 1, code: "P10", name: "Proj 10", isActive: true },
          { id: 11, customerId: 1, code: "P11", name: "Proj 11", isActive: false },
        ]),
        getDevices: jest.fn().mockResolvedValue([
          { id: 100, projectId: 10, code: "D100", name: "ASR 9010", serialNumber: "SN100", isActive: true },
        ]),
        getDevicePage: jest.fn().mockResolvedValue({
          items: [{ id: 100, projectId: 10, code: "D100", name: "ASR 9010", serialNumber: "SN100", isActive: true }],
        }),
        searchDevicesBySerial: jest.fn().mockResolvedValue([{
          id: 100, code: "D100", name: "ASR 9010", serialNumber: "SN100", isActive: true,
        }]),
        resolveDeviceBySerial: jest.fn().mockResolvedValue({
          id: 100,
          projectId: 10,
          customerId: 1,
          code: "D100",
          name: "ASR 9010",
          serialNumber: "SN100",
          projects: [{ id: 10, customerId: 1, code: "P10", name: "Proj 10", isActive: false }],
        }),
        getSeverities: jest.fn().mockResolvedValue([{ id: 1, code: "S1", level: "Critical", isActive: true }]),
        getPriorities: jest.fn().mockResolvedValue([{ code: "P1", name: "Urgent", sortOrder: 1, isActive: true }]),
        getTicketTypes: jest.fn().mockResolvedValue([
          { code: "Software", name: "Software", sortOrder: 1, isActive: true },
          { code: "Service Request", name: "Service Request", sortOrder: 2, isActive: true },
        ]),
      };

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: mockCatalogGateway as any,
        actor: mockActor,
      };

      const adapter = new TicketCatalogAdapter(runtime);
      const customers = await adapter.loadCustomers();
      expect(customers).toHaveLength(1);
      expect(customers[0]).toEqual({
        id: 1,
        code: "C1",
        label: "Cust 1",
        email: "support@cust1.vn",
        region: undefined,
      });

      const projects = await adapter.loadProjects(1);
      expect(projects).toEqual([
        { id: 10, code: "P10", label: "P10 - Proj 10", customerId: 1, region: undefined, isActive: true },
        { id: 11, code: "P11", label: "P11 - Proj 11", customerId: 1, region: undefined, isActive: false },
      ]);

      const devices = await adapter.loadDevices(10);
      expect(devices).toHaveLength(1);
      expect(devices[0].label).toBe("ASR 9010");

      const devicePage = await adapter.loadDevicePage(10, "asr");
      expect(devicePage.options).toEqual([expect.objectContaining({ id: 100, serial: "SN100" })]);
      expect(mockCatalogGateway.getDevicePage).toHaveBeenCalledWith(10, "asr", undefined);

      await expect(adapter.searchSerialOptions("SN1")).resolves.toEqual([
        expect.objectContaining({ id: 100, serial: "SN100" }),
      ]);
      expect(mockCatalogGateway.searchDevicesBySerial).toHaveBeenCalledWith("SN1");

      const severities = await adapter.loadSeverities();
      expect(severities).toEqual([{ id: 1, code: "S1", label: "Critical" }]);

      expect(await adapter.loadTicketTypes()).toEqual([
        { value: "Software", label: "Phần mềm" },
        { value: "Service Request", label: "Dịch vụ" },
      ]);

      const resolved = await adapter.resolveSerial("SN100");
      expect(resolved).toEqual({
        customerId: 1,
        projectId: 10,
        serialNumber: "SN100",
        device: expect.objectContaining({ id: 100, label: "ASR 9010", serial: "SN100" }),
        projects: [{ id: 10, code: "P10", label: "P10 - Proj 10", customerId: 1, isActive: false }],
      });
    });

    it("filters customer and project options through the ticket.create data scope", async () => {
      const accessGateway = {
        canPerform: jest.fn(async (_actor: unknown, resource: { id: number }, action: string) =>
          action === "ticket.create" && resource.id === 1,
        ),
      };
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {
          getCustomers: async () => [
            { id: 1, code: "CUS-1", name: "Customer 1", isActive: true },
            { id: 2, code: "CUS-2", name: "Customer 2", isActive: true },
          ],
          getProjects: async (customerId: number) => [
            { id: 1, customerId, code: "PRJ-1", name: "Project 1", isActive: true },
            { id: 2, customerId, code: "PRJ-2", name: "Project 2", isActive: true },
          ],
        } as any,
        actor: mockActor,
        access: { canAction: () => true } as any,
        accessGateway,
      };

      const adapter = new TicketCatalogAdapter(runtime);
      expect(await adapter.loadCustomers()).toEqual([{ id: 1, code: "CUS-1", label: "Customer 1" }]);
      expect(await adapter.loadProjects(1)).toEqual([{
        id: 1,
        code: "PRJ-1",
        label: "PRJ-1 - Project 1",
        customerId: 1,
        region: undefined,
        isActive: true,
      }]);
      expect(accessGateway.canPerform).toHaveBeenCalledTimes(4);
    });

    it("uses the ticket.status.update data scope for OutOfScope correction catalogs", async () => {
      const accessGateway = {
        canPerform: jest.fn(async (_actor: unknown, resource: { id: number }, action: string) =>
          action === "ticket.status.update" && resource.id === 2,
        ),
      };
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {
          getCustomers: async () => [
            { id: 1, code: "CUS-1", name: "Customer 1", isActive: true },
            { id: 2, code: "CUS-2", name: "Customer 2", isActive: true },
          ],
          getProjects: async (customerId: number) => [
            { id: 11, customerId, code: "PRJ-1", name: "Project 1", isActive: true },
            { id: 2, customerId, code: "PRJ-2", name: "Project 2", isActive: true },
          ],
        } as any,
        actor: mockActor,
        access: { canAction: (action: string) => action === "ticket.status.update" } as any,
        accessGateway,
      };

      const adapter = new TicketCatalogAdapter(runtime);
      expect(await adapter.loadCustomersForScopeCorrection()).toEqual([{ id: 2, code: "CUS-2", label: "Customer 2" }]);
      expect(await adapter.loadProjectsForScopeCorrection(2)).toEqual([{
        id: 2,
        code: "PRJ-2",
        label: "PRJ-2 - Project 2",
        customerId: 2,
        region: undefined,
        isActive: true,
      }]);
      expect(accessGateway.canPerform).toHaveBeenCalledTimes(4);
      expect(accessGateway.canPerform).toHaveBeenCalledWith(
        mockActor,
        expect.objectContaining({ customerId: 2 }),
        "ticket.status.update",
      );
    });
  });

  describe("TicketQueueAdapter", () => {
    it("uses the operational SLA state even when the Ticket snapshot is stale", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {
          getTeamQueue: jest.fn().mockResolvedValue({
            items: [{ ...sampleReadModel, slaSnapshot: { state: "OnTrack", policyCode: "SLA-HIST" } }],
            page: 1,
            pageSize: 20,
            hasNextPage: false,
          }),
        } as any,
        catalogGateway: {} as any,
        actor: mockActor,
        slaReadGateway: {
          get: jest.fn(),
          getMany: jest.fn().mockResolvedValue({
            snapshots: new Map([[100, { state: "Breached", policyCode: "SLA-LIVE" }]]),
            issues: new Map(),
          }),
        },
      };

      const queue = await new TicketQueueAdapter(runtime).loadQueue(undefined, "all");

      expect(runtime.slaReadGateway?.getMany).toHaveBeenCalledWith([100]);
      expect(queue.items[0].slaState).toBe("Breached");
      expect(queue.items[0].slaRelationState).toBe("Linked");
      expect(queue.items[0].slaSnapshot?.policyCode).toBe("SLA-HIST");
    });

    it("does not expose a stale snapshot state when the operational SLA row is missing", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {
          getTeamQueue: jest.fn().mockResolvedValue({
            items: [{ ...sampleReadModel, slaSnapshot: { state: "AtRisk", policyCode: "SLA-HIST" } }],
            page: 1,
            pageSize: 20,
            hasNextPage: false,
          }),
        } as any,
        catalogGateway: {} as any,
        actor: mockActor,
        slaReadGateway: {
          get: jest.fn(),
          getMany: jest.fn().mockResolvedValue({
            snapshots: new Map(),
            issues: new Map([[100, { state: "Missing", message: "No SLA row" }]]),
          }),
        },
      };

      const queue = await new TicketQueueAdapter(runtime).loadQueue(undefined, "all");

      expect(queue.items[0].slaState).toBeUndefined();
      expect(queue.items[0].slaRelationState).toBe("Missing");
      expect(queue.items[0].slaRelationMessage).toBe("No SLA row");
    });

    it("isolates an invalid SLA row to the affected Ticket", async () => {
      const second = { ...sampleReadModel, id: 101, ticketCode: "TKT-2026-00101" };
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {
          getTeamQueue: jest.fn().mockResolvedValue({ items: [sampleReadModel, second], page: 1, pageSize: 20, hasNextPage: false }),
        } as any,
        catalogGateway: {} as any,
        actor: mockActor,
        slaReadGateway: {
          get: jest.fn(),
          getMany: jest.fn().mockResolvedValue({
            snapshots: new Map([[101, { state: "OnTrack" }]]),
            issues: new Map([[100, { state: "Invalid", message: "Definition missing" }]]),
          }),
        },
      };

      const queue = await new TicketQueueAdapter(runtime).loadQueue(undefined, "all");

      expect(queue.items).toHaveLength(2);
      expect(queue.items[0].slaRelationState).toBe("Invalid");
      expect(queue.items[1].slaRelationState).toBe("Linked");
      expect(queue.items[1].slaState).toBe("OnTrack");
    });

    it("passes query parameters to queryService getTeamQueue or getMyTickets", async () => {
      let passedInput: ITicketQueryInput | undefined;
      let passedTeamId: number | undefined;
      const mockQueryService = {
        getTeamQueue: jest.fn().mockImplementation((_actor, teamId, input) => {
          passedTeamId = teamId;
          passedInput = input;
          return Promise.resolve({ items: [sampleReadModel], page: 1, pageSize: 20, hasNextPage: false });
        }),
      } as any;

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: mockQueryService,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const adapter = new TicketQueueAdapter(runtime);
      const createdFrom = new Date("2026-08-01T00:00:00.000Z");
      const createdTo = new Date("2026-08-06T23:59:59.999Z");
      const queue = await adapter.loadQueue(undefined, "all", {
        teamId: 5,
        search: "Router",
        status: "New",
        priority: "P2",
        ticketType: "Incident",
        region: "Miền Trung",
        assigneeId: "engineer@ctin.vn",
        requesterEmail: "requester@ctin.vn",
        createdFrom,
        createdTo,
        pageNumber: 1,
        pageSize: 10,
      });

      expect(queue.items).toHaveLength(1);
      expect(passedTeamId).toBe(5);
      expect(passedInput?.search).toBe("Router");
      expect(passedInput?.status).toBe("New");
      expect(passedInput?.priority).toBe("P2");
      expect(passedInput?.ticketType).toBe("Incident");
      expect(passedInput?.region).toBe("Miền Trung");
      expect(passedInput?.assigneeId).toBe("engineer@ctin.vn");
      expect(passedInput?.requesterEmail).toBe("requester@ctin.vn");
      expect(passedInput?.createdFrom).toBe(createdFrom);
      expect(passedInput?.createdTo).toBe(createdTo);
    });

    it("keeps the queue available and exposes an SLA configuration failure on the affected Ticket", async () => {
      const mockQueryService = {
        getTeamQueue: jest.fn().mockResolvedValue({
          items: [sampleReadModel],
          page: 1,
          pageSize: 20,
          hasNextPage: false,
        }),
      } as any;
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: mockQueryService,
        catalogGateway: {} as any,
        actor: mockActor,
        slaReadGateway: {
          get: jest.fn().mockRejectedValue(new Error("SLA Definition #10 is not Published.")),
        } as any,
      };
      const queue = await new TicketQueueAdapter(runtime).loadQueue(undefined, "all");

      expect(queue.items).toHaveLength(1);
      expect(queue.items[0].slaConfigurationError).toBe("SLA Definition #10 is not Published.");
      expect(queue.items[0].slaRelationState).toBe("Invalid");
    });

    it("keeps the queue available when the SLA batch fallback query fails", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {
          getTeamQueue: jest.fn().mockResolvedValue({ items: [sampleReadModel], page: 1, pageSize: 20, hasNextPage: false }),
        } as any,
        catalogGateway: {} as any,
        actor: mockActor,
        slaReadGateway: {
          get: jest.fn(),
          getMany: jest.fn().mockRejectedValue(new Error("Invalid SLA lookup query")),
        },
      };
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);

      try {
        const queue = await new TicketQueueAdapter(runtime).loadQueue(undefined, "all");

        expect(queue.items).toHaveLength(1);
        expect(queue.items[0].slaConfigurationError).toBeUndefined();
        expect(queue.items[0].slaRelationState).toBe("Unavailable");
        expect(queue.items[0].slaRelationMessage).toBe("Invalid SLA lookup query");
      } finally {
        errorSpy.mockRestore();
      }
    });
  });

  describe("TicketDetailAdapter Activity Query", () => {
    it("restores routing context from the latest assignment activity", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: { getDetail: jest.fn().mockResolvedValue(sampleReadModel) } as any,
        catalogGateway: {} as any,
        actor: mockActor,
        activityQuery: {
          listPage: jest.fn().mockResolvedValue({
            items: [{
              type: "Assign",
              occurredAt: new Date("2026-09-01T08:00:00Z"),
              newValueJson: JSON.stringify({ assignment: { routingContext: {
                domainKey: "INFRA", specializationKey: "NETWORK", technologyKey: "CISCO",
              } } }),
            }],
          }),
        },
      };

      const ticket = await new TicketDetailAdapter(runtime).loadTicket(100);

      expect(ticket).toMatchObject({ domainKey: "INFRA", specializationKey: "NETWORK", technologyKey: "CISCO" });
    });

    it("forwards canonical correction input without a synthetic Corrected state", async () => {
      const correctScope = jest.fn().mockResolvedValue({ ok: true });
      const runtime: ITicketUiRuntime = {
        commandService: { correctScope } as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      await new TicketDetailAdapter(runtime).correctScope!(
        100,
        { customerId: 10, projectId: 20, deviceId: 30, reason: "Đã đối chiếu hồ sơ hỗ trợ." },
        "7",
      );

      expect(correctScope).toHaveBeenCalledWith(expect.objectContaining({
        ticketId: 100,
        customerId: 10,
        projectId: 20,
        deviceId: 30,
        reason: "Đã đối chiếu hồ sơ hỗ trợ.",
        expectedVersion: "7",
      }));
      expect(correctScope.mock.calls[0][0]).not.toHaveProperty("scopeResolutionState");
    });

    it("uses the same operational SLA precedence as the queue", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {
          getDetail: jest.fn().mockResolvedValue({
            ...sampleReadModel,
            slaSnapshot: { state: "OnTrack", policyCode: "SLA-HIST" },
          }),
        } as any,
        catalogGateway: {} as any,
        actor: mockActor,
        slaReadGateway: {
          get: jest.fn().mockResolvedValue({ state: "Breached", policyCode: "SLA-LIVE" }),
        },
      };

      const ticket = await new TicketDetailAdapter(runtime).loadTicket(100);

      expect(ticket?.slaRelationState).toBe("Linked");
      expect(ticket?.slaSnapshot?.state).toBe("Breached");
      expect(ticket?.slaSnapshot?.policyCode).toBe("SLA-HIST");
    });

    it("loads activity records from ITicketActivityQuery and maps to ITicketEvent", async () => {
      const mockActivityQuery = {
        list: jest.fn().mockResolvedValue([
          { id: 1, type: "StatusChanged", actorId: "agent@ctin.vn", occurredAt: new Date("2026-08-04T11:00:00Z"), content: "Status updated to InProgress" },
        ]),
      };

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        activityQuery: mockActivityQuery,
      };

      const adapter = new TicketDetailAdapter(runtime);
      const events = await adapter.loadEvents(100);
      expect(events).toHaveLength(1);
      expect(events[0].actor.email).toBe("agent@ctin.vn");
      expect(events[0].changes.content).toBe("Status updated to InProgress");
    });

    it("suppresses only duplicate stable activity identities while preserving distinct RMA events", async () => {
      const records = [
        { id: 3, idempotencyKey: "RMA:4:event-a:TICKET", type: "Worklog", actorId: "rma@ctin.vn", occurredAt: new Date("2026-08-04T11:00:00Z"), content: "[RMA] event-a" },
        { id: 4, idempotencyKey: "RMA:4:event-a:TICKET", type: "Worklog", actorId: "rma@ctin.vn", occurredAt: new Date("2026-08-04T11:01:00Z"), content: "[RMA] event-a" },
        { id: 5, idempotencyKey: "RMA:4:event-b:TICKET", type: "Worklog", actorId: "rma@ctin.vn", occurredAt: new Date("2026-08-04T11:02:00Z"), content: "[RMA] event-b" },
        { id: 6, type: "Status", actorId: "agent@ctin.vn", occurredAt: new Date("2026-08-04T11:03:00Z"), content: "Legacy row" },
      ];

      expect(dedupeTicketActivityRecords(records)).toEqual([records[0], records[2], records[3]]);

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        activityQuery: { list: jest.fn().mockResolvedValue(records) },
      };
      await expect(new TicketDetailAdapter(runtime).loadEvents(100)).resolves.toHaveLength(3);
    });

    it("preserves Communication activity identity without treating it as a status transition", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        activityQuery: {
          list: jest.fn().mockResolvedValue([
            { id: 2, type: "Communication", actorId: "agent@ctin.vn", occurredAt: new Date("2026-09-02T08:00:00Z"), content: "Đã gửi email khách hàng" },
          ]),
        },
      };

      const events = await new TicketDetailAdapter(runtime).loadEvents(100);

      expect(events[0]).toMatchObject({
        type: "CustomerUpdated",
        activityType: "Communication",
        changes: { content: "Đã gửi email khách hàng" },
      });
    });
  });

  describe("getWorkflowCapabilities (Fail-Closed Security)", () => {
    it("returns fail-closed false object when capabilities gateway is absent", async () => {
      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
      };

      const caps = await getWorkflowCapabilities(runtime, sampleReadModel);
      expect(caps.canAssign).toBe(false);
      expect(caps.canResolve).toBe(false);
      expect(caps.canClose).toBe(false);
    });

    it("queries capabilities gateway dynamically per ticket", async () => {
      const mockCapabilitiesGateway = {
        get: jest.fn().mockResolvedValue({ canAssign: true, canResolve: true }),
      };

      const runtime: ITicketUiRuntime = {
        commandService: {} as any,
        queryService: {} as any,
        catalogGateway: {} as any,
        actor: mockActor,
        capabilitiesGateway: mockCapabilitiesGateway,
      };

      const caps = await getWorkflowCapabilities(runtime, sampleReadModel);
      expect(caps.canAssign).toBe(true);
      expect(caps.canResolve).toBe(true);
      expect(caps.canClose).toBe(false);
      expect(mockCapabilitiesGateway.get).toHaveBeenCalledWith(mockActor, sampleReadModel);
    });
  });
});
