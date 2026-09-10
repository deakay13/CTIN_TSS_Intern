import SharePointSlaRecipientResolver from "@features/supportRuntime/modules/SharePointSlaRecipientResolver";

const employee = (id: string, email: string) => ({
  id,
  employeeId: id,
  upn: email,
  displayName: email,
  email,
  jobTitle: "",
  departmentId: "",
  departmentName: "",
  isTssAllocated: true,
  tssRole: "SupportAgent",
  status: "Active",
  createdDate: "2026-01-01",
  modifiedDate: "2026-01-01",
});

const ticket = {
  id: 101,
  ticketCode: "TSS-101",
  projectId: 7,
  severity: "Critical",
  status: "Assigned",
  assignedTeamId: 10,
  assignedTeamCode: "TEAM-A",
  primaryAssigneeEmail: "assignee@ctin.vn",
  createdAt: new Date("2026-08-24T00:00:00.000Z"),
} as const;

describe("SharePointSlaRecipientResolver", () => {
  it.each(['Miền Nam', undefined])('uses ticket region %s, never legacy team region for leadership', async (region) => {
    const assignments = { getAllAssignments: jest.fn().mockResolvedValue(
      ['North', 'South'].map((key, id) => ({
        id, principalKey: `${key}@ctin.vn`, principalType: 'User', isActive: true,
        permissionSetCode: 'REP_LEADERSHIP_VIEWER',
        dataScopeJson: JSON.stringify({ scopeType: 'Region', keys: [key] }),
      })),
    ) };
    const teams = { getTeamByCode: jest.fn().mockResolvedValue({ region: 'Miền Bắc' }) };
    const resolver = new SharePointSlaRecipientResolver(assignments as never, teams as never,
      { getAll: jest.fn().mockResolvedValue([employee('north', 'North@ctin.vn'), employee('south', 'South@ctin.vn')]) } as never);
    const result = await resolver.resolve({ ...ticket, region }, ['Leadership']);
    expect(result.targets.Leadership).toEqual(region ? ['south@ctin.vn'] : []);
    expect(teams.getTeamByCode).not.toHaveBeenCalled();
  });
  it("resolves assignee, the active primary leader of the assigned Team, and scoped leadership", async () => {
    const assignments = {
      getAllAssignments: jest.fn().mockResolvedValue([
        {
          id: 1,
          principalKey: "director@ctin.vn",
          principalType: "User",
          permissionSetId: 9,
          permissionSetCode: "REP_LEADERSHIP_VIEWER",
          dataScopeJson: JSON.stringify({ scopeType: "Team", keys: ["10"] }),
          isActive: true,
        },
        {
          id: 2,
          principalKey: "outsider@ctin.vn",
          principalType: "User",
          permissionSetId: 9,
          permissionSetCode: "REP_LEADERSHIP_VIEWER",
          dataScopeJson: JSON.stringify({ scopeType: "Team", keys: ["20"] }),
          isActive: true,
        },
      ]),
    };
    const teams = {
      getTeamMembers: jest.fn().mockResolvedValue([
        { id: "1", teamId: "10", employeeId: "lead-a", roleInTeam: "PrimaryLeader", status: "Active", joinedDate: "2026-01-01" },
        { id: "2", teamId: "10", employeeId: "backup-a", roleInTeam: "Backup", status: "Active", joinedDate: "2026-01-01" },
      ]),
      getTeamByCode: jest.fn(),
    };
    const employees = {
      getAll: jest.fn().mockResolvedValue([
        employee("lead-a", "lead-a@ctin.vn"),
        employee("backup-a", "backup-a@ctin.vn"),
        employee("director", "director@ctin.vn"),
        employee("outsider", "outsider@ctin.vn"),
      ]),
    };
    const resolver = new SharePointSlaRecipientResolver(assignments as never, teams as never, employees as never);

    const result = await resolver.resolve(ticket, ["Assignee", "TeamLead", "Leadership"]);

    expect(result.targets).toEqual({
      Assignee: ["assignee@ctin.vn"],
      TeamLead: ["lead-a@ctin.vn"],
      Leadership: ["director@ctin.vn"],
    });
    expect(teams.getTeamMembers).toHaveBeenCalledWith("10");
  });

  it("resolves TicketCreator directly from the SharePoint Created By email", async () => {
    const resolver = new SharePointSlaRecipientResolver(
      { getAllAssignments: jest.fn().mockResolvedValue([]) } as never,
      { getTeamMembers: jest.fn() } as never,
      { getAll: jest.fn().mockResolvedValue([]) } as never,
    );

    const result = await resolver.resolve({
      ...ticket,
      createdByEmail: "Creator@ctin.vn",
    }, ["TicketCreator"]);

    expect(result.targets.TicketCreator).toEqual(["creator@ctin.vn"]);
  });

  it("falls back to active Backup when the assigned Team has no active PrimaryLeader", async () => {
    const resolver = new SharePointSlaRecipientResolver(
      { getAllAssignments: jest.fn().mockResolvedValue([]) } as never,
      {
        getTeamMembers: jest.fn().mockResolvedValue([
          { id: "1", teamId: "10", employeeId: "lead-a", roleInTeam: "PrimaryLeader", status: "Inactive", joinedDate: "2026-01-01" },
          { id: "2", teamId: "10", employeeId: "backup-a", roleInTeam: "Backup", status: "Active", joinedDate: "2026-01-01" },
        ]),
      } as never,
      { getAll: jest.fn().mockResolvedValue([employee("backup-a", "backup-a@ctin.vn")]) } as never,
    );

    const result = await resolver.resolve(ticket, ["TeamLead"]);

    expect(result.targets.TeamLead).toEqual(["backup-a@ctin.vn"]);
  });
});
