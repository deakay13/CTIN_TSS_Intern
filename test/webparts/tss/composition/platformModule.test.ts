import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as React from "react";
import { PLATFORM_ROUTE_MODULE } from "@core/config/tssRoutes/modules/platformRoutes";
import { renderHook } from "../../../helpers/renderHook";

const createReportServices = jest.fn((_context: WebPartContext) => ({
  dashboard: { load: jest.fn() },
  rebuild: { rebuild: jest.fn() },
  query: { createDefaultQuery: jest.fn() },
  filterOptions: { load: jest.fn(), resolve: jest.fn() },
  phase2: { marker: "phase2" }, phase3: { marker: "phase3" },
}));

jest.mock("@features/reporting", () => ({
  createReportServices: (context: WebPartContext) => createReportServices(context),
  REPORT_PERMISSION_ACTION_CODES: { view: "report.view" },
  ReportDashboardPage: () => null,
}));

jest.mock("@features/onCall", () => ({ OnCallPage: () => null }));
jest.mock("@features/intakeRequest", () => ({ IntakeRoutePage: () => null }));
jest.mock("@features/tickets/pages/listPage/ListPage", () => ({ ListPage: () => null }));
jest.mock("@features/tickets/pages/detailPage/TicketDetailRoutePage", () => ({
  TicketDetailRoutePage: () => null,
}));
jest.mock("@features/tickets/pages/createPage/TicketCreateRoutePage", () => ({
  TicketCreateRoutePage: () => null,
}));

import { OnCallPage } from "@features/onCall";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { TicketCreateRoutePage } from "@features/tickets/pages/createPage/TicketCreateRoutePage";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { ReportDashboardRoute, usePlatformPageModule } from "../../../../src/webparts/tss/composition/modules/platformModule";

