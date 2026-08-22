import * as React from "react";
import { act, create } from "react-test-renderer";
import { useTicketFormVM } from "@features/tickets/viewmodels/useTicketFormVM";
import type { ITicketRoutingRecommendation } from "@features/tickets/contracts/ITicketDependencyGateways";

const customers = [{ id: 1, code: "CUST-01", label: "Customer 01" }];
const projects = [{ id: 10, customerId: 1, code: "PRJ-01", label: "Project 01", isActive: true }];
const severities = [
  { id: 1, code: "LOW", label: "Low" },
  { id: 2, code: "HIGH", label: "High" },
];

const recommendation = (teamId: number): ITicketRoutingRecommendation => ({
  suggestedTeam: {
    teamId,
    teamCode: `TEAM-${teamId}`,
    teamName: `Team ${teamId}`,
    totalScore: teamId * 10,
    highestPriority: teamId,
    matchReasons: [`reason-${teamId}`],
  },
  rankedTeams: [],
  isConflict: false,
  requiresManualDispatch: false,
});

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((onResolve) => { resolve = onResolve; });
  return { promise, resolve };
};

const validInitialValues = {
  summary: "Issue",
  description: "Description",
  requesterEmail: "user@ctin.vn",
  source: "Portal" as const,
  ticketType: "Incident",
  customerId: 1,
  supportProjectId: 10,
  severityId: 1,
  priority: "P2",
  serial: "",
};

describe("useTicketFormVM routing preview", () => {
  it("keeps ticket Severity when the Project changes and resolves SLA again", async () => {
    const resolveSlaConfiguration = jest.fn(async (projectId: number) => ({
      state: "NotConfigured",
      policyCode: undefined,
      policyRevisionLabel: undefined,
      responseMinutes: projectId,
    }));
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: [...projects, { id: 11, customerId: 1, code: "PRJ-02", label: "Project 02", isActive: true }],
        severityOptions: severities,
        resolveSlaConfiguration,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    act(() => vm.handleScopeChange("supportProjectId", 11));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(vm.values.severityId).toBe(1);
    expect(resolveSlaConfiguration).toHaveBeenLastCalledWith(11, 1);
  });

  it("allows Create confirmation when SLA is NotConfigured", async () => {
    const resolveSlaConfiguration = async () => ({ state: "NotConfigured" });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    act(() => vm.initiateSubmit());

    expect(vm.resolution.slaNotConfigured).toBe(true);
    expect(vm.isConfirmDialogOpen).toBe(true);
  });

  it("ignores a stale ADM response after the user changes classification", async () => {
    const low = deferred<ITicketRoutingRecommendation>();
    const high = deferred<ITicketRoutingRecommendation>();
    const resolveRoutingRecommendation = jest.fn((context: { severity?: string }) =>
      context.severity === "LOW" ? low.promise : high.promise);
    const resolveSlaConfiguration = async (_projectId: number, severityId: number) => ({
      policyCode: `SLA-${severityId}`,
      policyRevisionLabel: "1.0",
      responseMinutes: 60,
    });
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(resolveRoutingRecommendation).toHaveBeenCalledWith(expect.objectContaining({ severity: "LOW", slaKey: "SLA-1" }));

    await act(async () => { vm.updateField("severityId", 2); await Promise.resolve(); await Promise.resolve(); });
    expect(resolveRoutingRecommendation).toHaveBeenCalledWith(expect.objectContaining({ severity: "HIGH", slaKey: "SLA-2" }));

    await act(async () => { high.resolve(recommendation(2)); await high.promise; });
    expect(vm.resolution.routingRecommendation?.suggestedTeam?.teamId).toBe(2);
    await act(async () => { low.resolve(recommendation(1)); await low.promise; });
    expect(vm.resolution.routingRecommendation?.suggestedTeam?.teamId).toBe(2);
  });

  it("allows Create confirmation when ADM preview is unavailable", async () => {
    const onSubmit = jest.fn();
    const resolveSlaConfiguration = async () => ({
      policyCode: "SLA-1",
      policyRevisionLabel: "1.0",
      responseMinutes: 60,
    });
    const resolveRoutingRecommendation = async (): Promise<ITicketRoutingRecommendation> => { throw new Error("ADM unavailable"); };
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        severityOptions: severities,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit,
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(vm.resolution.routingError).toContain("ADM");
    act(() => vm.initiateSubmit());
    expect(vm.isConfirmDialogOpen).toBe(true);
    await act(async () => { await vm.confirmAndSubmit(); });
    expect(onSubmit).toHaveBeenCalledWith(expect.not.objectContaining({ assignedTeamId: expect.anything() }));
  });
});
