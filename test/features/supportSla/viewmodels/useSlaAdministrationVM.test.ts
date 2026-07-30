import { act } from "react-test-renderer";

import type { ISupportAccess } from "@features/supportAccess";
import { useSlaAdministrationVM } from "@features/supportSla";
import { renderHook } from "../../../helpers/renderHook";

const access = (role: ISupportAccess["roles"][number]): ISupportAccess => ({
  email: `${role.toLowerCase()}@example.test`,
  displayName: role,
  isActive: true,
  roles: [role],
  permittedRegions: ["North"],
  permittedSupportProjectIds: [1],
  skillIds: [],
});

describe("useSlaAdministrationVM Phase 05 RBAC", () => {
  it("maps existing access roles to the SLA command roles", async () => {
    const hook = await renderHook(
      ({ actor }: { actor: ISupportAccess }) => useSlaAdministrationVM(actor),
      { actor: access("OperationsManager") },
    );
    expect(hook.getResult().commandActor.role).toBe("SlaAdmin");

    await hook.rerender({ actor: access("RegionalLead") });
    expect(hook.getResult().commandActor.role).toBe("TeamLead");

    await hook.rerender({ actor: access("L1") });
    expect(hook.getResult().commandActor.role).toBe("SupportEngineer");
    hook.unmount();
  });

  it("keeps service authorization active when an engineer invokes an approval command", async () => {
    const hook = await renderHook(
      ({ actor }: { actor: ISupportAccess }) => useSlaAdministrationVM(actor),
      { actor: access("L1") },
    );
    act(() => { hook.getResult().requestPause("Waiting for customer evidence"); });
    expect(hook.getResult().ticketSla.snapshot.activePause?.status).toBe("PendingApproval");

    act(() => { hook.getResult().approvePause(); });
    expect(hook.getResult().ticketSla.snapshot.activePause?.status).toBe("PendingApproval");
    expect(hook.getResult().error).toContain("not authorized");
    hook.unmount();
  });
});
