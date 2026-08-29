import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ITicket } from "@features/tickets/models/ITicket";
import { useTicketTriageVM } from "@features/tickets/viewmodels/useTicketTriageVM";

describe("useTicketTriageVM SLA fallback", () => {
  it("selects the only SLA-covered Severity and resolves its SLA automatically", async () => {
    const resolveSlaConfiguration = jest.fn().mockResolvedValue({
      policyCode: "SLA-DEFAULT",
      policyRevisionLabel: "2.0",
      responseMinutes: 30,
    });
    let vm!: ReturnType<typeof useTicketTriageVM>;
    const ticket = {
      id: 9,
      supportProjectId: 44,
      status: "New",
    } as ITicket;
    const severities = [{ id: 3, code: "SVRT-03", label: "Nghiêm trọng" }];
    const Harness: React.FC = () => {
      vm = useTicketTriageVM({
        ticket,
        severities,
        resolveSlaConfiguration,
        onSubmitTriage: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(vm.values.severityId).toBe(3);
    expect(vm.values.severity).toBe("SVRT-03");
    expect(resolveSlaConfiguration).toHaveBeenCalledWith(44, 3);
    expect(vm.slaResolution?.policyCode).toBe("SLA-DEFAULT");
  });

  it("resolves the OutOfScope SLA without a Project and supplies its Severity", async () => {
    const resolveSlaConfiguration = jest.fn();
    const resolveOutOfScopeSla = jest.fn().mockResolvedValue({
      severityId: 15,
      policyCode: "Out of scope",
      policyRevisionLabel: "1.0",
      state: "OnTrack",
      responseMinutes: 60,
    });
    let vm!: ReturnType<typeof useTicketTriageVM>;
    const ticket = {
      id: 20,
      status: "New",
      scopeResolutionState: "OutOfScope",
      scopeStatus: "OutOfScope",
      severityId: undefined,
      ticketType: "Incident",
      priority: "P2",
    } as ITicket;
    const severities = [{ id: 15, code: "SVRT-15", label: "Mức độ 15" }];
    const Harness: React.FC = () => {
      vm = useTicketTriageVM({
        ticket,
        severities,
        resolveSlaConfiguration,
        resolveOutOfScopeSla,
        onSubmitTriage: jest.fn(),
      });
      return null;
    };

    create(<Harness />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(resolveOutOfScopeSla).toHaveBeenCalledTimes(1);
    expect(resolveSlaConfiguration).not.toHaveBeenCalled();
    expect(vm.values.severityId).toBe(15);
    expect(vm.values.severity).toBe("SVRT-15");
    expect(vm.slaResolution?.policyCode).toBe("Out of scope");
    expect(vm.slaCheckStatus).toBe("valid");
  });
});
