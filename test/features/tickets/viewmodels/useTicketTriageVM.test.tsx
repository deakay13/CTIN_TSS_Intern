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
});
