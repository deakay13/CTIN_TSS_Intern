import { TicketCommandService } from "@features/tickets";
import MockTicketStore from "@features/tickets/adapters/mock/MockTicketStore";
import {
  MockTicketAccessGateway,
  MockTicketMasterDataGateway,
  MockTicketNotificationGateway,
  MockTicketRoutingGateway,
  MockTicketSlaGateway,
} from "@features/tickets/adapters/mock/MockTicketGateways";
import type { ITicketCommandService, IUpdateTicketMetadataCommand } from "@features/tickets/contracts/ITicketContracts";

const actor = { userId: "user-1", email: "user1@example.com", name: "User One", roles: ["Agent"] };

describe("TicketCommandService - updateMetadata", () => {
  const createService = () => {
    const sla = new MockTicketSlaGateway();
    const notifications = new MockTicketNotificationGateway();
    const store = new MockTicketStore();
    const access = new MockTicketAccessGateway();
    const routing = new MockTicketRoutingGateway();
    const masterData = new MockTicketMasterDataGateway();
    const service = new TicketCommandService(
      store,
      access,
      masterData,
      sla as any,
      notifications,
      routing,
      () => new Date("2026-09-17T10:00:00.000Z"),
    );
    return { service: service as unknown as ITicketCommandService, store, masterData };
  };

  it("fails if ticket is not found", async () => {
    const { service } = createService();
    const command: IUpdateTicketMetadataCommand = {
      ticketId: 9999,
      summary: "New summary",
      description: "New desc",
      reason: "Sửa thông tin",
      actor,
      occurredAt: new Date(),
    };
    const result = await service.updateMetadata(command);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("NotFound");
  });

  it("fails if ticket status is not New, Triage, or Assigned", async () => {
    const { service, store } = createService();
    const ticket = await store.create({
      subject: "Old subject",
      description: "Old desc",
      status: "InProgress",
      version: "1",
    } as any);

    const command: IUpdateTicketMetadataCommand = {
      ticketId: ticket.id,
      summary: "New summary",
      description: "New desc",
      reason: "Sửa thông tin",
      actor,
      occurredAt: new Date(),
    };
    const result = await service.updateMetadata(command);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("ValidationFailed");
    expect(result.message).toContain("Chỉ được phép chỉnh sửa thông tin khi phiếu ở trạng thái Mới tạo, Đã phân loại hoặc Đã phân công.");
  });

  it("allows updating description metadata when ticket status is Triage", async () => {
    const { service, store } = createService();
    const ticket = await store.create({
      subject: "Old subject",
      description: "Old desc",
      status: "Triage",
      customerId: 1,
      projectId: 2,
      deviceId: 3,
      serialNumber: "SN-1",
      version: "1",
    } as any);

    const command: IUpdateTicketMetadataCommand = {
      ticketId: ticket.id,
      summary: "Triage summary updated",
      description: "Triage desc updated",
      requesterName: "Trần Văn C",
      reason: "Bổ sung thông tin từ khách hàng",
      actor,
      occurredAt: new Date(),
    };
    const result = await service.updateMetadata(command);
    expect(result.ok).toBe(true);
    expect(result.value?.subject).toBe("Triage summary updated");
    expect(result.value?.description).toBe("Triage desc updated");
    expect(result.value?.requesterName).toBe("Trần Văn C");
    expect(result.value?.customerId).toBe(1);
    expect(result.value?.projectId).toBe(2);
  });

  it("allows updating description metadata when ticket status is Assigned", async () => {
    const { service, store } = createService();
    const ticket = await store.create({
      subject: "Old subject",
      description: "Old desc",
      status: "Assigned",
      assignedTeamId: 10,
      primaryAssigneeId: "engineer@ctin.vn",
      customerId: 1,
      projectId: 2,
      version: "1",
    } as any);

    const command: IUpdateTicketMetadataCommand = {
      ticketId: ticket.id,
      summary: "Assigned summary updated",
      description: "Assigned desc updated",
      reason: "Kỹ sư làm rõ sự cố",
      actor,
      occurredAt: new Date(),
    };
    const result = await service.updateMetadata(command);
    expect(result.ok).toBe(true);
    expect(result.value?.subject).toBe("Assigned summary updated");
    expect(result.value?.description).toBe("Assigned desc updated");
  });

  it("keeps the existing description when an update leaves it blank", async () => {
    const { service, store } = createService();
    const ticket = await store.create({
      subject: "Old subject",
      description: "Customer description",
      status: "Assigned",
      version: "1",
    } as any);

    const result = await service.updateMetadata({
      ticketId: ticket.id,
      summary: "Updated subject",
      description: "   ",
      reason: "Chỉ cập nhật tiêu đề",
      actor,
      occurredAt: new Date(),
    });

    expect(result.ok).toBe(true);
    expect(result.value?.description).toBe("Customer description");
  });

  it("fails if attempting to change scope in Triage or Assigned status", async () => {
    const { service, store } = createService();
    const ticket = await store.create({
      subject: "Old subject",
      description: "Old desc",
      status: "Assigned",
      assignedTeamId: 10,
      primaryAssigneeId: "engineer@ctin.vn",
      customerId: 1,
      projectId: 2,
      version: "1",
    } as any);

    const command: IUpdateTicketMetadataCommand = {
      ticketId: ticket.id,
      summary: "Assigned summary updated",
      description: "Assigned desc updated",
      customerId: 99,
      reason: "Thử đổi khách hàng",
      actor,
      occurredAt: new Date(),
    };
    const result = await service.updateMetadata(command);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("ValidationFailed");
    expect(result.message).toContain("Chỉ được phép thay đổi Khách hàng, Dự án và Thiết bị khi phiếu ở trạng thái Mới tạo.");
  });

  it("fails if summary, description, or reason is empty", async () => {
    const { service, store } = createService();
    const ticket = await store.create({
      subject: "Old subject",
      description: "Old desc",
      status: "New",
      version: "1",
    } as any);

    const command: IUpdateTicketMetadataCommand = {
      ticketId: ticket.id,
      summary: "   ",
      description: "New desc",
      reason: "Sửa thông tin",
      actor,
      occurredAt: new Date(),
    };
    const result = await service.updateMetadata(command);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("ValidationFailed");
  });

  it("updates metadata and appends activity when valid", async () => {
    const { service, store } = createService();
    const ticket = await store.create({
      subject: "Old subject",
      description: "Old desc",
      status: "New",
      source: "Portal",
      version: "1",
    } as any);

    const command: IUpdateTicketMetadataCommand = {
      ticketId: ticket.id,
      summary: "Updated subject",
      description: "Updated description",
      requesterName: "Nguyễn Văn A",
      requesterEmail: "nguyenvana@example.com",
      source: "Phone",
      reason: "Khách hàng gọi hotline cập nhật lại sự cố",
      actor,
      occurredAt: new Date(),
    };
    const result = await service.updateMetadata(command);
    expect(result.ok).toBe(true);
    expect(result.value?.subject).toBe("Updated subject");
    expect(result.value?.description).toBe("Updated description");
    expect(result.value?.requesterName).toBe("Nguyễn Văn A");
    expect(result.value?.requesterEmail).toBe("nguyenvana@example.com");
    expect(result.value?.source).toBe("Phone");

    const activities = await store.listActivities(ticket.id);
    const updateActivity = activities.find((a) => a.type === "MetadataUpdated");
    expect(updateActivity).toBeDefined();
    expect(updateActivity?.content).toBe("Khách hàng gọi hotline cập nhật lại sự cố");
  });
});
