import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});

jest.mock("@core/ui/fields", () => {
  const ReactRenderer = require("react");
  return {
    DropdownField: (props: any) => ReactRenderer.createElement("dropdown-field", { ...props, "aria-label": props.label }),
  };
});

jest.mock("@core/ui/fields/CustomTextField", () => {
  const ReactRenderer = require("react");
  return {
    __esModule: true,
    default: (props: any) => ReactRenderer.createElement("custom-text-field", props),
  };
});

jest.mock("@core/ui/InlineAlert", () => ({ InlineAlert: () => null }));

import { TicketMetadataEditForm } from "@features/tickets/components/TicketActionPanel/TicketMetadataEditForm";
import type { ITicket } from "@features/tickets/models/ITicket";

describe("TicketMetadataEditForm", () => {
  const ticket: ITicket = {
    id: 101,
    ticketNumber: "TSS-0101",
    source: "Portal",
    status: "New",
    summary: "Hỏng nguồn switch Core",
    description: "Switch core tầng 3 tắt nguồn đột ngột",
    requesterName: "Lê Văn B",
    requesterEmail: "levanb@ctin.vn",
    customerId: 5,
    supportProjectId: 12,
    assetId: 30,
    serialNumber: "SN-998877",
    version: '"4"',
  };

  it("renders with initial values from the ticket", () => {
    const renderer = create(
      React.createElement(TicketMetadataEditForm, {
        ticket,
        onBack: jest.fn(),
        onSubmit: jest.fn(),
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }),
    );

    const textFields = renderer.root.findAll((node) => String(node.type) === "custom-text-field");
    const summaryField = textFields.find((f) => f.props.label === "Tiêu đề phiếu");
    const descField = textFields.find((f) => f.props.label === "Mô tả chi tiết");
    const reqNameField = textFields.find((f) => f.props.label === "Tên người yêu cầu");
    const reqEmailField = textFields.find((f) => f.props.label === "Email người yêu cầu");
    const snField = textFields.find((f) => f.props.label === "Serial Number");

    expect(summaryField?.props.value).toBe("Hỏng nguồn switch Core");
    expect(descField?.props.value).toBe("Switch core tầng 3 tắt nguồn đột ngột");
    expect(reqNameField?.props.value).toBe("Lê Văn B");
    expect(reqEmailField?.props.value).toBe("levanb@ctin.vn");
    expect(snField?.props.value).toBe("SN-998877");
  });

  it("submits edited values when form is valid", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onSuccess = jest.fn();

    const renderer = create(
      React.createElement(TicketMetadataEditForm, {
        ticket,
        onBack: jest.fn(),
        onSubmit,
        onSuccess,
        onError: jest.fn(),
      }),
    );

    const textFields = renderer.root.findAll((node) => String(node.type) === "custom-text-field");
    const summaryField = textFields.find((f) => f.props.label === "Tiêu đề phiếu");
    const reasonField = textFields.find((f) => f.props.label === "Lý do chỉnh sửa");

    // Change summary and enter reason
    act(() => {
      summaryField?.props.onChange("Tiêu đề đã được hiệu chỉnh");
      reasonField?.props.onChange("Cập nhật lại theo email mới của khách hàng");
    });

    const submitBtn = renderer.root.findAllByType("button").find((b) => b.props.label === "Lưu thay đổi");
    expect(submitBtn?.props.disabled).toBe(false);

    await act(async () => {
      submitBtn?.props.onClick();
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: "Tiêu đề đã được hiệu chỉnh",
        description: "Switch core tầng 3 tắt nguồn đột ngột",
        reason: "Cập nhật lại theo email mới của khách hàng",
        requesterName: "Lê Văn B",
        requesterEmail: "levanb@ctin.vn",
      }),
      '"4"',
    );
    expect(onSuccess).toHaveBeenCalledWith("Đã cập nhật thông tin phiếu yêu cầu thành công.");
  });

  it("disables submit button when required reason is missing", () => {
    const renderer = create(
      React.createElement(TicketMetadataEditForm, {
        ticket,
        onBack: jest.fn(),
        onSubmit: jest.fn(),
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }),
    );

    const submitBtn = renderer.root.findAllByType("button").find((b) => b.props.label === "Lưu thay đổi");
    // Reason is empty initially -> button must be disabled
    expect(submitBtn?.props.disabled).toBe(true);
  });

  it("disables customer, project, device, and serial fields when ticket status is Assigned", () => {
    const assignedTicket: ITicket = {
      ...ticket,
      status: "Assigned",
    };

    const renderer = create(
      React.createElement(TicketMetadataEditForm, {
        ticket: assignedTicket,
        onBack: jest.fn(),
        onSubmit: jest.fn(),
        onSuccess: jest.fn(),
        onError: jest.fn(),
      }),
    );

    const dropdowns = renderer.root.findAll((node) => String(node.type) === "dropdown-field");
    const customerDropdown = dropdowns.find((d) => d.props["aria-label"] === "Khách hàng");
    const projectDropdown = dropdowns.find((d) => d.props["aria-label"] === "Dự án");
    const deviceDropdown = dropdowns.find((d) => d.props["aria-label"] === "Thiết bị");
    const textFields = renderer.root.findAll((node) => String(node.type) === "custom-text-field");
    const snField = textFields.find((f) => f.props.label === "Serial Number");

    expect(customerDropdown?.props.disabled).toBe(true);
    expect(projectDropdown?.props.disabled).toBe(true);
    expect(deviceDropdown?.props.disabled).toBe(true);
    expect(snField?.props.disabled).toBe(true);
  });
});
