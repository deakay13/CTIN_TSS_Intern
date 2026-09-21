import { act } from "react-test-renderer";

import {
  SLA_PERMISSION_ACTION_CODES,
  type ISlaAdministrationDataSource,
  type ISlaRuntimeAccess,
  useSlaAdministrationVM,
} from "@features/supportSla";
import MockSlaAdministrationDataSource from "@features/supportMock/MockSlaAdministrationDataSource";
import { flushPromises, renderHook } from "../../../helpers/renderHook";

const access = (...granted: string[]): ISlaRuntimeAccess => ({
  context: {
    userEmail: "sla-user@example.test",
    m365GroupIds: [],
    supportTeamKeys: [],
  },
  evaluations: {},
  can: (actionCode) => granted.indexOf(actionCode) >= 0,
});

const adminAccess = (): ISlaRuntimeAccess => access(
  SLA_PERMISSION_ACTION_CODES.view,
  SLA_PERMISSION_ACTION_CODES.catalogManage,
  SLA_PERMISSION_ACTION_CODES.pauseApprove,
  SLA_PERMISSION_ACTION_CODES.recalculate,
  SLA_PERMISSION_ACTION_CODES.notificationManage,
);

describe("useSlaAdministrationVM RBAC and version history", () => {
  it("waits for runtime access before loading administration data", async () => {
    const dataSource = new MockSlaAdministrationDataSource();
    const load = jest.spyOn(dataSource, "load");
    const hook = await renderHook(
      (props: { actor?: ISlaRuntimeAccess }) =>
        useSlaAdministrationVM(props.actor, dataSource),
      { actor: undefined },
    );

    expect(load).not.toHaveBeenCalled();

    await hook.rerender({ actor: access() });

    expect(load).not.toHaveBeenCalled();

    await hook.rerender({ actor: access(SLA_PERMISSION_ACTION_CODES.view) });

    expect(load).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it("maps effective SLA permissions to command roles", async () => {
    const dataSource = new MockSlaAdministrationDataSource();
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: adminAccess(), dataSource },
    );
    expect(hook.getResult().commandActor.role).toBe("SlaAdmin");
    expect(hook.getResult().canManageCatalog).toBe(true);

    await hook.rerender({
      actor: access(SLA_PERMISSION_ACTION_CODES.pauseApprove),
      dataSource,
    });
    expect(hook.getResult().commandActor.role).toBe("TeamLead");

    await hook.rerender({
      actor: access(SLA_PERMISSION_ACTION_CODES.view),
      dataSource,
    });
    expect(hook.getResult().commandActor.role).toBe("SupportEngineer");
    expect(hook.getResult().canManageCatalog).toBe(false);
    hook.unmount();
  });

  it("keeps catalog mutations protected for a read-only actor", async () => {
    const dataSource = new MockSlaAdministrationDataSource();
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      {
        actor: access(SLA_PERMISSION_ACTION_CODES.view),
        dataSource,
      },
    );

    await act(async () => {
      await hook.getResult().archive(1);
    });

    expect(hook.getResult().policies[0].status).toBe("Published");
    expect(hook.getResult().error).toContain("không có quyền quản lý");
    hook.unmount();
  });

  it("keeps project mappings visible for an actor with view-only access", async () => {
    const dataSource = Object.assign(new MockSlaAdministrationDataSource(), {
      getProjectOptions: async () => [{ id: 1, code: "1", name: "Project 1" }],
    });
    const isResourceAllowed = jest.fn((actionCode: string) =>
      actionCode === SLA_PERMISSION_ACTION_CODES.view);
    const readOnlyAccess = {
      ...access(SLA_PERMISSION_ACTION_CODES.view),
      isResourceAllowed,
    };
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: readOnlyAccess, dataSource },
    );
    await act(async () => {
      await flushPromises();
    });

    expect(isResourceAllowed).toHaveBeenCalledWith(
      SLA_PERMISSION_ACTION_CODES.view,
      expect.objectContaining({ projectKey: "1" }),
    );
    expect({
      mappings: hook.getResult().mappings.length,
      projects: hook.getResult().projects.length,
    }).toEqual({ mappings: 1, projects: 1 });
    expect(hook.getResult().canManageMapping).toBe(false);
    hook.unmount();
  });

  it("rechecks the mapping project scope before saving", async () => {
    const dataSource = new MockSlaAdministrationDataSource();
    const isResourceAllowed = jest.fn(() => true);
    const scopedAccess = {
      ...access(SLA_PERMISSION_ACTION_CODES.view, SLA_PERMISSION_ACTION_CODES.mappingManage),
      isResourceAllowed,
    };
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: scopedAccess, dataSource },
    );

    isResourceAllowed.mockReturnValue(false);
    await act(async () => {
      await hook.getResult().saveMapping(hook.getResult().mappings[0]);
    });

    expect(isResourceAllowed).toHaveBeenCalledWith(
      SLA_PERMISSION_ACTION_CODES.mappingManage,
      expect.objectContaining({ projectKey: "1" }),
    );
    expect(hook.getResult().error).toContain("scope");
    hook.unmount();
  });

  it("synchronizes visible project mappings and exposes the refreshed status", async () => {
    const dataSource = new MockSlaAdministrationDataSource(
      undefined,
      () => new Date("2026-08-27T00:00:00.000Z"),
    );
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      {
        actor: access(
          SLA_PERMISSION_ACTION_CODES.view,
          SLA_PERMISSION_ACTION_CODES.mappingManage,
        ),
        dataSource,
      },
    );
    await act(async () => {
      await flushPromises();
    });

    await act(async () => {
      await hook.getResult().synchronizeMappings();
    });

    expect(hook.getResult().mappings[0].effectiveTo).toBeUndefined();
    expect(hook.getResult().lastMappingSynchronization).toEqual(
      expect.objectContaining({ updated: 0, unchanged: 1, failed: 0 }),
    );
    expect(hook.getResult().mappingLinkProjections[0]).toEqual(
      expect.objectContaining({ status: "Active", timeZone: "UTC" }),
    );
    expect(hook.getResult().isSynchronizingMappings).toBe(false);
    hook.unmount();
  });

  it("lazy-loads SharePoint-style policy history into panel state", async () => {
    const dataSource = new MockSlaAdministrationDataSource();
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: access(SLA_PERMISSION_ACTION_CODES.view), dataSource },
    );

    await act(async () => {
      await hook.getResult().openPolicyHistory(hook.getResult().policies[0]);
    });

    expect(hook.getResult().policyHistory).toEqual(expect.objectContaining({
      isOpen: true,
      isLoading: false,
      errorMessage: null,
    }));
    expect(hook.getResult().policyHistory.versions[0].versionLabel).toBe("1.0");

    act(() => hook.getResult().closePolicyHistory());
    expect(hook.getResult().policyHistory.isOpen).toBe(false);
    hook.unmount();
  });

  it("evaluates an idempotent notification outbox and exposes delivery state", async () => {
    const dataSource = new MockSlaAdministrationDataSource(
      undefined,
      () => new Date("2026-07-30T00:00:00.000Z"),
    );
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: adminAccess(), dataSource },
    );

    await act(async () => {
      await hook.getResult().evaluateNotifications();
      await hook.getResult().evaluateNotifications();
    });

    expect(hook.getResult().notificationLogs).toHaveLength(1);
    expect(hook.getResult().notificationLogs[0]).toEqual(expect.objectContaining({
      status: "Pending",
      retryCount: 0,
    }));
    hook.unmount();
  });

  it("loads display identities for notification logs without changing delivery recipients", async () => {
    const resolveIdentities = jest.fn((emails: readonly string[]) => Promise.resolve(
      emails.map((email) => ({ email, displayName: email === "agent@example.test" ? "Nguyễn Văn Minh" : "Team lead" })),
    ));
    const dataSource = Object.assign(
      new MockSlaAdministrationDataSource(
        undefined,
        () => new Date("2026-07-30T00:00:00.000Z"),
      ),
      { resolveNotificationRecipientIdentities: resolveIdentities },
    );
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: adminAccess(), dataSource },
    );

    await act(async () => {
      await hook.getResult().evaluateNotifications();
    });

    expect(resolveIdentities).toHaveBeenCalledWith([
      "agent@example.test",
      "teamlead@example.test",
    ]);
    expect(hook.getResult().notificationRecipientIdentities["agent@example.test"]).toEqual({
      email: "agent@example.test",
      displayName: "Nguyễn Văn Minh",
    });
    expect(hook.getResult().notificationLogs[0].recipients).toEqual([
      "agent@example.test",
      "teamlead@example.test",
    ]);
    hook.unmount();
  });

  it("previews alerting Tickets and recipients without writing or dispatching", async () => {
    const dataSource = new MockSlaAdministrationDataSource(
      undefined,
      () => new Date("2026-07-30T00:00:00.000Z"),
    );
    const append = jest.spyOn(dataSource, "appendNotificationIfAbsent");
    const saveTicketSla = jest.spyOn(dataSource, "saveTicketSla");
    const dispatch = jest.spyOn(dataSource, "dispatchNotificationsByIds");
    const hook = await renderHook(
      (props: { actor: ISlaRuntimeAccess; dataSource: ISlaAdministrationDataSource }) =>
        useSlaAdministrationVM(props.actor, props.dataSource),
      { actor: adminAccess(), dataSource },
    );

    let preview!: Awaited<ReturnType<ReturnType<typeof hook.getResult>["previewNotifications"]>>;
    await act(async () => {
      preview = await hook.getResult().previewNotifications();
    });

    expect(preview).toEqual(expect.objectContaining({
      totalTickets: 1,
      evaluatedTickets: 1,
    }));
    expect(preview!.items[0]).toEqual(expect.objectContaining({
      ticketCode: "TSS-202607-1001",
      assignees: [{ email: "agent@example.test" }],
      recipients: ["agent@example.test", "teamlead@example.test"],
      recipientIdentities: [
        { email: "agent@example.test" },
        { email: "teamlead@example.test" },
      ],
      status: "New",
    }));
    expect(append).not.toHaveBeenCalled();
    expect(saveTicketSla).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    hook.unmount();
  });
});
