import type { TicketSeverity } from "@features/supportCore";

import type { ISlaPolicyAdministrationRecord } from "./ISlaPolicyAdministration";

export interface ISlaProjectSlaMapping {
  id: number;
  projectId: number;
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
