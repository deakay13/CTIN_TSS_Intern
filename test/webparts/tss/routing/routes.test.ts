import { getNavigableTssRoutes } from "@core/config/tssRoutes";

describe("TSS routes", () => {
  it("keeps parameterized detail routes out of navigation while exposing ticket intake", () => {
    const routeKeys = getNavigableTssRoutes().map((route) => route.key);

    expect(routeKeys).toContain("ticketIntake");
    expect(routeKeys).toContain("supportOrganization");
    expect(routeKeys).not.toContain("ticketDetail");
  });
});
