import { sanitizeDepartmentFilterForRole } from '../../../../core/security/departmentFilterSanitizer';

export class GranularAccessPolicy {
  public static sanitizeDepartmentFilter(userRole: string, rawDepartmentFilter?: string): string | undefined {
    return sanitizeDepartmentFilterForRole(userRole, rawDepartmentFilter);
  }

  public static validateDataScopeJson(dataScopeJson: string): { isValid: boolean; errorMessage?: string } {
    if (!dataScopeJson || !dataScopeJson.trim()) {
      return { isValid: false, errorMessage: 'DataScopeJson không được để rỗng.' };
    }
    try {
      const parsed = JSON.parse(dataScopeJson);
      if (!parsed || typeof parsed !== 'object') {
        return { isValid: false, errorMessage: 'DataScopeJson phải là một JSON object hợp lệ.' };
      }
      if (!parsed.scopeType) {
        return { isValid: false, errorMessage: 'DataScopeJson thiếu thuộc tính scopeType.' };
      }
      return { isValid: true };
    } catch (_err) {
      return { isValid: false, errorMessage: 'Cấu trúc JSON không hợp lệ.' };
    }
  }
}
