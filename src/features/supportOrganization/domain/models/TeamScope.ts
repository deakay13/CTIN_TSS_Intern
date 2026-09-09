export type ScopeType = 'Project' | 'Customer' | 'Technology' | 'Specialization' | 'Domain' | 'DomainRouting' | 'Region' | 'SLA' | 'Severity' | 'Default';

export const SCOPE_TYPE_LABELS: Record<ScopeType, string> = {
  Project: 'Dự án',
  Customer: 'Khách hàng',
  Technology: 'Công nghệ',
  Specialization: 'Chuyên môn',
  Domain: 'Lĩnh vực',
  DomainRouting: 'Lĩnh vực',
  Region: 'Khu vực',
  SLA: 'Cam kết SLA',
  Severity: 'Mức độ',
  Default: 'Mặc định',
};

export interface ITeamScope {
  id: string;
  teamId: string;
  teamCode: string;
  teamName?: string;
  scopeType: ScopeType;
  scopeValueKey?: string;
  priority: number;
  isActive: boolean;
  modifiedDate?: string;
}

