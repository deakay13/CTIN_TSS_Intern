import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ITicket } from "@features/tickets";
import { TicketIntakePage } from "@features/tickets/pages/intakePage/TicketIntakePage";

const createdTicket: ITicket = {
  id: 8,
  ticketNumber: "TSS-0008",
  source: "Portal",
  status: "New",
  region: "North",
  summary: "Không truy cập được ứng dụng",
  requesterEmail: "requester@ctin.vn",
  severity: "Medium",
};

describe("TicketIntakePage", () => {
  it("submits TicketForm values through the injected datasource and exposes the created ticket", async () => {
    const createTicket = jest.fn().mockResolvedValue(createdTicket);
    const onCreated = jest.fn();
    const renderer = create(
      React.createElement(TicketIntakePage, {
        dataSource: { createTicket },
        initialValues: {
          summary: "Không truy cập được ứng dụng",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          severity: "Medium",
          supportProjectId: undefined,
        },
        supportProjects: [
          { id: 10, label: "DV-01 · Khách hàng A" },
          { id: 11, label: "DV-02 · Khách hàng B" },
        ],
        onCreated,
      }),
    );

    await act(async () => {
      renderer.root.findByProps({ "aria-label": "Dự án hỗ trợ" }).props.onChange({ target: { value: "11" } });
    });

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    expect(createTicket).toHaveBeenCalledWith({
      summary: "Không truy cập được ứng dụng",
      requesterEmail: "requester@ctin.vn",
      source: "Portal",
      severity: "Medium",
      supportProjectId: 11,
    });
    expect(onCreated).toHaveBeenCalledWith(createdTicket);
  });

  it("renders the datasource error without navigating away from the form", async () => {
    const renderer = create(
      React.createElement(TicketIntakePage, {
        dataSource: { createTicket: jest.fn().mockRejectedValue(new Error("Không thể tạo yêu cầu")) },
        initialValues: {
          summary: "Lỗi xác thực",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          severity: "High",
          supportProjectId: undefined,
        },
        supportProjects: [],
        onCreated: jest.fn(),
      }),
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    expect(renderer.root.findByProps({ role: "alert" }).children).toContain("Không thể tạo yêu cầu");
    expect(renderer.root.findByType("form")).toBeDefined();
  });
});
