import type { SupportRegion } from "@features/supportCore";

export const STAFF_SKILL_LEVELS = ["Foundation", "Working", "Advanced", "Expert"] as const;
export type StaffSkillLevel = (typeof STAFF_SKILL_LEVELS)[number];

export interface IStaffSkill {
  id: number;
  email: string;
  displayName: string;
  skillName: string;
  level: StaffSkillLevel;
  regions: readonly SupportRegion[];
  isActive: boolean;
}

export type IStaffSkillDraft = Omit<IStaffSkill, "id">;

export interface IStaffSkillDataSource {
  getAll(): Promise<readonly IStaffSkill[]>;
  save(draft: IStaffSkillDraft, id?: number): Promise<IStaffSkill>;
}
