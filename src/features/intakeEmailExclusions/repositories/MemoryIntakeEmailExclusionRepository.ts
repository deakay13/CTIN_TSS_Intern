import type {
  IIntakeEmailExclusionRule,
  INormalizedIntakeEmailExclusionDraft,
} from "../domain/models/IntakeEmailExclusion";
import type { IIntakeEmailExclusionRepository } from "./IIntakeEmailExclusionRepository";

export class MemoryIntakeEmailExclusionRepository
  implements IIntakeEmailExclusionRepository
{
  private rules: IIntakeEmailExclusionRule[] = [];
  private nextId = 1;

  public async list(): Promise<readonly IIntakeEmailExclusionRule[]> {
    return this.rules.map((rule) => ({ ...rule }));
  }

  public async create(
    draft: INormalizedIntakeEmailExclusionDraft,
  ): Promise<IIntakeEmailExclusionRule> {
    const now = new Date();
    const rule: IIntakeEmailExclusionRule = {
      ...draft,
      id: this.nextId++,
      createdAt: now,
      modifiedAt: now,
    };
    this.rules = [rule, ...this.rules];
    return { ...rule };
  }

  public async update(
    id: number,
    draft: INormalizedIntakeEmailExclusionDraft,
  ): Promise<IIntakeEmailExclusionRule> {
    const current = this.required(id);
    const updated = { ...current, ...draft, modifiedAt: new Date() };
    this.rules = this.rules.map((rule) => (rule.id === id ? updated : rule));
    return { ...updated };
  }

  public async setActive(
    id: number,
    isActive: boolean,
  ): Promise<IIntakeEmailExclusionRule> {
    const current = this.required(id);
    const updated = { ...current, isActive, modifiedAt: new Date() };
    this.rules = this.rules.map((rule) => (rule.id === id ? updated : rule));
    return { ...updated };
  }

  private required(id: number): IIntakeEmailExclusionRule {
    const rule = this.rules.find((item) => item.id === id);
    if (!rule) throw new Error("Quy tắc không còn tồn tại.");
    return rule;
  }
}
