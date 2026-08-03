import { act } from "react-test-renderer";

import type { ISupportAccess } from "@features/supportAccess";
import {
  type ISlaAdministrationDataSource,
  useSlaAdministrationVM,
} from "@features/supportSla";
import { MockSlaAdministrationDataSource } from "@features/supportMock";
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
    const dataSource = new MockSlaAdministrationDataSource();
    const hook = await renderHook(
      (props: { actor: ISupportAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: access("OperationsManager"), dataSource },
    );
    expect(hook.getResult().commandActor.role).toBe("SlaAdmin");
    expect(hook.getResult().canManageCatalog).toBe(true);

    await hook.rerender({ actor: access("RegionalLead"), dataSource });
    expect(hook.getResult().commandActor.role).toBe("TeamLead");

    await hook.rerender({ actor: access("L1"), dataSource });
    expect(hook.getResult().commandActor.role).toBe("SupportEngineer");
    expect(hook.getResult().canManageCatalog).toBe(false);
    hook.unmount();
  });

  it("keeps service authorization active when an engineer invokes an approval command", async () => {
    const dataSource = new MockSlaAdministrationDataSource();
    const hook = await renderHook(
      (props: { actor: ISupportAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: access("L1"), dataSource },
    );
    await act(async () => {
      await hook.getResult().requestPause("Waiting for customer evidence");
    });
    expect(hook.getResult().ticketSla.snapshot.activePause?.status).toBe("PendingApproval");

    await act(async () => {
      await hook.getResult().approvePause();
    });
    expect(hook.getResult().ticketSla.snapshot.activePause?.status).toBe("PendingApproval");
    expect(hook.getResult().error).toContain("not authorized");
    hook.unmount();
  });

  it("keeps catalog mutations protected for a non-admin actor", async () => {
    const dataSource = new MockSlaAdministrationDataSource();
    const hook = await renderHook(
      (props: { actor: ISupportAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: access("L1"), dataSource },
    );

    await act(async () => {
      await hook.getResult().archive(1);
    });

    expect(hook.getResult().policies[0].status).toBe("Published");
    expect(hook.getResult().error).toContain("not authorized to manage");
    hook.unmount();
  });

  it("evaluates an idempotent notification outbox and exposes delivery state", async () => {
    const dataSource = new MockSlaAdministrationDataSource();
    const hook = await renderHook(
      (props: { actor: ISupportAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: access("OperationsManager"), dataSource },
    );

    await act(async () => {
      await hook.getResult().evaluateNotifications();
      await hook.getResult().evaluateNotifications();
    });

    expect(hook.getResult().notificationLogs).toHaveLength(1);
    const key = hook.getResult().notificationLogs[0].idempotencyKey;
    await act(async () => {
      await hook.getResult().failNotification(key);
    });
    expect(hook.getResult().notificationLogs[0]).toEqual(expect.objectContaining({
      status: "Failed",
      retryCount: 1,
      lastError: "Notification delivery failed",
    }));
    hook.unmount();
  });
});
