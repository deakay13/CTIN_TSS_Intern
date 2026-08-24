import * as React from "react";
import { act, create } from "react-test-renderer";
import { useTicketFormVM } from "@features/tickets/viewmodels/useTicketFormVM";

const customers = [{ id: 1, code: "CUST-01", label: "Customer 01" }];
const projects = [
  { id: 10, customerId: 1, code: "PRJ-01", label: "Project 01", isActive: true },
  { id: 11, customerId: 1, code: "PRJ-02", label: "Project 02", isActive: true },
];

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

describe("useTicketFormVM create intake", () => {
  it("clears classification values supplied by an upstream intake source", () => {
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);

    expect(vm.values).toEqual(expect.objectContaining({
      severityId: undefined,
      severity: undefined,
      priority: undefined,
      ticketType: "",
    }));
  });

  it("opens confirmation without resolving SLA or routing", () => {
    const resolveSlaConfiguration = jest.fn();
    const resolveRoutingRecommendation = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        resolveSlaConfiguration,
        resolveRoutingRecommendation,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    act(() => vm.initiateSubmit());

    expect(vm.isConfirmDialogOpen).toBe(true);
    expect(resolveSlaConfiguration).not.toHaveBeenCalled();
    expect(resolveRoutingRecommendation).not.toHaveBeenCalled();
  });

  it("submits intake and scope data without classification", async () => {
    const onSubmit = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        onSubmit,
      });
      return null;
    };

    create(<Harness />);
    await act(async () => { await vm.confirmAndSubmit(); });

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      customerId: 1,
      supportProjectId: 10,
      severityId: undefined,
      priority: undefined,
      ticketType: "",
    }));
  });

  it("keeps scope cascading when Project changes without starting SLA resolution", () => {
    const resolveSlaConfiguration = jest.fn();
    let vm!: ReturnType<typeof useTicketFormVM>;
    const Harness: React.FC = () => {
      vm = useTicketFormVM({
        initialValues: validInitialValues,
        supportCustomers: customers,
        supportProjects: projects,
        resolveSlaConfiguration,
        onSubmit: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    act(() => vm.handleScopeChange("supportProjectId", 11));

    expect(vm.values.supportProjectId).toBe(11);
    expect(vm.values.projectId).toBe(11);
    expect(vm.values.customerId).toBe(1);
    expect(resolveSlaConfiguration).not.toHaveBeenCalled();
  });
});
