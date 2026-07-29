import { combineTssPageModules } from "../../../../src/webparts/tss/composition/combineTssPageModules";

describe("combineTssPageModules", () => {
  const routes = [
    {
      key: "dashboard",
      path: "/",
      label: "Dashboard",
    icon: "ViewDashboard",
    description: "Dashboard",
    navigationOrder: 0,
    },
    {
      key: "supportOrganization",
      path: "/support-organization",
      label: "Organization",
    icon: "Org",
    description: "Organization",
    navigationOrder: 1,
    },
  ] as const;

  it("combines independently owned page maps into the route order", () => {
    const pages = combineTssPageModules(
      [
        { key: "platform", pages: { dashboard: "dashboard-page" } },
        { key: "adm", pages: { supportOrganization: "organization-page" } },
      ],
      routes,
    );

    expect(pages).toEqual([
      { route: routes[0], element: "dashboard-page" },
      { route: routes[1], element: "organization-page" },
    ]);
  });

  it("rejects duplicate, missing, and unknown page registrations", () => {
    expect(() =>
      combineTssPageModules(
        [
          { key: "platform", pages: { dashboard: "dashboard-page" } },
          { key: "adm", pages: { dashboard: "duplicate-page" } },
        ],
        routes,
      ),
    ).toThrow("Duplicate TSS page registration for route 'dashboard'");

    expect(() =>
      combineTssPageModules(
        [{ key: "platform", pages: { dashboard: "dashboard-page" } }],
        routes,
      ),
    ).toThrow("Missing TSS page registration for route 'supportOrganization'");

    expect(() =>
      combineTssPageModules(
        [
          {
            key: "platform",
            pages: {
              dashboard: "dashboard-page",
              supportOrganization: "organization-page",
              unknownRoute: "unknown-page",
            },
          },
        ],
        routes,
      ),
    ).toThrow("Unknown TSS page registration for route 'unknownRoute'");
  });
});
