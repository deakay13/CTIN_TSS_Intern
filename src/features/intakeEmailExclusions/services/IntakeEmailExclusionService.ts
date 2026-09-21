import type {
  IIntakeEmailExclusionCandidate,
  IIntakeEmailExclusionDraft,
  IIntakeEmailExclusionMatch,
  IIntakeEmailExclusionRule,
} from "../domain/models/IntakeEmailExclusion";
import {
  assertUniqueIntakeEmailExclusion,
  matchIntakeEmailExclusion,
  normalizeIntakeEmailExclusionDraft,
} from "../domain/policies/IntakeEmailExclusionPolicy";
import type { IIntakeEmailExclusionRepository } from "../repositories/IIntakeEmailExclusionRepository";

export class IntakeEmailExclusionService {
  public constructor(
    private readonly repository: IIntakeEmailExclusionRepository,
  ) {}

  public list(): Promise<readonly IIntakeEmailExclusionRule[]> {
    return this.repository.list();
  }

  public async create(
    draft: IIntakeEmailExclusionDraft,
  ): Promise<IIntakeEmailExclusionRule> {
    const normalized = normalizeIntakeEmailExclusionDraft(draft);
    assertUniqueIntakeEmailExclusion(normalized, await this.repository.list());
    return this.mapDuplicateError(() => this.repository.create(normalized));
  }

  public async update(
    id: number,
    draft: IIntakeEmailExclusionDraft,
  ): Promise<IIntakeEmailExclusionRule> {
    const normalized = normalizeIntakeEmailExclusionDraft(draft);
    assertUniqueIntakeEmailExclusion(
      normalized,
      await this.repository.list(),
      id,
    );
    return this.mapDuplicateError(() => this.repository.update(id, normalized));
  }

  public setActive(
    id: number,
    isActive: boolean,
  ): Promise<IIntakeEmailExclusionRule> {
    return this.repository.setActive(id, isActive);
  }

  public async matchCandidates(
    candidates: readonly IIntakeEmailExclusionCandidate[],
  ): Promise<readonly IIntakeEmailExclusionMatch[]> {
    const rules = await this.repository.list();
    return candidates
      .map((candidate) =>
        matchIntakeEmailExclusion(candidate.senderEmail, rules, candidate.id),
      )
      .filter(
        (match): match is IIntakeEmailExclusionMatch => match !== undefined,
      );
  }

  private async mapDuplicateError<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/duplicate|unique|enforceuniquevalues|trùng/i.test(message)) {
        throw new Error("Quy tắc đã tồn tại.");
      }
      throw error;
    }
  }
}
