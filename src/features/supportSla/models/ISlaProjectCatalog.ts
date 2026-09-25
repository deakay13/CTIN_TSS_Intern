export interface ISlaProjectOption {
  id: number;
  code: string;
  name: string;
  /** Customer lookup used to scope project selection in SLA administration. */
  customerId?: number;
  customerCode?: string;
  customerName?: string;
  /** Contract dates from TSS_Projects; kept as SharePoint date keys. */
  serviceStartDate?: string;
  serviceEndDate?: string;
}

/** Contract period read at ticket-SLA resolution time. */
export interface ISlaProjectServicePeriod {
  serviceStartDate?: string;
  serviceEndDate?: string;
}
