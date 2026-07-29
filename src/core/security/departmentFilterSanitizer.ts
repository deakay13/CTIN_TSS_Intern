/**
 * Sanitizes department filter based on user role.
 * Department filter selection/restoration from persistent storage is only permitted for Manager role.
 * For non-Manager roles (e.g., Employee, UnitManager), department filter is cleared/ignored to prevent horizontal authorization bypass.
 *
 * @param role The current user role
 * @param departmentFilter The requested or cached department filter value
 * @returns The sanitized department filter string if role is Manager, or undefined otherwise.
 */
export function sanitizeDepartmentFilterForRole(
  role: string | undefined,
  departmentFilter: string | undefined
): string | undefined {
  if (role === "Manager") {
    return departmentFilter;
  }
  return undefined;
}
