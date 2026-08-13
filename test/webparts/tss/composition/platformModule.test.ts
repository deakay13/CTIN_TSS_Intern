import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as React from "react";

import { PLATFORM_ROUTE_MODULE } from
  "@core/config/tssRoutes/modules/platformRoutes";
import { IntakeRoutePage } from "@features/intakeRequest";
import { OnCallPage } from "@features/onCall";
import { renderHook } from "../../../helpers/renderHook";

const createReportServices = jest.fn((_context: WebPartContext) => ({
  dashboard: { load: jest.fn() },
  rebuild: { rebuild: jest.fn() },
  query: { createDefaultQuery: jest.fn() },
  filterOptions: { load: jest.fn(), resolve: jest.fn() },
  phase2: { marker: "phase2" },
  phase3: { marker: "phase3" },
}));

jest.mock("@features/reporting", () => ({
  createReportServices: (context: WebPartContext) => createReportServices(context),
  REPORT_PERMISSION_ACTION_CODES: { view: "report.view" },
  ReportDashboardPage: () => null,
}));
jest.mock("@features/onCall", () => ({ OnCallPage: () => null }));
jest.mock("@features/intakeRequest", () => ({ IntakeRoutePage: () => null }));

import {
  ReportDashboardRoute,
  usePlatformPageModule,
} from "../../../../src/webparts/tss/composition/modules/platformModule";

describe("usePlatformPageModule", () => {
  const createFixture = () => {
    const onCallRotations = [{ id: 7, name: "Ca trực miền Bắc" }];
    const saveOnCallRotation = jest.fn();
    const retryFrm = jest.fn();
    const runtime = {
      frm: {
        mode: "sharepoint",
        status: "loading",
        retry: retryFrm,
      },
      platform: {
        operationsRuntime: {
          onCallRotations,
          saveOnCallRotation,
        },
      },
    } as any;
    return { runtime, onCallRotations, saveOnCallRotation, retryFrm };
  };

  beforeEach(() => {
    createReportServices.mockClear();
  });

  it("composes dashboard, Intake, and on-call routes with the INT reply runtime", async () => {
    const context = { marker: "exact-context" } as unknown as WebPartContext;
    const currentUser = {
      email: "reporter@ctin.vn",
      displayName: "Nguyễn Văn A",
    } as any;
    const fixture = createFixture();

    const hook = await renderHook(
      (props: { context: WebPartContext }) =>
        usePlatformPageModule(props.context, currentUser, fixture.runtime),
      { context },
    );
    const module = hook.getResult();

    expect(PLATFORM_ROUTE_MODULE.routes.find((route) => route.key === "dashboard")?.path).toBe("/");
    expect((module.pages.dashboard as React.ReactElement).type).toBe(ReportDashboardRoute);
    expect((module.pages.dashboard as React.ReactElement).props).toEqual({
      context,
      currentUser,
    });

    const intake = module.pages.intakeRequest as React.ReactElement;
    expect(intake.type).toBe(IntakeRoutePage);
    expect(intake.props.context).toBe(context);
    expect(intake.props.emailReplyRuntime).toEqual({
      status: "loading",
      retry: expect.any(Function),
    });
    intake.props.emailReplyRuntime.retry();
    expect(fixture.retryFrm).toHaveBeenCalledTimes(1);

    const onCall = module.pages.onCall as React.ReactElement;
    expect(onCall.type).toBe(OnCallPage);
    expect(onCall.props.rotations).toBe(fixture.onCallRotations);
    expect(onCall.props.onSaveRotation).toBe(fixture.saveOnCallRotation);
    expect(createReportServices).not.toHaveBeenCalled();

    hook.unmount();
  });

  it("recomposes Intake runtime when FRM changes from loading to error", async () => {
    const context = {} as WebPartContext;
    const currentUser = { email: "reporter@ctin.vn", displayName: "Nguyễn Văn A" } as any;
    const fixture = createFixture();
    const hook = await renderHook(
      (props: { runtime: typeof fixture.runtime }) =>
        usePlatformPageModule(context, currentUser, props.runtime),
      { runtime: fixture.runtime },
    );

    await hook.rerender({
      runtime: {
        ...fixture.runtime,
        frm: {
          ...fixture.runtime.frm,
          status: "error",
          error: "Không thể kết nối FRM.",
        },
      },
    });

    const intake = hook.getResult().pages.intakeRequest as React.ReactElement;
    expect(intake.props.emailReplyRuntime).toEqual(expect.objectContaining({
      status: "error",
      error: "Không thể kết nối FRM.",
    }));
    hook.unmount();
  });
});
