/**
 * @jest-environment jsdom
 */
import * as fs from "fs";
import * as path from "path";
import * as React from "react";
import { create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import type { ITicket } from "@features/tickets/models/ITicket";
import { DetailPage } from "@features/tickets/pages/detailPage/DetailPage";
import { useTicketDetailVM } from "@features/tickets/viewmodels/useTicketDetailVM";

jest.mock("@features/tickets/viewmodels/useTicketDetailVM");
const mockWorkflowProps: { current?: any } = {};
jest.mock("@features/tickets/components/TicketDetailSummary/TicketDetailSummary", () => ({
  TicketDetailSummary: ({ actions, children }: any) => <>{actions}{children}</>,
}));
jest.mock("@features/tickets/components/TicketTimeline/TicketTimeline", () => ({
  TicketTimeline: () => null,
}));
jest.mock("@features/tickets/components/TicketWorkflowActions/TicketWorkflowActions", () => ({
  TicketWorkflowActions: (props: any) => {
    mockWorkflowProps.current = props;
    return props.extraActions || null;
  },
}));

const ticket: ITicket = {
  id: 84,
  ticketNumber: "TKT-0084",
  source: "Email",
  status: "New",
  summary: "Không thể đăng nhập",
  requesterEmail: "khachhang@example.com",
};

describe("Ticket Detail neutral extension", () => {
  beforeEach(() => {
    (useTicketDetailVM as jest.Mock).mockReturnValue({
      isLoading: false,
      isRunningCommand: false,
      ticket,
      events: [],
      capabilities: {},
      reload: jest.fn(),
      runCommand: jest.fn((command: () => Promise<void>) => command()),
    });
  });

  it("renders an injected extension with the loaded Ticket", () => {
    const renderExtension = jest.fn(() => (
      <div data-testid="ticket-extension">Phần mở rộng</div>
    ));
    const renderer = create(
      <MemoryRouter>
        <DetailPage
          ticketId={84}
          dataSource={{} as never}
          renderExtension={renderExtension}
        />
      </MemoryRouter>,
    );

    expect(renderExtension).toHaveBeenCalledWith(ticket);
    expect(renderer.root.findByProps({ "data-testid": "ticket-extension" })).toBeDefined();
  });

  it("forwards the action extension into the Quick Actions slot", () => {
    const renderActionExtension = jest.fn(() => (
      <div data-testid="ticket-action-extension">Tạo RMA</div>
    ));
    const renderer = create(
      <MemoryRouter>
        <DetailPage
          ticketId={84}
          dataSource={{} as never}
          renderActionExtension={renderActionExtension}
          workflowActions={{} as never}
        />
      </MemoryRouter>,
    );

    expect(renderActionExtension).toHaveBeenCalledWith(ticket);
    expect(mockWorkflowProps.current?.extraActions).toBeDefined();
    expect(renderer.root.findByProps({ "data-testid": "ticket-action-extension" })).toBeDefined();
  });

  it("keeps TKT source independent from the INT feature", () => {
    const source = fs.readFileSync(path.resolve(
      process.cwd(),
      "src/features/tickets/pages/detailPage/DetailPage.tsx",
    ), "utf8");

    expect(source).not.toContain("@features/intakeRequest");
    expect(source).not.toContain("useSearchParams");
    expect(source).not.toContain("autoReplyFromIntake");
    expect(source).not.toContain("@features/assets");
    expect(source).not.toContain("RmaCaseOpenForm");
    expect(source).not.toContain("IRmaOpenActions");
    expect(source).not.toContain("rmaOpenActionFactory");

    const moduleSource = fs.readFileSync(path.resolve(
      process.cwd(),
      "src/webparts/tss/composition/modules/tktModule.tsx",
    ), "utf8");
    expect(moduleSource).toContain("TicketRmaExtension");
    expect(moduleSource).not.toContain("operationsRuntime.openRma");
    expect(moduleSource).not.toContain("rmaOpenActionFactory");
  });
});
