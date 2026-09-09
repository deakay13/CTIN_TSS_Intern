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
  it("preserves a valid proposed assignment across criteria refresh without preventing initial suggestions or ticket resets", () => {
    let vm: ReturnType<typeof useTicketAssignmentVM>;
    const freshTicket = { ...ticket, id: 201, assignedTeamId: undefined, assigneeEmail: undefined, participants: undefined };
    const teams = [{ value: "7", label: "Nhóm 7" }, { value: "8", label: "Nhóm 8" }];
    const members = [
      { userId: "agent@ctin.vn", userName: "Agent", teamId: 7, activeTicketCount: 0 },
      { userId: "support@ctin.vn", userName: "Support", teamId: 7, activeTicketCount: 0 },
      { userId: "other@ctin.vn", userName: "Other", teamId: 8, activeTicketCount: 0 },
    ];
    const onSubmit = jest.fn();
    const Harness: React.FC<{ region: string; teamId?: number; assignee?: string; currentTicket?: ITicket }> = ({ region, teamId, assignee, currentTicket }) => {
      vm = useTicketAssignmentVM({ ticket: currentTicket || freshTicket, availableTeams: teams, teamMembers: members,
        routingCriteriaKey: region, proposedTeamId: teamId, proposedAssigneeId: assignee, onSubmitAssignment: onSubmit });
      return null;
    };
    let renderer: ReturnType<typeof create>;
    act(() => { renderer = create(<Harness region="" />); });
    try {
      expect(vm!.values.assignedTeamId).toBe("");
      act(() => renderer!.update(<Harness region="Miền Bắc" teamId={7} assignee="agent@ctin.vn" />));
      expect(vm!.values).toMatchObject({ assignedTeamId: 7, primaryAssigneeId: "agent@ctin.vn" });
      act(() => vm!.updateField("collaboratorIds", ["support@ctin.vn"]));
      act(() => renderer!.update(<Harness region="Miền Nam" />));
      expect(vm!.values).toMatchObject({ assignedTeamId: 7, primaryAssigneeId: "agent@ctin.vn", collaboratorIds: ["support@ctin.vn"] });
      act(() => renderer!.update(<Harness region="Miền Nam" teamId={8} assignee="other@ctin.vn" />));
      expect(vm!.values).toMatchObject({ assignedTeamId: 7, primaryAssigneeId: "agent@ctin.vn", collaboratorIds: ["support@ctin.vn"] });
      act(() => renderer!.update(<Harness region="Miền Nam" teamId={8} assignee="other@ctin.vn" currentTicket={{ ...freshTicket, id: 202 }} />));
      expect(vm!.values).toMatchObject({ assignedTeamId: 8, primaryAssigneeId: "other@ctin.vn", collaboratorIds: [] });
    } finally {
      act(() => renderer!.unmount());
    }
  });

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

  it("auto-fills a new ADM recommendation when no assignment override exists", () => {
    let vm: ReturnType<typeof useTicketAssignmentVM> | undefined;
    const unassignedTicket: ITicket = { ...ticket, assignedTeamId: undefined, assigneeEmail: undefined, participants: undefined };
    const Harness: React.FC<{ proposedTeamId?: number; proposedAssigneeId?: string }> = (props) => {
      vm = useTicketAssignmentVM({
        ticket: unassignedTicket,
        availableTeams: [
          { value: "7", label: "Team 7" },
          { value: "8", label: "Team 8" },
        ],
        teamMembers: [],
        proposedTeamId: props.proposedTeamId,
        proposedAssigneeId: props.proposedAssigneeId,
        onSubmitAssignment: jest.fn(),
      });
      return null;
    };

    let renderer: ReturnType<typeof create>;
    act(() => { renderer = create(<Harness />); });
    expect(vm?.values.assignedTeamId).toBe("");

    act(() => { renderer.update(<Harness proposedTeamId={8} proposedAssigneeId="specialist@ctin.vn" />); });

    expect(vm?.values.assignedTeamId).toBe(8);
    expect(vm?.values.primaryAssigneeId).toBe("specialist@ctin.vn");
  });

  it("refills a fresh ADM recommendation after the routing scope is reset", () => {
    let vm: ReturnType<typeof useTicketAssignmentVM> | undefined;
    const Harness: React.FC<{ proposedTeamId?: number; proposedAssigneeId?: string }> = (props) => {
      vm = useTicketAssignmentVM({
        ticket,
        availableTeams: [
          { value: "7", label: "Team 7" },
          { value: "8", label: "Team 8" },
        ],
        teamMembers: [],
        proposedTeamId: props.proposedTeamId,
        proposedAssigneeId: props.proposedAssigneeId,
        onSubmitAssignment: jest.fn(),
      });
      return null;
    };

    let renderer: ReturnType<typeof create>;
    act(() => { renderer = create(<Harness proposedTeamId={7} proposedAssigneeId="old@ctin.vn" />); });
    expect(vm?.values.assignedTeamId).toBe(7);

    act(() => {
      vm?.resetAssignmentForRoutingChange();
      renderer.update(<Harness proposedTeamId={8} proposedAssigneeId="new@ctin.vn" />);
    });

    expect(vm?.values.assignedTeamId).toBe(8);
    expect(vm?.values.primaryAssigneeId).toBe("new@ctin.vn");
  });

  it("preserves the manager's manual team and assignee override when a recommendation changes", () => {
    let vm: ReturnType<typeof useTicketAssignmentVM> | undefined;
    const unassignedTicket: ITicket = { ...ticket, assignedTeamId: undefined, assigneeEmail: undefined, participants: undefined };
    const Harness: React.FC<{ proposedTeamId?: number; proposedAssigneeId?: string }> = (props) => {
      vm = useTicketAssignmentVM({
        ticket: unassignedTicket,
        availableTeams: [
          { value: "7", label: "Team 7" },
          { value: "8", label: "Team 8" },
          { value: "9", label: "Team 9" },
        ],
        teamMembers: [],
        proposedTeamId: props.proposedTeamId,
        proposedAssigneeId: props.proposedAssigneeId,
        onSubmitAssignment: jest.fn(),
      });
      return null;
    };

    let renderer: ReturnType<typeof create>;
    act(() => { renderer = create(<Harness proposedTeamId={7} proposedAssigneeId="recommended@ctin.vn" />); });
    act(() => {
      vm?.updateField("assignedTeamId", 9);
      vm?.updateField("primaryAssigneeId", "manager-choice@ctin.vn");
    });
    act(() => { renderer.update(<Harness proposedTeamId={8} proposedAssigneeId="new-recommendation@ctin.vn" />); });

    expect(vm?.values.assignedTeamId).toBe(9);
    expect(vm?.values.primaryAssigneeId).toBe("manager-choice@ctin.vn");
  });

  it("accepts the assignee email when the member identity is a numeric id", () => {
    let vm: ReturnType<typeof useTicketAssignmentVM> | undefined;
    const Harness: React.FC = () => {
      vm = useTicketAssignmentVM({
        ticket,
        availableTeams: [{ value: "7", label: "Team 7" }],
        teamMembers: [
          { userId: 501, userName: "Agent", userEmail: "agent@ctin.vn", teamId: 7, activeTicketCount: 0 },
          { userId: 502, userName: "Support", userEmail: "support@ctin.vn", teamId: 7, activeTicketCount: 0 },
        ],
        onSubmitAssignment: jest.fn(),
      });
      return null;
    };

    act(() => { create(<Harness />); });

    expect(vm?.isValidToSubmit).toBe(true);
    expect(vm?.availableCollaborators.map((member) => member.userEmail)).toEqual(["support@ctin.vn"]);
  });

  it("keeps other active Team members available as collaborators when they are not routing-eligible", () => {
    let vm: ReturnType<typeof useTicketAssignmentVM> | undefined;
    const Harness: React.FC = () => {
      vm = useTicketAssignmentVM({
        ticket,
        availableTeams: [{ value: "7", label: "Team 7" }],
        teamMembers: [
          { userId: "agent@ctin.vn", userName: "Agent", teamId: 7, activeTicketCount: 0 },
          { userId: "specialist@ctin.vn", userName: "Specialist", teamId: 7, activeTicketCount: 0 },
          { userId: "helper@ctin.vn", userName: "Helper", teamId: 7, activeTicketCount: 0 },
        ],
        routingEligibleMemberIdsByTeam: {
          "7": ["agent@ctin.vn", "specialist@ctin.vn"],
        },
        enforceRoutingEligibility: true,
        onSubmitAssignment: jest.fn(),
      });
      return null;
    };

    act(() => { create(<Harness />); });

    expect(vm?.filteredTeamMembers.map((member) => member.userId)).toEqual([
      "agent@ctin.vn",
      "specialist@ctin.vn",
    ]);
    expect(vm?.availableCollaborators.map((member) => member.userId)).toEqual([
      "specialist@ctin.vn",
      "helper@ctin.vn",
    ]);
  });
});
