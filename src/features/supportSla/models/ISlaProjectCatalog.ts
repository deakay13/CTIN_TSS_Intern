export interface ISlaProjectOption {
  id: number;
  code: string;
  name: string;
  /** Contract dates from TSS_Projects; kept as SharePoint date keys. */
  serviceStartDate?: string;
  serviceEndDate?: string;
}
