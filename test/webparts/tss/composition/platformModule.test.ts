import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as React from "react";
import { PLATFORM_ROUTE_MODULE } from "@core/config/tssRoutes/modules/platformRoutes";
import { renderHook } from "../../../helpers/renderHook";

const createReportServices = jest.fn((_context: WebPartContext) => ({
  dashboard: { load: jest.fn() },
  rebuild: { rebuild: jest.fn() },
  query: { createDefaultQuery: jest.fn() },
  filterOptions: { load: jest.fn(), resolve: jest.fn() },
}));

jest.mock("@features/reporting", () => ({
  createReportServices: (context: WebPartContext) => createReportServices(context),
  ReportDashboardPage: () => null,
}));

jest.mock("@features/onCall", () => ({ OnCallPage: () => null }));
jest.mock("@features/tickets/pages/listPage/ListPage", () => ({ ListPage: () => null }));
jest.mock("@features/tickets/pages/detailPage/TicketDetailRoutePage", () => ({
  TicketDetailRoutePage: () => null,
}));
jest.mock("@features/tickets/pages/intakePage/TicketIntakeRoutePage", () => ({
  TicketIntakeRoutePage: () => null,
}));

import { ReportDashboardPage } from "@features/reporting";
import { OnCallPage } from "@features/onCall";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { TicketIntakeRoutePage } from "@features/tickets/pages/intakePage/TicketIntakeRoutePage";
import { ListPage } from "@features/tickets/pages/listPage/ListPage";
import { usePlatformPageModule } from "../../../../src/webparts/tss/composition/modules/platformModule";

describe("usePlatformPageModule", () => {
  const createFixture = () => {
    const scopedTicketDataSource = { marker: "scoped-ticket-data-source" };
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
      },
    } as any;

    return {
      runtime,
      access,
      ticketDataSource,
      scopedTicketDataSource,
      ticketIntakeDataSource,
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

    expect(createReportServices).toHaveBeenCalledTimes(1);
    expect(createReportServices).toHaveBeenCalledWith(context);
    expect(PLATFORM_ROUTE_MODULE.routes.find((route) => route.key === "dashboard")?.path).toBe("/");
    expect((module.pages.dashboard as React.ReactElement).type).toBe(ReportDashboardPage);
    expect((module.pages.dashboard as React.ReactElement).props).toEqual({
      services: createReportServices.mock.results[0].value,
      buildOwnerEmail: currentUser.email,
    });
    expect((module.pages.dashboard as React.ReactElement).props.services.filterOptions).toBe(
      createReportServices.mock.results[0].value.filterOptions,
    );
    expect((module.pages.dashboard as React.ReactElement).props.dataSource).toBeUndefined();
    expect((module.pages.tickets as React.ReactElement).type).toBe(ListPage);
    expect((module.pages.tickets as React.ReactElement).props.dataSource).toBe(fixture.ticketDataSource);

    const intake = module.pages.ticketIntake as React.ReactElement;
    expect(intake.type).toBe(TicketIntakeRoutePage);
    expect(intake.props.dataSource).toBe(fixture.ticketIntakeDataSource);
    expect(intake.props.initialValues.requesterEmail).toBe(currentUser.email);

    const detail = module.pages.ticketDetail as React.ReactElement;
    expect(detail.type).toBe(TicketDetailRoutePage);
    expect(fixture.ticketDataSource.forAccess).toHaveBeenCalledWith(fixture.access);
    expect(detail.props.dataSource).toBe(fixture.scopedTicketDataSource);
    expect(detail.props.workflowActionFactory).toEqual(expect.any(Function));
    expect(detail.props.rmaOpenActionFactory).toEqual(expect.any(Function));

    const onCall = module.pages.onCall as React.ReactElement;
    expect(onCall.type).toBe(OnCallPage);
    expect(onCall.props.rotations).toBe(fixture.onCallRotations);
    expect(onCall.props.onSaveRotation).toBe(fixture.saveOnCallRotation);

    hook.unmount();
  });

  it("reuses the reporting bundle for the same context and rebuilds it once when context changes", async () => {
    const firstContext = { marker: "first-context" } as unknown as WebPartContext;
    const secondContext = { marker: "second-context" } as unknown as WebPartContext;
    const currentUser = { email: "reporter@ctin.vn", displayName: "Nguyễn Văn A" } as any;
    const fixture = createFixture();

    const hook = await renderHook(
      (props: { context: WebPartContext }) =>
        usePlatformPageModule(props.context, currentUser, fixture.runtime),
      { context: firstContext },
    );
    const firstServices = (hook.getResult().pages.dashboard as React.ReactElement).props.services;

    await hook.rerender({ context: firstContext });
    const sameContextServices = (hook.getResult().pages.dashboard as React.ReactElement).props.services;

    expect(createReportServices).toHaveBeenCalledTimes(1);
    expect(sameContextServices).toBe(firstServices);

    await hook.rerender({ context: secondContext });
    const changedContextServices = (hook.getResult().pages.dashboard as React.ReactElement).props.services;

    expect(createReportServices).toHaveBeenCalledTimes(2);
    expect(createReportServices).toHaveBeenNthCalledWith(1, firstContext);
    expect(createReportServices).toHaveBeenNthCalledWith(2, secondContext);
    expect(changedContextServices).not.toBe(firstServices);

    hook.unmount();
  });
});
