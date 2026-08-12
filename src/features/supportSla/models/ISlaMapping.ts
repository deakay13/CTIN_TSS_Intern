import type { TicketSeverity } from "@features/supportCore";

import type { ISlaPolicyAdministrationRecord } from "./ISlaPolicyAdministration";

export interface ISlaProjectSlaMapping {
  id: number;
  projectId: number;
  /** SharePoint ProjectCode used to match RBAC Project data-scope keys. */
  projectCode?: string;
  /** SharePoint SeverityId lookup; this is the authoritative mapping key. */
  severityId?: number;
  severity: TicketSeverity;
  slaDefinitionId: number;
  priority: number;
  effectiveFrom: string;
  effectiveTo?: string;
  isDefault: boolean;
}

export interface ISlaResolutionResult {
  kind: "Resolved" | "NotConfigured";
  policy?: ISlaPolicyAdministrationRecord;
  mapping?: ISlaProjectSlaMapping;
}
