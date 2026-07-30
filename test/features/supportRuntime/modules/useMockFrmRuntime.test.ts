import type { ISupportAccess } from "@features/supportAccess";
import { toMockFrmActor } from "@features/supportRuntime/modules/useMockFrmRuntime";

const access = (
  overrides: Partial<ISupportAccess> = {},
): ISupportAccess => ({
  email: "support@example.com",
  displayName: "Support user",
  isActive: true,
  roles: [],
  permittedRegions: [],
  permittedSupportProjectIds: [],
  skillIds: [],
  ...overrides,
});

describe("toMockFrmActor", () => {
  it("maps current ADM management and lead roles to FRM roles", () => {
    expect(toMockFrmActor(access({
      roles: ["OperationsManager", "RegionalLead"],
    }))).toEqual({
      isActive: true,
      roles: ["OperationsManager", "RegionalLead"],
    });
  });

  it("maps L1, L2, and L3 to one Support Engineer role", () => {
    expect(toMockFrmActor(access({
      roles: ["L1", "L2", "L3"],
    }))).toEqual({
      isActive: true,
      roles: ["SupportEngineer"],
    });
  });

  it("preserves inactive state and denies unrecognized FRM roles by default", () => {
    expect(toMockFrmActor(access({
      isActive: false,
      roles: ["Dispatcher"],
    }))).toEqual({
      isActive: false,
      roles: [],
    });
  });
});
