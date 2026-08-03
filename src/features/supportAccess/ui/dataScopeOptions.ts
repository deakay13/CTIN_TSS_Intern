import { DATA_SCOPE_TYPES, type DataScopeType } from '../constants';

export interface IDataScopePreset {
  scopeType: DataScopeType;
  label: string;
  icon: string;
  value: string;
}

export const DATA_SCOPE_PRESETS: readonly IDataScopePreset[] = [
  { scopeType: DATA_SCOPE_TYPES.ALL, label: 'Toàn hệ thống', icon: 'Globe', value: '{"scopeType":"All"}' },
  { scopeType: DATA_SCOPE_TYPES.REGION, label: 'Theo khu vực', icon: 'MapPin', value: '{"scopeType":"Region","keys":["North","South"]}' },
  { scopeType: DATA_SCOPE_TYPES.TEAM, label: 'Theo Đội HTKT', icon: 'Group', value: '{"scopeType":"Team","keys":["TEAM_NORTH_L1"]}' },
  { scopeType: DATA_SCOPE_TYPES.PROJECT, label: 'Theo dự án', icon: 'ProjectCollection', value: '{"scopeType":"Project","keys":["PRJ_TSS_01"]}' },
  { scopeType: DATA_SCOPE_TYPES.CUSTOMER, label: 'Theo khách hàng', icon: 'Org', value: '{"scopeType":"Customer","keys":["CTIN"]}' },
  { scopeType: DATA_SCOPE_TYPES.OWN, label: 'Ticket do tôi tạo', icon: 'UserFollowed', value: '{"scopeType":"Own"}' },
  { scopeType: DATA_SCOPE_TYPES.ASSIGNED, label: 'Ticket được giao cho tôi', icon: 'Contact', value: '{"scopeType":"Assigned"}' },
  { scopeType: DATA_SCOPE_TYPES.PARTICIPATING, label: 'Ticket tôi tham gia', icon: 'People', value: '{"scopeType":"Participating"}' },
] as const;

export const DATA_SCOPE_DROPDOWN_OPTIONS = DATA_SCOPE_PRESETS.map((preset) => ({
  key: preset.scopeType,
  text: preset.label,
}));
