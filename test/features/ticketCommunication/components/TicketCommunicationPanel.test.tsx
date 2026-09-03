/** @jest-environment jsdom */
import * as fs from "fs";
import * as path from "path";
import * as React from "react";
import { act, create } from "react-test-renderer";
import { MessageBar, Pivot } from "@fluentui/react";

import { TicketCommunicationPanel } from "@features/ticketCommunication/components/TicketCommunicationPanel";
import type { ITicketCommunicationUiRuntime } from "@features/ticketCommunication/contracts/TicketCommunicationUiRuntime";

const runtime = (state: "Available" | "Forbidden" | "Unavailable"): ITicketCommunicationUiRuntime => ({
  actorEmail: "agent@ctin.vn",
  loadOverview: jest.fn().mockResolvedValue({
    state, vendorThreads: [], vendorProfiles: [], canOpenCustomer: true, canOpenVendor: false,
    canSendCustomer: true, canSendVendor: false, reason: state === "Available" ? undefined : "Không sẵn sàng",
  }),
  loadMessages: jest.fn().mockResolvedValue([]),
  openCustomer: jest.fn(), openVendor: jest.fn(), send: jest.fn(), retry: jest.fn(), markRead: jest.fn(),
});

describe("TicketCommunicationPanel", () => {
  it("renders independent Customer and Vendor tabs when access is available", async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(<TicketCommunicationPanel ticketId={1} requesterEmail="customer@example.com" runtime={runtime("Available")} />); });
    const pivot = renderer!.root.findByType(Pivot);
    expect(pivot.props.selectedKey).toBe("Customer");
    expect(React.Children.toArray(pivot.props.children).map((item: any) => item.props.itemKey)).toEqual(["Customer", "Vendor"]);
  });

  it.each(["Forbidden", "Unavailable"] as const)("renders an explicit %s state without message metadata", async (state) => {
    let renderer: ReturnType<typeof create>;
    await act(async () => { renderer = create(<TicketCommunicationPanel ticketId={1} runtime={runtime(state)} />); });
    expect(renderer!.root.findByType(MessageBar).props.children)
      .toMatch(state === "Forbidden" ? /không có quyền/i : /Không sẵn sàng/);
  });

  it("declares mobile, tablet and desktop layout checkpoints", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "src/features/ticketCommunication/styles/TicketCommunication.module.scss"), "utf8");
    expect(css).toContain("@media (max-width: 768px)");
    expect(css).toContain("@media (max-width: 1024px)");
    expect(css).toMatch(/grid-template-columns:[^;]+;/);
  });
});
