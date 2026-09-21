import type {
  IIntakeEmailExclusionRule,
  INormalizedIntakeEmailExclusionDraft,
} from "../domain/models/IntakeEmailExclusion";

export interface IIntakeEmailExclusionRepository {
  list(): Promise<readonly IIntakeEmailExclusionRule[]>;
  create(
    draft: INormalizedIntakeEmailExclusionDraft,
  ): Promise<IIntakeEmailExclusionRule>;
  update(
    id: number,
    draft: INormalizedIntakeEmailExclusionDraft,
  ): Promise<IIntakeEmailExclusionRule>;
  setActive(id: number, isActive: boolean): Promise<IIntakeEmailExclusionRule>;
}
