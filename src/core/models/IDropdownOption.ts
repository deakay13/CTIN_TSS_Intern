export interface IDropdownOption {
  value: string;
  label: string;
  subtitle?: string;
  /** Short status tag rendered next to the label as a pill (e.g. "Hết hạn") */
  badge?: string;
  disabled?: boolean;
  level?: number;
  hasChildren?: boolean;
  parentValue?: string;
}

export interface IDropdownEmployeeOption {
  id: string;
  accountId?: number;
  email: string;
  title: string;
  departmentName: string;
  departmentCode?: string;
  employmentStatus?: string;
  disabled?: boolean;
}

export default IDropdownOption;
