export interface IIntakeEmailExclusionCandidate {
  readonly id: number;
  readonly senderEmail: string;
}

export interface IIntakeEmailExclusionMatchView {
  readonly intakeId: number;
  readonly ruleId: number;
  readonly matchType: "Email" | "Domain";
  readonly value: string;
  readonly label: string;
}

export interface IIntakeEmailExclusionGateway {
  matchCandidates(
    candidates: readonly IIntakeEmailExclusionCandidate[],
  ): Promise<readonly IIntakeEmailExclusionMatchView[]>;
}
