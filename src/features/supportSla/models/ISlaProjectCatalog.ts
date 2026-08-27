export interface ISlaProjectOption {
  id: number;
  code: string;
  name: string;
  /** Contract dates from TSS_Projects; kept as SharePoint date keys. */
  serviceStartDate?: string;
  serviceEndDate?: string;
}

/** Contract period read at ticket-SLA resolution time. */
export interface ISlaProjectServicePeriod {
  serviceStartDate?: string;
  serviceEndDate?: string;
}
