import { MDM_PERMISSION_ACTION_CODES, type MdmPermissionActionCode } from "../../../../src/features/supportCatalog/constants";
import InMemoryTicketChannelRepository from "../../../../src/features/supportCatalog/services/InMemoryTicketChannelRepository";
import TicketChannelManagementService from "../../../../src/features/supportCatalog/services/TicketChannelManagementService";

const authorizer = (...allowed: MdmPermissionActionCode[]) => ({
  require(action: MdmPermissionActionCode) {
    if (allowed.indexOf(action) < 0) throw new Error(`DENIED:${action}`);
  },
});

const VIEW = MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_VIEW;
const MANAGE = MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_MANAGE;

describe("TicketChannelManagementService", () => {
  it("requires view permission to list", async () => {
    const service = new TicketChannelManagementService(new InMemoryTicketChannelRepository(), authorizer());
    await expect(service.list()).rejects.toThrow(`DENIED:${VIEW}`);
  });

  it("requires both view and manage permission to save", async () => {
    const service = new TicketChannelManagementService(new InMemoryTicketChannelRepository(), authorizer(VIEW));
    await expect(service.save({
      code: "Phone", label: "Điện thoại", isActive: true, sortOrder: 30, isSystem: false,
    })).rejects.toThrow(`DENIED:${MANAGE}`);
  });

  it("rejects a duplicate code without changing canonical casing", async () => {
    const service = new TicketChannelManagementService(new InMemoryTicketChannelRepository(), authorizer(VIEW, MANAGE));
    await expect(service.save({
      code: "email", label: "Email khác", isActive: true, sortOrder: 30, isSystem: false,
    })).rejects.toThrow("đã tồn tại");
  });

  it("saves a business channel edit", async () => {
    const repository = new InMemoryTicketChannelRepository();
    const service = new TicketChannelManagementService(repository, authorizer(VIEW, MANAGE));
    const hotline = (await service.list()).find((item) => item.code === "Hotline")!;

    const saved = await service.save({
      code: hotline.code, label: "Hotline (mới)", isActive: true, sortOrder: hotline.sortOrder, isSystem: false,
    }, hotline.id, { expectedEtag: hotline.etag });

    expect(saved.label).toBe("Hotline (mới)");
  });

  it("protects a system channel from deactivation", async () => {
    const repository = new InMemoryTicketChannelRepository();
    const service = new TicketChannelManagementService(repository, authorizer(VIEW, MANAGE));
    const email = (await service.list()).find((item) => item.code === "Email")!;
    await expect(service.save({
      code: email.code, label: email.label, isActive: false, sortOrder: email.sortOrder, isSystem: true,
    }, email.id, { expectedEtag: email.etag })).rejects.toThrow(/kênh hệ thống/);
  });
});
