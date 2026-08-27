import type { ITssEmployeeRepository } from "@features/supportOrganization/repositories/ITssEmployeeRepository";
import type { AdmAccessService } from "@features/supportAccess/services/AdmAccessService";

export class MockUserService {
  public constructor(
    private readonly employeeRepository: ITssEmployeeRepository,
    private readonly admAccessService: AdmAccessService,
  ) {}

  /**
   * Resolve display name of a TSS employee from their email/UPN.
   */
  public async resolveDisplayName(email: string): Promise<string> {
    try {
      const employee = await this.employeeRepository.getByUpn(email);
      if (employee?.displayName) {
        return employee.displayName;
      }
      return email.split("@")[0];
    } catch (e) {
      console.warn("[TSS] Resolve display name failed for:", email, e);
      return email.split("@")[0];
    }
  }

  /**
   * Check if the real user has RBAC admin privileges (adm.manage_roles or adm.permission.view),
   * required to be allowed to impersonate another user via mock mode.
   */
  public async checkIsAdmin(email: string, isSiteAdminFallback = false): Promise<boolean> {
    try {
      const snapshot = await this.admAccessService.resolve(email, isSiteAdminFallback);
      return snapshot.canManageRoles || snapshot.canPreviewPermissions;
    } catch (e) {
      console.warn("[TSS] Failed to check admin status for mock mode:", e);
      return false;
    }
  }
}
