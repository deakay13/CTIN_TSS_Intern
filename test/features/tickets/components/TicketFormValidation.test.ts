import { validateTicketForm } from "@features/tickets/components/TicketForm/TicketFormValidation";

const validValues = {
  summary: "Không đăng nhập được ứng dụng",
  description: "Người dùng không thể đăng nhập.",
  requesterEmail: "requester@ctin.vn",
  source: "Portal" as const,
  customerId: 1,
  supportProjectId: 10,
  severityId: 2,
  priority: "P2",
  ticketType: "Incident",
  serial: "SN-100",
};

describe("validateTicketForm serial rules by TicketType", () => {
  it.each(["Software", "Service Request"])("allows %s without a serial when Customer and Project are present", (ticketType) => {
    const errors = validateTicketForm({ ...validValues, ticketType, serial: "" });

    expect(errors.serial).toBeUndefined();
    expect(errors.customerId).toBeUndefined();
    expect(errors.supportProjectId).toBeUndefined();
  });

  it("requires Customer and Project for a serial-free Software ticket", () => {
    const errors = validateTicketForm({
      ...validValues,
      ticketType: "Software",
      serial: "",
      customerId: undefined,
      supportProjectId: undefined,
    });

    expect(errors.customerId).toBe("Vui lòng chọn Khách hàng khi tạo Ticket Phần mềm/Dịch vụ không có số sê-ri.");
    expect(errors.supportProjectId).toBe("Vui lòng chọn Dự án khi tạo Ticket Phần mềm/Dịch vụ không có số sê-ri.");
  });

  it.each(["Software", "Service Request"])("allows an OutOfScope %s ticket without serial, Customer, or Project", (ticketType) => {
    const errors = validateTicketForm({
      ...validValues,
      ticketType,
      serial: "",
      customerId: undefined,
      supportProjectId: undefined,
      scopeResolutionState: "OutOfScope",
      severityId: undefined,
    });

    expect(errors.serial).toBeUndefined();
    expect(errors.customerId).toBeUndefined();
    expect(errors.supportProjectId).toBeUndefined();
    expect(errors.scopeResolutionState).toBeUndefined();
  });

  it("keeps Incident serial validation and rejects invalid placeholders", () => {
    expect(validateTicketForm({ ...validValues, serial: "" }).serial)
      .toBe("Vui lòng nhập số sê-ri thiết bị.");
    expect(validateTicketForm({ ...validValues, ticketType: "Software", serial: "N/A" }).serial)
      .toBe("Số sê-ri không hợp lệ. Không được dùng N/A, NA, Unknown hoặc Test.");
  });
});
