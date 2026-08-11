import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { normalizeFrmRuntimeMode } from "@features/supportRuntime/modules/frmRuntimeEnvironment";
import { useFrmRuntime } from "@features/supportRuntime/modules/useFrmRuntime";
import { renderHook } from "../../../helpers/renderHook";

const dummyContext = {} as WebPartContext;
const dummyUser: ICurrentUser = {
  id: 1,
  title: "Test User",
  email: "test@example.com",
  displayName: "Test User",
  loginName: "i:0#.f|membership|test@example.com",
};

describe("useFrmRuntime mode selection & isolation", () => {
  it("executes configured mode runtime without throwing", async () => {
    const hook = await renderHook(
      () =>
        useFrmRuntime(dummyContext, dummyUser, {
          hostname: "localhost",
          pathname: "/",
        }),
      {},
    );
    const runtime = hook.getResult();
    expect(runtime.mode).toBe("sharepoint");
  });

  it("never selects mock based on location", async () => {
    const hook = await renderHook(
      () =>
        useFrmRuntime(dummyContext, dummyUser, {
          hostname: "ctinhn.sharepoint.com",
          pathname: "/SitePages/Home.aspx",
        }),
      {},
    );
    const runtime = hook.getResult();
    expect(runtime.mode).toBe("sharepoint");
  });

  it("validates that production runtime supports only sharepoint", () => {
    expect(() => normalizeFrmRuntimeMode("mock")).toThrow();
    expect(normalizeFrmRuntimeMode("sharepoint")).toBe("sharepoint");
    expect(() => normalizeFrmRuntimeMode("invalid")).toThrow();
  });
});
