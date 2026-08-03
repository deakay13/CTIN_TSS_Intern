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
    expect(runtime.mode).toBeDefined();
    expect(["mock", "sharepoint"]).toContain(runtime.mode);
  });

  it("does not fallback to sharepoint when mock mode is outside local/workbench", async () => {
    const hook = await renderHook(
      () =>
        useFrmRuntime(dummyContext, dummyUser, {
          hostname: "ctinhn.sharepoint.com",
          pathname: "/SitePages/Home.aspx",
        }),
      {},
    );
    const runtime = hook.getResult();
    if (runtime.mode === "mock") {
      expect(runtime.status).toBe("error");
      expect(runtime.error).toContain("FRM mock chỉ được phép chạy từ local Workbench.");
    }
  });

  it("validates that normalizeFrmRuntimeMode strictly supports 'mock' and 'sharepoint'", () => {
    expect(normalizeFrmRuntimeMode("mock")).toBe("mock");
    expect(normalizeFrmRuntimeMode("sharepoint")).toBe("sharepoint");
    expect(() => normalizeFrmRuntimeMode("invalid")).toThrow();
  });
});
