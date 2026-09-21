import type {
  IIntakeEmailExclusionCandidate,
  IIntakeEmailExclusionGateway,
  IIntakeEmailExclusionMatchView,
} from "@features/intakeRequest";
import type { IntakeEmailExclusionService } from "@features/intakeEmailExclusions";

export class IntakeEmailExclusionGatewayAdapter
  implements IIntakeEmailExclusionGateway
{
  public constructor(private readonly service: IntakeEmailExclusionService) {}

  public async matchCandidates(
    candidates: readonly IIntakeEmailExclusionCandidate[],
  ): Promise<readonly IIntakeEmailExclusionMatchView[]> {
    return this.service.matchCandidates(candidates);
  }
}
