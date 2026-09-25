import type { ISlaProjectSlaMapping } from "./ISlaMapping";
import type { ISlaProjectOption } from "./ISlaProjectCatalog";

export const SLA_PROJECT_LINK_STATUSES = [
  "Active",
  "Expired",
  "NotStarted",
  "OutsideProjectPeriod",
  "ConfigurationError",
] as const;

export type SlaProjectLinkStatus =
  (typeof SLA_PROJECT_LINK_STATUSES)[number];

export interface ISlaProjectLinkProjection {
  mappingId: number;
  projectId: number;
  status: SlaProjectLinkStatus;
  timeZone?: string;
  /** Computed operational end: the earlier valid end of the link and project. */
  effectiveTo?: string;
  issue?: string;
}

export interface ISlaProjectMappingSynchronizationIssue {
  mappingId: number;
  projectId: number;
  message: string;
}

export interface ISlaProjectMappingSynchronizationResult {
  total: number;
  updated: number;
  unchanged: number;
  active: number;
  expired: number;
  notStarted: number;
  failed: number;
  mappings: readonly ISlaProjectSlaMapping[];
  projects: readonly ISlaProjectOption[];
  projections: readonly ISlaProjectLinkProjection[];
  issues: readonly ISlaProjectMappingSynchronizationIssue[];
}
