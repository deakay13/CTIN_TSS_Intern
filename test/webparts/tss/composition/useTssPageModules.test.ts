import type { WebPartContext } from "@microsoft/sp-webpart-base";

const canViewFrm = jest.fn();
const canReadTicket = jest.fn();
const runtime = {
  marker: "shared-runtime",
  frm: {
    status: "ready",
    services: {},
    authorization: { can: canViewFrm },
  },
  platform: {
    ticketAccessLoading: false,
    ticketAccessError: undefined as string | undefined,
    ticketUiRuntime: {
      access: { canAction: canReadTicket },
    },
  },
};
const rmaRuntime = { marker: "rma-runtime" } as any;
const calls: string[] = [];
const usePlatformPageModule = jest.fn(() => { calls.push("platform"); return { key: "platform", pages: {} }; });
const useTktPageModule = jest.fn(() => { calls.push("tkt"); return { key: "tkt", pages: {} }; });
const useAdmPageModule = jest.fn(() => { calls.push("adm"); return { key: "adm", pages: {} }; });
const useMdmPageModule = jest.fn(() => { calls.push("mdm"); return { key: "mdm", pages: {} }; });
const useSlaPageModule = jest.fn(() => { calls.push("sla"); return { key: "sla", pages: {} }; });
const useFrmPageModule = jest.fn(() => { calls.push("frm"); return { key: "frm", pages: {} }; });

jest.mock("@features/supportRuntime", () => ({ useTssRuntime: () => runtime }));
jest.mock("../../../../src/webparts/tss/composition/modules/platformModule", () => ({ usePlatformPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/tktModule", () => ({ useTktPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/admModule", () => ({ useAdmPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/mdmModule", () => ({ useMdmPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/slaModule", () => ({ useSlaPageModule }));
jest.mock("../../../../src/webparts/tss/composition/modules/frmModule", () => ({ useFrmPageModule }));
jest.mock("../../../../src/webparts/tss/composition/combineTssPageModules", () => ({
  combineTssPageModules: (modules: unknown[]) => modules,
}));

import { useTssPageModules } from "../../../../src/webparts/tss/composition/useTssPageModules";

describe("useTssPageModules", () => {
  beforeEach(() => {
    calls.splice(0, calls.length);
    canViewFrm.mockReset();
    canViewFrm.mockReturnValue(true);
    canReadTicket.mockReset();
    canReadTicket.mockReturnValue(true);
    runtime.frm.status = "ready";
    runtime.frm.services = {};
    runtime.platform.ticketAccessLoading = false;
    runtime.platform.ticketAccessError = undefined;
  });

  it("threads the exact context into platform composition without changing hook order", () => {
    const context = { marker: "webpart-context" } as unknown as WebPartContext;
    const currentUser = { email: "reporter@ctin.vn", displayName: "Nguyễn Văn A" } as any;

    useTssPageModules(context, currentUser, rmaRuntime);

    expect(usePlatformPageModule).toHaveBeenCalledWith(context, currentUser, runtime);
    expect(calls).toEqual(["platform", "tkt", "adm", "mdm", "sla", "frm"]);
  });

  it("hides the FRM sidebar group after ViewTemplates is explicitly denied", () => {
    canViewFrm.mockReturnValue(false);

    const result = useTssPageModules({} as WebPartContext, {} as any, rmaRuntime);

    expect(result.runtimePermissions.frmTemplateView).toBe(false);
  });

  it("keeps the FRM sidebar group when ViewTemplates is granted", () => {
    const result = useTssPageModules({} as WebPartContext, {} as any, rmaRuntime);

    expect(result.runtimePermissions.frmTemplateView).toBe(true);
  });

  it("does not report a false denial while the FRM runtime is loading", () => {
    runtime.frm.status = "loading";
    runtime.frm.services = undefined as any;

    const result = useTssPageModules({} as WebPartContext, {} as any, rmaRuntime);

    expect(result.runtimePermissions.frmTemplateView).toBeUndefined();
    expect(result.runtimePermissionsLoading).toBe(true);
    expect(canViewFrm).not.toHaveBeenCalled();
  });

  it("exposes ticket.read only after the Ticket access state is resolved", () => {
    canReadTicket.mockReturnValue(false);

    const denied = useTssPageModules({} as WebPartContext, {} as any, rmaRuntime);
    expect(denied.runtimePermissions.ticketRead).toBe(false);

    runtime.platform.ticketAccessLoading = true;
    const loading = useTssPageModules({} as WebPartContext, {} as any, rmaRuntime);
    expect(loading.runtimePermissions.ticketRead).toBeUndefined();
    expect(loading.runtimePermissionsLoading).toBe(true);
  });
});
