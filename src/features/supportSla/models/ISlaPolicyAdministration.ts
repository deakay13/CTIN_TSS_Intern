import type { TicketSeverity } from "@features/supportCore";

import type { SlaCalendarType } from "./ISlaPolicy";

export const SLA_POLICY_LIFECYCLE_STATUSES = ["Draft", "Published", "Archived"] as const;
export type SlaPolicyLifecycleStatus = (typeof SLA_POLICY_LIFECYCLE_STATUSES)[number];

export interface ISlaPolicyAdministrationRecord {
  id: number;
  code: string;
  name: string;
  /** Existing TSS_Severity lookup selected by this immutable SLA version. */
  severityId?: number;
  severity: TicketSeverity;
  calendarType: SlaCalendarType;
  businessCalendarId?: number;
  responseMinutes: number;
  onsiteMinutes?: number;
  workaroundMinutes?: number;
  resolutionMinutes?: number;
  updateMinutes?: number;
  effectiveFrom: string;
  effectiveTo?: string;
  priority: number;
  isDefault: boolean;
  /** Canonical SharePoint item revision, for example "3.0". */
  revisionLabel: string;
  /** @deprecated Compatibility projection derived from revisionLabel. */
  version: number;
  /** ETag used for optimistic concurrency on the stable SharePoint item. */
  etag?: string;
  status: SlaPolicyLifecycleStatus;
}

export type ISlaPolicyDraftInput = Omit<
  ISlaPolicyAdministrationRecord,
  "id" | "revisionLabel" | "version" | "etag" | "status"
> & {
  /** Status is selectable when deriving an immutable published version. */
  status?: SlaPolicyLifecycleStatus;
};

export type SlaPublishIntent =
  | "CreateNewCode"
  | "CreateNewVersion"
  | "UpdateDraft";

export interface ISlaPublishCommand {
  intent: SlaPublishIntent;
  draft: ISlaPolicyDraftInput;
  sourcePolicyId?: number;
}

export const SLA_WARNING_ACTIONS = ["Warn", "EscalateL1", "EscalateL2", "EscalateL3", "Leadership"] as const;
export type SlaWarningAction = (typeof SLA_WARNING_ACTIONS)[number];
export const SLA_WARNING_MILESTONES = ["Response", "Onsite", "Workaround", "Resolution"] as const;
export type SlaWarningMilestone = (typeof SLA_WARNING_MILESTONES)[number];

export const SLA_WARNING_THRESHOLD_TYPES = ["Percent", "Minutes"] as const;
export type SlaWarningThresholdType = (typeof SLA_WARNING_THRESHOLD_TYPES)[number];

export const SLA_WARNING_NOTIFICATION_CHANNELS = ["Email", "Teams"] as const;
export type SlaWarningNotificationChannel = (typeof SLA_WARNING_NOTIFICATION_CHANNELS)[number];

/** ADM permission set selected by a warning policy. */
export interface ISlaRecipientPermissionSetReference {
  id: number;
  code: string;
  title: string;
}

export interface ISlaWarningPolicyDefinition {
  id: number;
  slaDefinitionId: number;
  milestone: SlaWarningMilestone;
  thresholdType: SlaWarningThresholdType;
  thresholdPercent?: number;
  thresholdMinutes?: number;
  action: SlaWarningAction;
  recipientPermissionSets: readonly ISlaRecipientPermissionSetReference[];
  notificationChannels: readonly SlaWarningNotificationChannel[];
  isActive: boolean;
  warningKey: string;
}
