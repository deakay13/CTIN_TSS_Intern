import type { ISupportAccess } from "@features/supportAccess";

import { resolveTicketWorkbenchAccess } from "@features/tickets/adapters/TicketWorkbenchRbacBypass";

const deniedAccess: ISupportAccess = {
  email: "tester02@ctin.vn",
  displayName: "Tester 02",
  isActive: false,
  roles: [],
  permittedRegions: [],
  permittedSupportProjectIds: [],
  skillIds: [],
};

describe("resolveTicketWorkbenchAccess", () => {
  const originalWindow = global.window;

  afterEach(() => {
    Object.defineProperty(global, "window", { configurable: true, value: originalWindow });
  });

  it("grants TKT development access only in the SharePoint Workbench", () => {
    Object.defineProperty(global, "window", {
      configurable: true,
      value: { location: { pathname: "/_layouts/15/workbench.aspx" } },
    });

    expect(resolveTicketWorkbenchAccess(deniedAccess, {
      email: "tester02@ctin.vn",
      displayName: "Tester 02",
      loginName: "i:0#.f|membership|tester02@ctin.vn",
    })).toMatchObject({
      isActive: true,
      roles: ["OperationsManager"],
      permittedRegions: ["North", "Central", "South"],
    });
  });

  it("preserves the runtime access outside the SharePoint Workbench", () => {
    Object.defineProperty(global, "window", {
      configurable: true,
      value: { location: { pathname: "/sites/ho-tro-ky-thuat/SitePages/TSS.aspx" } },
    });

    expect(resolveTicketWorkbenchAccess(deniedAccess, {
      email: "tester02@ctin.vn",
      displayName: "Tester 02",
      loginName: "i:0#.f|membership|tester02@ctin.vn",
    })).toBe(deniedAccess);
  });
});
