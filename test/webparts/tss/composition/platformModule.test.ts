import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as React from "react";
import { PLATFORM_ROUTE_MODULE } from "@core/config/tssRoutes/modules/platformRoutes";
import { renderHook } from "../../../helpers/renderHook";

const createUnavailableReportRuntimeAccess = jest.fn((email: string) => {
  const principalEmail = email.trim().toLowerCase();
  if (!principalEmail) throw new Error("SAVED_VIEW_REQUEST_INVALID");
  return {
    savedViews: { principalEmail, canShare: false, visibleSharedScopes: [] },
    maximumSynchronousRows: undefined,
    assertExportAllowed: jest.fn().mockRejectedValue(new Error("REPORT_EXPORT_PERMISSION_UNAVAILABLE")),
  };
});
const createReportServices = jest.fn((
  _context: WebPartContext,
  runtimeAccess?: ReturnType<typeof createUnavailableReportRuntimeAccess>,
) => ({
  dashboard: { load: jest.fn() },
  rebuild: { rebuild: jest.fn() },
  query: { createDefaultQuery: jest.fn() },
  filterOptions: { load: jest.fn(), resolve: jest.fn() },
  ...(runtimeAccess ? { phase2: { marker: "phase2" }, phase3: { marker: "phase3" } } : {}),
}));

jest.mock("@features/reporting", () => ({
  createReportServices: (
    context: WebPartContext,
    runtimeAccess?: ReturnType<typeof createUnavailableReportRuntimeAccess>,
  ) => createReportServices(context, runtimeAccess),
  createUnavailableReportRuntimeAccess: (email: string) => createUnavailableReportRuntimeAccess(email),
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

import { ReportDashboardPage } from "@features/reporting";
import { OnCallPage } from "@features/onCall";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { TicketCreateRoutePage } from "@features/tickets/pages/createPage/TicketCreateRoutePage";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { usePlatformPageModule } from "../../../../src/webparts/tss/composition/modules/platformModule";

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
    createUnavailableReportRuntimeAccess.mockClear();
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

    expect(createReportServices).toHaveBeenCalledTimes(1);
    const reportAccess = createUnavailableReportRuntimeAccess.mock.results[0].value;
    expect(createUnavailableReportRuntimeAccess).toHaveBeenCalledWith(currentUser.email);
    expect(reportAccess.savedViews.principalEmail).toBe("reporter@ctin.vn");
    expect(createReportServices).toHaveBeenCalledWith(context, reportAccess);
    expect(PLATFORM_ROUTE_MODULE.routes.filter((route) => route.path === "/")).toHaveLength(1);
    expect(PLATFORM_ROUTE_MODULE.routes.find((route) => route.key === "dashboard")?.path).toBe("/");
    expect((module.pages.dashboard as React.ReactElement).type).toBe(ReportDashboardPage);
    expect((module.pages.dashboard as React.ReactElement).props).toEqual({
      services: createReportServices.mock.results[0].value,
      access: reportAccess.savedViews,
      buildOwnerEmail: currentUser.email,
    });
    expect((module.pages.dashboard as React.ReactElement).props.services.phase2).toBeDefined();
    expect((module.pages.dashboard as React.ReactElement).props.services.phase3).toBeDefined();
    expect((module.pages.dashboard as React.ReactElement).props.services.filterOptions).toBe(
      createReportServices.mock.results[0].value.filterOptions,
    );
    expect((module.pages.dashboard as React.ReactElement).props.dataSource).toBeUndefined();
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

  it("memoizes REP access by email and services by context plus access identity", async () => {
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
    const firstServices = (hook.getResult().pages.dashboard as React.ReactElement).props.services;
    const firstAccess = createUnavailableReportRuntimeAccess.mock.results[0].value;

    const sameEmailUser = { ...currentUser, displayName: "Nguyễn Văn B" };
    const changedAdmRuntime = {
      ...fixture.runtime,
      adm: { access: { scope: { all: false }, roles: ["UnrelatedAdmRole"] } },
    } as typeof fixture.runtime;
    await hook.rerender({
      context: firstContext, currentUser: sameEmailUser, runtime: changedAdmRuntime,
    });
    const sameContextServices = (hook.getResult().pages.dashboard as React.ReactElement).props.services;

    expect(createReportServices).toHaveBeenCalledTimes(1);
    expect(createUnavailableReportRuntimeAccess).toHaveBeenCalledTimes(1);
    expect(sameContextServices).toBe(firstServices);
    expect((hook.getResult().pages.dashboard as React.ReactElement).props.access).toBe(firstAccess.savedViews);

    await hook.rerender({
      context: secondContext, currentUser: sameEmailUser, runtime: changedAdmRuntime,
    });
    const changedContextServices = (hook.getResult().pages.dashboard as React.ReactElement).props.services;

    expect(createReportServices).toHaveBeenCalledTimes(2);
    expect(createUnavailableReportRuntimeAccess).toHaveBeenCalledTimes(1);
    expect(createReportServices).toHaveBeenNthCalledWith(1, firstContext, firstAccess);
    expect(createReportServices).toHaveBeenNthCalledWith(2, secondContext, firstAccess);
    expect(changedContextServices).not.toBe(firstServices);

    const changedEmailUser = { ...sameEmailUser, email: "second.reporter@ctin.vn" };
    await hook.rerender({
      context: secondContext, currentUser: changedEmailUser, runtime: changedAdmRuntime,
    });
    const secondAccess = createUnavailableReportRuntimeAccess.mock.results[1].value;
    const changedEmailDashboard = hook.getResult().pages.dashboard as React.ReactElement;
    expect(createUnavailableReportRuntimeAccess).toHaveBeenCalledTimes(2);
    expect(createReportServices).toHaveBeenCalledTimes(3);
    expect(createReportServices).toHaveBeenLastCalledWith(secondContext, secondAccess);
    expect(changedEmailDashboard.props.access).toBe(secondAccess.savedViews);
    expect(changedEmailDashboard.props.services).not.toBe(changedContextServices);

    hook.unmount();
  });

  it("fails closed when the current principal is blank", async () => {
    const context = { marker: "blank-user-context" } as unknown as WebPartContext;
    const currentUser = { email: "   ", displayName: "Người dùng chưa xác định" } as any;
    const fixture = createFixture();
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      await expect(renderHook(
        (props: { context: WebPartContext }) =>
          usePlatformPageModule(props.context, currentUser, fixture.runtime),
        { context },
      )).rejects.toThrow("SAVED_VIEW_REQUEST_INVALID");
    } finally {
      consoleError.mockRestore();
    }

    expect(createUnavailableReportRuntimeAccess).toHaveBeenCalledWith("   ");
    expect(createReportServices).not.toHaveBeenCalled();
  });
});
