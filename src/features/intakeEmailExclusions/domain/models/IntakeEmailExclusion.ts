export type IntakeEmailExclusionMatchType = "Email" | "Domain";

export interface IIntakeEmailExclusionRule {
  readonly id: number;
  readonly matchType: IntakeEmailExclusionMatchType;
  readonly value: string;
  readonly isActive: boolean;
  readonly note?: string;
  readonly normalizedKey: string;
  readonly createdAt?: Date;
  readonly createdBy?: string;
  readonly modifiedAt?: Date;
  readonly modifiedBy?: string;
}

export interface IIntakeEmailExclusionDraft {
  readonly matchType: IntakeEmailExclusionMatchType;
  readonly value: string;
  readonly isActive: boolean;
  readonly note?: string;
}

export interface INormalizedIntakeEmailExclusionDraft
  extends IIntakeEmailExclusionDraft {
  readonly normalizedKey: string;
}

export interface IIntakeEmailExclusionCandidate {
  readonly id: number;
  readonly senderEmail: string;
}

export interface IIntakeEmailExclusionMatch {
  readonly intakeId: number;
  readonly ruleId: number;
  readonly matchType: IntakeEmailExclusionMatchType;
  readonly value: string;
  readonly label: string;
}
