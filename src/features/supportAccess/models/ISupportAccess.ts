import type {
  IActorRef,
  ISupportAccessScope,
  SupportRegion,
} from "@features/supportCore";

export const SUPPORT_ACTIONS = [
  "ViewTicket",
  "CreateTicket",
  "UpdateTicket",
  "TriageTicket",
  "AssignTicket",
  "EscalateTicket",
  "ResolveTicket",
  "CloseTicket",
  "ManageOnCall",
  "ManageCatalog",
  "ManageSupportOrganization",
] as const;

export type SupportAction = (typeof SUPPORT_ACTIONS)[number];

export interface ISupportAccess extends IActorRef, ISupportAccessScope {
  isActive: boolean;
  homeRegion?: SupportRegion;
  skillIds: readonly number[];
}
