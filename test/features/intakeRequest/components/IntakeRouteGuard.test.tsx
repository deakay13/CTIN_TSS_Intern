import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import {
  IntakeAccessProvider,
  IntakeRouteGuard,
} from "@features/intakeRequest/components/IntakeAccessContext";
import type {
  IIntakeAccessSnapshot,
  IntakeAccessService,
} from "@features/intakeRequest/services/IntakeAccessService";

const createAccess = (canRead: boolean): IIntakeAccessSnapshot => ({
  context: {
    userEmail: "user@ctin.vn",
    m365GroupIds: [],
    supportTeamKeys: [],
  },
  evaluations: {},
  hasAnyAccess: canRead,
  can: (actionCode) => canRead && actionCode === "intake.read",
  require: (actionCode) => {
    if (!canRead || actionCode !== "intake.read") throw new Error("FORBIDDEN");
  },
});

const renderGuard = async (resolve: jest.Mock): Promise<ReactTestRenderer> => {
  let root!: ReactTestRenderer;
  await act(async () => {
    root = create(
      <MemoryRouter>
        <IntakeAccessProvider
          service={{ resolve } as unknown as IntakeAccessService}
          userEmail="user@ctin.vn"
        >
          <IntakeRouteGuard>
            <div>Nội dung Intake được bảo vệ</div>
          </IntakeRouteGuard>
        </IntakeAccessProvider>
      </MemoryRouter>,
    );
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
  });
  return root;
};

describe("IntakeRouteGuard", () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it("reports an Intake resolver failure as an error with retry instead of access denied", async () => {
    const resolve = jest.fn().mockRejectedValue(new Error("Không thể tải quyền Intake."));
    const root = await renderGuard(resolve);
    const output = JSON.stringify(root.toJSON());

    expect(output).toContain("Không thể tải quyền Intake.");
    expect(output).not.toContain("Nội dung Intake được bảo vệ");
    expect(output).not.toContain("Về trang chủ");

    await act(async () => {
      root.root.findByProps({ type: "button" }).props.onClick();
      await new Promise((resolveFlush) => setImmediate(resolveFlush));
    });
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it("uses the shared access-denied view after a confirmed Intake denial", async () => {
    const root = await renderGuard(jest.fn().mockResolvedValue(createAccess(false)));
    const output = JSON.stringify(root.toJSON());

    expect(output).toContain("Không có quyền truy cập");
    expect(output).toContain("Về trang chủ");
    expect(output).not.toContain("Nội dung Intake được bảo vệ");
  });

  it("renders protected Intake content after intake.read is granted", async () => {
    const root = await renderGuard(jest.fn().mockResolvedValue(createAccess(true)));
    const output = JSON.stringify(root.toJSON());

    expect(output).toContain("Nội dung Intake được bảo vệ");
    expect(output).not.toContain("Về trang chủ");
  });
});
