import {
  TSS_ROUTE_MODULES,
  combineTssRouteModules,
  getNavigableTssRoutes,
} from "@core/config/tssRoutes";

describe("TSS routes", () => {
  it("keeps parameterized detail routes out of navigation while exposing ticket intake", () => {
    const routeKeys = getNavigableTssRoutes().map((route) => route.key);

    expect(routeKeys).toEqual([
      "dashboard",
      "tickets",
      "ticketIntake",
      "onCall",
      "supportProjects",
      "assets",
      "supportCategories",
      "slaPolicies",
      "staffSkills",
      "supportOrganization",
      "importReconciliation",
    ]);
    expect(routeKeys).toContain("ticketIntake");
    expect(routeKeys).toContain("supportOrganization");
    expect(routeKeys).not.toContain("ticketDetail");
  });

  it("assigns every existing route to one stable feature module", () => {
    expect(TSS_ROUTE_MODULES.map((module) => module.key)).toEqual([
      "platform",
      "adm",
      "mdm",
      "sla",
      "frm",
    ]);

    expect(
      TSS_ROUTE_MODULES.map((module) => [
        module.key,
        module.routes.map((route) => route.key),
      ]),
    ).toEqual([
      ["platform", ["dashboard", "tickets", "ticketDetail", "ticketIntake", "onCall"]],
      ["adm", ["staffSkills", "supportOrganization"]],
      ["mdm", ["supportProjects", "assets", "supportCategories", "importReconciliation"]],
      ["sla", ["slaPolicies"]],
      ["frm", []],
    ]);
  });

  it("rejects duplicate route keys and paths when module routes are combined", () => {
    expect(() =>
      combineTssRouteModules([
        {
          key: "platform",
          routes: [
            {
              key: "dashboard",
              path: "/",
              label: "Dashboard",
              icon: "ViewDashboard",
              description: "Dashboard",
              navigationOrder: 0,
            },
          ],
        },
        {
          key: "adm",
          routes: [
            {
              key: "dashboard",
              path: "/admin",
              label: "Admin",
              icon: "Admin",
              description: "Admin",
              navigationOrder: 1,
            },
          ],
        },
      ]),
    ).toThrow("Duplicate TSS route key 'dashboard'");

    expect(() =>
      combineTssRouteModules([
        {
          key: "platform",
          routes: [
            {
              key: "dashboard",
              path: "/",
              label: "Dashboard",
              icon: "ViewDashboard",
              description: "Dashboard",
              navigationOrder: 0,
            },
          ],
        },
        {
          key: "mdm",
          routes: [
            {
              key: "supportProjects",
              path: "/",
              label: "Projects",
              icon: "ProjectCollection",
              description: "Projects",
              navigationOrder: 1,
            },
          ],
        },
      ]),
    ).toThrow("Duplicate TSS route path '/'");
  });
});
