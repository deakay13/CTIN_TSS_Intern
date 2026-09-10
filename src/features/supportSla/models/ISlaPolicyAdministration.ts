import type { SlaCalendarType } from "./ISlaPolicy";

export const SLA_POLICY_LIFECYCLE_STATUSES = ["Draft", "Published", "Archived"] as const;
export type SlaPolicyLifecycleStatus = (typeof SLA_POLICY_LIFECYCLE_STATUSES)[number];

export interface ISlaPolicyAdministrationRecord {
  id: number;
  code: string;
  name: string;
  description?: string;
  /** Level from TSS_Severity; persisted through SeverityId lookup. */
  severity?: string;
  /** Authoritative TSS_Severity lookup ID used by Project default SLA fallback. */
  severityId?: number;
  calendarType: SlaCalendarType;
  businessCalendarId?: number;
  responseMinutes: number;
  onsiteMinutes?: number;
  workaroundMinutes?: number;
  resolutionMinutes?: number;
  effectiveFrom: string;
  effectiveTo?: string;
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

export const SLA_WARNING_ACTIONS = ["Warn", "L1", "L2", "L3", "Leadership"] as const;
export type SlaWarningAction = (typeof SLA_WARNING_ACTIONS)[number];
export const SLA_WARNING_MILESTONES = ["Response", "Onsite", "Workaround", "Resolution"] as const;
export type SlaWarningMilestone = (typeof SLA_WARNING_MILESTONES)[number];

export const SLA_WARNING_NOTIFICATION_CHANNELS = ["Email", "Teams"] as const;
export type SlaWarningNotificationChannel = (typeof SLA_WARNING_NOTIFICATION_CHANNELS)[number];

export const SLA_WARNING_RECIPIENT_TARGETS = ["Assignee", "TeamLead", "TicketCreator", "Leadership"] as const;
export type SlaWarningRecipientTarget = (typeof SLA_WARNING_RECIPIENT_TARGETS)[number];

export interface ISlaWarningPolicyDefinition {
  id: number;
  slaDefinitionId: number;
  milestone: SlaWarningMilestone;
  thresholdMinutes: number;
  action: SlaWarningAction;
  recipientTargets: readonly SlaWarningRecipientTarget[];
  notificationChannels: readonly SlaWarningNotificationChannel[];
  isActive: boolean;
  warningKey: string;
}
