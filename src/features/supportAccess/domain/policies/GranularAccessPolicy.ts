import { sanitizeDepartmentFilterForRole } from '../../../../core/security/departmentFilterSanitizer';
import { DataScopeConfigValidator } from './DataScopeConfigValidator';

export class GranularAccessPolicy {
  public static sanitizeDepartmentFilter(userRole: string, rawDepartmentFilter?: string): string | undefined {
    return sanitizeDepartmentFilterForRole(userRole, rawDepartmentFilter);
  }

  public static validateDataScopeJson(dataScopeJson: string): { isValid: boolean; errorMessage?: string } {
    const result = DataScopeConfigValidator.parse(dataScopeJson);
    if (result.isValid) {
      return { isValid: true };
    }
    return { isValid: false, errorMessage: (result as { issue: { message: string } }).issue.message };
  }
}