describe("usePlatformPageModule", () => {
  const createFixture = () => {
    const scopedTicketDataSource = { marker: "scoped-ticket-data-source" };
    const ticketQueueAdapter = { marker: "ticket-queue-adapter" };
    const ticketCreateAdapter = { marker: "ticket-create-adapter" };
    const ticketDetailAdapter = { marker: "ticket-detail-adapter" };
    const ticketDataSource = {
      forAccess: jest.fn(() => scopedTicketDataSource),
    };
    const ticketIntakeDataSource = { marker: "ticket-intake-data-source" };
    const onCallRotations = [{ id: 7, name: "Ca trực miền Bắc" }];
    const saveOnCallRotation = jest.fn();
    const access = { scope: { all: true } };
    const runtime = {
      adm: { access },
      mdm: {
        assets: [],
        supportCategories: [],
        supportProjects: [],
      },
      sla: { slaPolicies: [] },
      platform: {
        operationsDashboardDataSource: { load: jest.fn() },
        operationsRuntime: {
          onCallRotations,
          saveOnCallRotation,
          openRma: jest.fn(),
        },
        ticketCommands: {},
        ticketDataSource,
        ticketIntakeDataSource,
        ticketQueueAdapter,
        ticketCreateAdapter,
        ticketDetailAdapter,
      },
    } as any;

    return {
      runtime,
      access,
      ticketDataSource,
      scopedTicketDataSource,
      ticketIntakeDataSource,
      ticketQueueAdapter,
      ticketCreateAdapter,
      ticketDetailAdapter,
      onCallRotations,
      saveOnCallRotation,
    };
  };

  beforeEach(() => {
    createReportServices.mockClear();
  });

  it("composes the root REP route without legacy dashboard data while preserving non-REP wiring", async () => {
    const context = { marker: "exact-context" } as unknown as WebPartContext;
    const currentUser = { email: "reporter@ctin.vn", displayName: "Nguyễn Văn A" } as any;
    const fixture = createFixture();

    const hook = await renderHook(
      (props: { context: WebPartContext }) =>
        usePlatformPageModule(props.context, currentUser, fixture.runtime),
      { context },
    );
    const module = hook.getResult();

    expect(createReportServices).not.toHaveBeenCalled();
    expect(PLATFORM_ROUTE_MODULE.routes.filter((route) => route.path === "/")).toHaveLength(1);
    expect(PLATFORM_ROUTE_MODULE.routes.find((route) => route.key === "dashboard")?.path).toBe("/");
    expect(PLATFORM_ROUTE_MODULE.routes.find((route) => route.key === "onCall")?.showInNavigation).toBe(false);
    expect((module.pages.dashboard as React.ReactElement).type).toBe(ReportDashboardRoute);
    expect((module.pages.dashboard as React.ReactElement).props).toEqual({
      context,
      currentUser,
    });
    expect((module.pages.tickets as React.ReactElement).type).toBe(ListPage);
    expect((module.pages.tickets as React.ReactElement).props.dataSource).toBe(fixture.ticketQueueAdapter);

    const intake = module.pages.ticketIntake as React.ReactElement;
    expect(intake.type).toBe(TicketCreateRoutePage);
    expect(intake.props.dataSource).toBe(fixture.ticketCreateAdapter);
    expect(intake.props.initialValues.requesterEmail).toBe(currentUser.email);

    const detail = module.pages.ticketDetail as React.ReactElement;
    expect(detail.type).toBe(TicketDetailRoutePage);
    expect(detail.props.dataSource).toBe(fixture.ticketDetailAdapter);
    expect(detail.props.workflowActionFactory).toEqual(expect.any(Function));
    expect(detail.props.rmaOpenActionFactory).toEqual(expect.any(Function));

    const onCall = module.pages.onCall as React.ReactElement;
    expect(onCall.type).toBe(OnCallPage);
    expect(onCall.props.rotations).toBe(fixture.onCallRotations);
    expect(onCall.props.onSaveRotation).toBe(fixture.saveOnCallRotation);

    hook.unmount();
  });

  it("keeps report authorization isolated from unrelated ADM runtime changes", async () => {
    const firstContext = { marker: "first-context" } as unknown as WebPartContext;
    const secondContext = { marker: "second-context" } as unknown as WebPartContext;
    const currentUser = {
      email: "reporter@ctin.vn", displayName: "Nguyễn Văn A", loginName: "reporter@ctin.vn",
    } as any;
    const fixture = createFixture();

    const hook = await renderHook(
      (props: { context: WebPartContext; currentUser: typeof currentUser; runtime: typeof fixture.runtime }) =>
        usePlatformPageModule(props.context, props.currentUser, props.runtime),
      { context: firstContext, currentUser, runtime: fixture.runtime },
    );
    const firstDashboard = hook.getResult().pages.dashboard as React.ReactElement;

    const sameEmailUser = { ...currentUser, displayName: "Nguyễn Văn B" };
    const changedAdmRuntime = {
      ...fixture.runtime,
      adm: { access: { scope: { all: false }, roles: ["UnrelatedAdmRole"] } },
    } as typeof fixture.runtime;
    await hook.rerender({
      context: firstContext, currentUser: sameEmailUser, runtime: changedAdmRuntime,
    });
    const sameContextDashboard = hook.getResult().pages.dashboard as React.ReactElement;

    expect(createReportServices).not.toHaveBeenCalled();
    expect(sameContextDashboard.props.currentUser.email).toBe(currentUser.email);

    await hook.rerender({
      context: secondContext, currentUser: sameEmailUser, runtime: changedAdmRuntime,
    });
    const changedContextDashboard = hook.getResult().pages.dashboard as React.ReactElement;

    expect(createReportServices).not.toHaveBeenCalled();
    expect(changedContextDashboard.props.context).toBe(secondContext);

    const changedEmailUser = { ...sameEmailUser, email: "second.reporter@ctin.vn" };
    await hook.rerender({
      context: secondContext, currentUser: changedEmailUser, runtime: changedAdmRuntime,
    });
    const changedEmailDashboard = hook.getResult().pages.dashboard as React.ReactElement;
    expect(createReportServices).not.toHaveBeenCalled();
    expect(changedEmailDashboard.props.currentUser.email).toBe(changedEmailUser.email);
    expect(firstDashboard.props.context).toBe(firstContext);

    hook.unmount();
  });

  it("defers blank-principal denial to the report route before any report service is created", async () => {
    const context = { marker: "blank-user-context" } as unknown as WebPartContext;
    const currentUser = { email: "   ", displayName: "Người dùng chưa xác định" } as any;
    const fixture = createFixture();
    const hook = await renderHook(
      (props: { context: WebPartContext }) => usePlatformPageModule(props.context, currentUser, fixture.runtime),
      { context },
    );
    const dashboard = hook.getResult().pages.dashboard as React.ReactElement;
    expect(dashboard.type).toBe(ReportDashboardRoute);
    expect(dashboard.props.currentUser.email).toBe("   ");
    expect(createReportServices).not.toHaveBeenCalled();
    hook.unmount();
  });
});
