import type { ITicketAssignmentCandidate, ITicketRoutingContext } from '../../contracts/ITicketDependencyGateways';
import { normalizeRegionCode } from '@features/supportCore';

export const sameAssignmentKey = (left?: unknown, right?: unknown): boolean =>
  Boolean(left && right && String(left).trim().toLocaleLowerCase() === String(right).trim().toLocaleLowerCase());

export function candidateMatchesIdentity(candidate: ITicketAssignmentCandidate, identity: unknown): boolean {
  return sameAssignmentKey(candidate.userEmail, identity) || sameAssignmentKey(candidate.userId, identity);
}

/** Keep region and expertise on the same capability record. */
export function getAssigneeSupportRegions(
  candidates: readonly ITicketAssignmentCandidate[],
  teamId: unknown,
  assigneeId: unknown,
  context: Pick<ITicketRoutingContext, 'domainKey' | 'specializationKey'>,
): readonly string[] {
  if (!teamId || !assigneeId || !context.domainKey) return [];
  return Array.from(new Set(candidates.filter((candidate) => sameAssignmentKey(candidate.teamId, teamId)
    && candidateMatchesIdentity(candidate, assigneeId)).flatMap((candidate) =>
    (candidate.supportCapabilities || []).filter((capability) => sameAssignmentKey(capability.domainKey, context.domainKey)
      && (!context.specializationKey || sameAssignmentKey(capability.specializationKey, context.specializationKey)))
      .map((capability) => capability.region.trim()).filter(Boolean)))).sort();
}

export function selectAssigneeSupportRegion(regions: readonly string[]): string | undefined {
  return regions.find((region) => ["NORTH", "CENTRAL", "SOUTH"].includes(normalizeRegionCode(region))) || regions[0];
}

/** Match one actual capability pair; never combine a Domain with a different skill. */
export function filterAssignmentCandidates(
  candidates: readonly ITicketAssignmentCandidate[],
  context: Pick<ITicketRoutingContext, 'domainKey' | 'specializationKey'>,
): readonly ITicketAssignmentCandidate[] {
  if (!context.domainKey && !context.specializationKey) return candidates;
  return candidates.filter((candidate) => (!context.specializationKey && context.domainKey
    && candidate.domains?.some((domain) => sameAssignmentKey(domain.value, context.domainKey)))
    || candidate.specializations.some((specialization) =>
    (!context.domainKey || sameAssignmentKey(specialization.domainValue, context.domainKey))
    && (!context.specializationKey || sameAssignmentKey(specialization.value, context.specializationKey))));
}
