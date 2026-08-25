import { MockUserService } from "../../../../src/features/mockUser/services/MockUserService";
import { AdmAccessService } from "../../../../src/features/supportAccess/services/AdmAccessService";
import { AuthorizationService } from "../../../../src/features/supportAccess/services/AuthorizationService";
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
} from "../../../../src/features/supportAccess/repositories/mock";
import type { IPermissionAssignmentRepository } from "../../../../src/features/supportAccess/repositories/interfaces";
import { TssEmployeeRepositoryMock } from "../../../../src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock";

describe("MockUserService", () => {
  const createAdmAccessService = (): AdmAccessService =>
    new AdmAccessService(
      new AuthorizationService(
        new MockPermissionActionRepository(),
        new MockPermissionSetRepository(),
        new MockPermissionAssignmentRepository(),
      ),
      { getActiveTeamsForUser: async () => [] },
    );

  describe("checkIsAdmin", () => {
    it("returns true for a user with adm.manage_roles or adm.permission.view access", async () => {
      const service = new MockUserService(new TssEmployeeRepositoryMock(), createAdmAccessService());

      await expect(service.checkIsAdmin("admin@ctin.vn")).resolves.toBe(true);
    });

    it("returns false for a user without any admin permission set", async () => {
      const service = new MockUserService(new TssEmployeeRepositoryMock(), createAdmAccessService());

      await expect(service.checkIsAdmin("unknown-user@ctin.vn")).resolves.toBe(false);
    });

    it("returns true when isSiteAdminFallback is set and no System Admin has been configured yet", async () => {
      // The site-admin bootstrap escape hatch only applies while no active SYSTEM_ADMIN
      // assignment exists in the system - it is not a general-purpose site-admin bypass.
      const noAssignmentsRepo: IPermissionAssignmentRepository = {
        getAssignmentsByPrincipals: async () => [],
        getPreviewAssignments: async () => ({ knownPrincipalAssignments: [], activeM365Assignments: [] }),
        getAllAssignments: async () => [],
        createAssignment: async (assignment) => ({ ...assignment, id: 1 }),
        updateAssignment: async (id, updates) => ({ id, principalKey: "", principalType: "User", permissionSetId: 0, permissionSetCode: "", dataScopeJson: "{}", isActive: true, ...updates }) as never,
        deactivateAssignment: async () => undefined,
      };
      const admAccessService = new AdmAccessService(
        new AuthorizationService(new MockPermissionActionRepository(), new MockPermissionSetRepository(), noAssignmentsRepo),
        { getActiveTeamsForUser: async () => [] },
      );
      const service = new MockUserService(new TssEmployeeRepositoryMock(), admAccessService);

      await expect(service.checkIsAdmin("unknown-user@ctin.vn", true)).resolves.toBe(true);
    });

    it("returns false and does not throw when the access service rejects", async () => {
      const failingAdmAccessService = {
        resolve: jest.fn().mockRejectedValue(new Error("boom")),
      } as unknown as AdmAccessService;
      const service = new MockUserService(new TssEmployeeRepositoryMock(), failingAdmAccessService);

      await expect(service.checkIsAdmin("admin@ctin.vn")).resolves.toBe(false);
    });
  });

  describe("resolveDisplayName", () => {
    it("resolves the employee's display name from their UPN", async () => {
      const service = new MockUserService(new TssEmployeeRepositoryMock(), createAdmAccessService());

      await expect(service.resolveDisplayName("admin@ctin.vn")).resolves.toBe("Admin CTIN");
    });

    it("falls back to the local part of the email when no employee record is found", async () => {
      const service = new MockUserService(new TssEmployeeRepositoryMock(), createAdmAccessService());

      await expect(service.resolveDisplayName("ghost.user@ctin.vn")).resolves.toBe("ghost.user");
    });

    it("falls back to the local part of the email when the repository throws", async () => {
      const failingEmployeeRepository = {
        getByUpn: jest.fn().mockRejectedValue(new Error("boom")),
      } as unknown as TssEmployeeRepositoryMock;
      const service = new MockUserService(failingEmployeeRepository, createAdmAccessService());

      await expect(service.resolveDisplayName("someone@ctin.vn")).resolves.toBe("someone");
    });
  });
});
