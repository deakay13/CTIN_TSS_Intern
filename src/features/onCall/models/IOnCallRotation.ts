import type { IActorRef, SupportRegion } from "@features/supportCore";

export interface IOnCallRotation {
  id: number;
  region: SupportRegion;
  startsAt: Date;
  endsAt: Date;
  primary: IActorRef;
  backup?: IActorRef;
}

export type OnCallAssignmentRole = "Primary" | "Backup";

export interface IOnCallRotationDraft {
  id?: number;
  region: SupportRegion;
  startsAt: Date;
  endsAt: Date;
  primary: IActorRef;
  backup?: IActorRef;
}
