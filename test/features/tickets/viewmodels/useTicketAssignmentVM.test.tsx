import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ITicket } from "@features/tickets/models/ITicket";
import { useTicketAssignmentVM } from "@features/tickets/viewmodels/useTicketAssignmentVM";

const ticket: ITicket = {
  id: 101,
  ticketNumber: "TSS-202608-0101",
  source: "Portal",
  status: "Assigned",
  summary: "Kiểm tra participant",
  requesterEmail: "requester@ctin.vn",
  assignedTeamId: 7,
  assigneeEmail: "agent@ctin.vn",
  participants: [
    { id: 1, email: "agent@ctin.vn", role: "Assignee", isActive: true },
    { id: 2, email: "support@ctin.vn", role: "Collaborator", isActive: true },
    { id: 3, email: "old@ctin.vn", role: "Collaborator", isActive: false },
  ],
};

describe("useTicketAssignmentVM", () => {
  it("loads active collaborators and clears them when the assigned Team changes", () => {
    let vm: ReturnType<typeof useTicketAssignmentVM> | undefined;
    const Harness: React.FC = () => {
      vm = useTicketAssignmentVM({
        ticket,
        availableTeams: [
          { value: "7", label: "Team 7" },
          { value: "8", label: "Team 8" },
        ],
        teamMembers: [
          { userId: "agent@ctin.vn", userName: "Agent", teamId: 7, activeTicketCount: 0 },
          { userId: "support@ctin.vn", userName: "Support", teamId: 7, activeTicketCount: 0 },
        ],
        onSubmitAssignment: jest.fn(),
      });
      return null;
    };

    act(() => { create(<Harness />); });
    expect(vm?.values.collaboratorIds).toEqual(["support@ctin.vn"]);

    act(() => vm?.updateField("assignedTeamId", 8));

    expect(vm?.values.collaboratorIds).toEqual([]);
    expect(vm?.values.primaryAssigneeId).toBe("");
  });

  it("reloads collaborators when refreshed participant data arrives", () => {
    let vm: ReturnType<typeof useTicketAssignmentVM> | undefined;
    const Harness: React.FC<{ currentTicket: ITicket }> = ({ currentTicket }) => {
      vm = useTicketAssignmentVM({
        ticket: currentTicket,
        availableTeams: [{ value: "7", label: "Team 7" }],
        teamMembers: [
          { userId: "agent@ctin.vn", userName: "Agent", teamId: 7, activeTicketCount: 0 },
          { userId: "support@ctin.vn", userName: "Support", teamId: 7, activeTicketCount: 0 },
          { userId: "support2@ctin.vn", userName: "Support 2", teamId: 7, activeTicketCount: 0 },
        ],
        onSubmitAssignment: jest.fn(),
      });
      return null;
    };

    let renderer: ReturnType<typeof create>;
    act(() => { renderer = create(<Harness currentTicket={{ ...ticket, participants: undefined }} />); });
    expect(vm?.values.collaboratorIds).toEqual([]);

    act(() => {
      renderer.update(<Harness currentTicket={{
        ...ticket,
        participants: [
          { id: 1, email: "agent@ctin.vn", role: "Assignee", isActive: true },
          { id: 4, email: "support2@ctin.vn", role: "Collaborator", isActive: true },
        ],
      }} />);
    });

    expect(vm?.values.collaboratorIds).toEqual(["support2@ctin.vn"]);
  });
});
