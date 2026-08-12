import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { useMockFrmRuntime } from "@features/supportRuntime/modules/useMockFrmRuntime";
import { renderHook } from "../../../helpers/renderHook";

const dummyContext = {} as WebPartContext;
const dummyUser: ICurrentUser = {
  id: 1,
  title: "Test User",
  email: "test@example.com",
  displayName: "Test User",
  loginName: "i:0#.f|membership|test@example.com",
};

describe("useMockFrmRuntime", () => {
  it("returns status ready with instantiated mock services in mock mode when running on localhost", async () => {
    const hook = await renderHook(
      () => useMockFrmRuntime(dummyContext, dummyUser, { hostname: "localhost", pathname: "/" }),
      {},
    );
    const runtime = hook.getResult();
    expect(runtime.mode).toBe("mock");
    expect(runtime.status).toBe("ready");
    expect(runtime.services).toBeDefined();
    expect(runtime.services?.lifecycleService).toBeDefined();
    expect(runtime.services?.emailService).toBeDefined();
    expect(runtime.services?.runtimeEmailService).toBeDefined();
    expect(runtime.error).toBeUndefined();
  });

  it("exposes the FRM runtime email renderer with the current Acknowledgement contract", async () => {
    const hook = await renderHook(
      () => useMockFrmRuntime(dummyContext, dummyUser, { hostname: "localhost", pathname: "/" }),
      {},
    );
    const runtimeEmailService = hook.getResult().services?.runtimeEmailService;

    await expect(runtimeEmailService?.resolveAndRender({
      templateType: "Acknowledgement",
      customerKey: "UNMATCHED-CUSTOMER",
      projectKey: "UNMATCHED-PROJECT",
      ticketTypeKey: "Incident",
      severityCode: "SVRT-02",
      statusKey: "New",
      variables: {
        TicketNumber: "TSS-202608-0001",
        Summary: "Kiểm tra tích hợp INT",
        Status: "New",
        RequesterEmail: "requester@example.com",
      },
    })).resolves.toMatchObject({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
      subject: expect.stringContaining("TSS-202608-0001"),
      body: expect.stringContaining("Kiểm tra tích hợp INT"),
    });
  });

  it("returns error status when running outside localhost or workbench", async () => {
    const hook = await renderHook(
      () =>
        useMockFrmRuntime(dummyContext, dummyUser, {
          hostname: "ctinhn.sharepoint.com",
          pathname: "/SitePages/Home.aspx",
        }),
      {},
    );
    const runtime = hook.getResult();
    expect(runtime.mode).toBe("mock");
    expect(runtime.status).toBe("error");
    expect(runtime.services).toBeUndefined();
    expect(runtime.error).toContain("FRM mock chỉ được phép chạy từ local Workbench.");
  });

  it("returns ready mock runtime when on workbench.aspx", async () => {
    const hook = await renderHook(
      () =>
        useMockFrmRuntime(dummyContext, dummyUser, {
          hostname: "ctinhn.sharepoint.com",
          pathname: "/sites/ho-tro-ky-thuat/_layouts/15/workbench.aspx",
        }),
      {},
    );
    const runtime = hook.getResult();
    expect(runtime.mode).toBe("mock");
    expect(runtime.status).toBe("ready");
    expect(runtime.services).toBeDefined();
  });
});
