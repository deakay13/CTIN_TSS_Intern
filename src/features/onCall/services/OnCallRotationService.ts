import {
  canAccessSupportRegion,
  canPerformSupportAction,
  type ISupportAccess,
} from "@features/supportAccess";

import type { IOnCallRotation, IOnCallRotationDraft } from "../models/IOnCallRotation";
import type { IOnCallCoverageRepository } from "./OnCallDispatchService";

export interface IOnCallRotationRepository extends IOnCallCoverageRepository {
  getAll(): Promise<readonly IOnCallRotation[]>;
  getById(id: number): Promise<IOnCallRotation | undefined>;
  create(input: Omit<IOnCallRotation, "id">): Promise<IOnCallRotation>;
  replace(rotation: IOnCallRotation): Promise<IOnCallRotation>;
}

export interface ISaveOnCallRotationCommand {
  actor: ISupportAccess;
  rotation: IOnCallRotationDraft;
}

export default class OnCallRotationService {
  public constructor(private readonly rotations: IOnCallRotationRepository) {}

  public async save(command: ISaveOnCallRotationCommand): Promise<IOnCallRotation> {
    this.ensureAuthorized(command.actor, command.rotation);
    this.ensureValidTimeRange(command.rotation);
    this.ensureDistinctEngineers(command.rotation);

    const current = command.rotation.id === undefined
      ? undefined
      : await this.rotations.getById(command.rotation.id);
    if (command.rotation.id !== undefined && !current) {
      throw new Error(`On-call rotation #${command.rotation.id} was not found.`);
    }
    const candidate = this.toRotation(command.rotation);
    this.ensureNoConflict(candidate, await this.rotations.getAll());

    return candidate.id === undefined
      ? this.rotations.create(this.withoutId(candidate))
      : this.rotations.replace(candidate as IOnCallRotation);
  }

  private ensureAuthorized(actor: ISupportAccess, rotation: IOnCallRotationDraft): void {
    if (!canPerformSupportAction(actor, "ManageOnCall")) {
      throw new Error("Actor is not permitted to manage on-call rotations.");
    }
    if (!canAccessSupportRegion(actor, rotation.region)) {
      throw new Error("Actor cannot manage on-call coverage outside their region scope.");
    }
  }

  private ensureValidTimeRange(rotation: IOnCallRotationDraft): void {
    if (Number.isNaN(rotation.startsAt.getTime()) || Number.isNaN(rotation.endsAt.getTime())) {
      throw new Error("On-call rotation dates must be valid.");
    }
    if (rotation.startsAt >= rotation.endsAt) {
      throw new Error("On-call rotation must end after it starts.");
    }
  }

  private ensureDistinctEngineers(rotation: IOnCallRotationDraft): void {
    if (!rotation.primary.email.trim() || !rotation.primary.displayName.trim()) {
      throw new Error("On-call rotation requires a primary engineer.");
    }
    if (rotation.backup && rotation.primary.email.toLowerCase() === rotation.backup.email.toLowerCase()) {
      throw new Error("Primary and backup engineers must be different people.");
    }
  }

  private ensureNoConflict(candidate: IOnCallRotationDraft, existing: readonly IOnCallRotation[]): void {
    for (const rotation of existing) {
      if (rotation.id === candidate.id || !this.overlaps(candidate, rotation)) continue;
      if (rotation.region === candidate.region) {
        throw new Error("On-call rotation overlaps existing coverage in the same region.");
      }
      if (this.sharesEngineer(candidate, rotation)) {
        throw new Error("On-call engineer is already scheduled for another overlapping rotation.");
      }
    }
  }

  private overlaps(left: IOnCallRotationDraft, right: IOnCallRotation): boolean {
    return left.startsAt < right.endsAt && right.startsAt < left.endsAt;
  }

  private sharesEngineer(left: IOnCallRotationDraft, right: IOnCallRotation): boolean {
    const leftEmails = [left.primary, left.backup]
      .filter((engineer): engineer is NonNullable<typeof engineer> => !!engineer)
      .map((engineer) => engineer.email.toLowerCase());
    const rightEmails = [right.primary, right.backup]
      .filter((engineer): engineer is NonNullable<typeof engineer> => !!engineer)
      .map((engineer) => engineer.email.toLowerCase());
    return leftEmails.some((email) => rightEmails.indexOf(email) >= 0);
  }

  private toRotation(draft: IOnCallRotationDraft): IOnCallRotationDraft {
    return {
      ...draft,
      primary: { ...draft.primary },
      backup: draft.backup ? { ...draft.backup } : undefined,
      startsAt: new Date(draft.startsAt.getTime()),
      endsAt: new Date(draft.endsAt.getTime()),
    };
  }

  private withoutId(rotation: IOnCallRotationDraft): Omit<IOnCallRotation, "id"> {
    const { id: _id, ...input } = rotation;
    return input;
  }
}
