import type { WebPartContext } from "@microsoft/sp-webpart-base";

const runtime = { marker: "shared-runtime" };
const calls: string[] = [];
const usePlatformPageModule = jest.fn(() => { calls.push("platform"); return { key: "platform", pages: {} }; });
const useAdmPageModule = jest.fn(() => { calls.push("adm"); return { key: "adm", pages: {} }; });
const useMdmPageModule = jest.fn(() => { calls.push("mdm"); return { key: "mdm", pages: {} }; });
const useSlaPageModule = jest.fn(() => { calls.push("sla"); return { key: "sla", pages: {} }; });
const useFrmPageModule = jest.fn(() => { calls.push("frm"); return { key: "frm", pages: {} }; });

jest.mock("@features/supportRuntime", () => ({ useTssRuntime: () => runtime }));
jest.mock("../../../../src/webparts/tss/composition/modules/platformModule", () => ({ usePlatformPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/admModule", () => ({ useAdmPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/mdmModule", () => ({ useMdmPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/slaModule", () => ({ useSlaPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/frmModule", () => ({ useFrmPageModule }));
jest.mock("../../../../src/webparts/tss/composition/combineTssPageModules", () => ({
  combineTssPageModules: (modules: unknown[]) => modules,
}));

import { useTssPageModules } from "../../../../src/webparts/tss/composition/useTssPageModules";

describe("useTssPageModules", () => {
  it("threads the exact context into platform composition without changing hook order", () => {
    const context = { marker: "webpart-context" } as unknown as WebPartContext;
    const currentUser = { email: "reporter@ctin.vn", displayName: "Nguyễn Văn A" } as any;

    useTssPageModules(context, currentUser);

    expect(usePlatformPageModule).toHaveBeenCalledWith(context, currentUser, runtime);
    expect(calls).toEqual(["platform", "adm", "mdm", "sla", "frm"]);
  });
});
