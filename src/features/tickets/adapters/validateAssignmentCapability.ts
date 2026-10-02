import type { ITicketAssignmentEligibilityDecision, ITicketRoutingGateway } from '../contracts/ITicketDependencyGateways';
import {
  candidateMatchesIdentity,
  filterAssignmentCandidates,
  getAssigneeSupportRegions,
  selectAssigneeSupportRegion,
} from '../services/policies/TicketAssignmentCandidatePolicy';

/** Recheck explicit criteria at command time, including partial OutOfScope filters. */
export async function validateAssignmentCapability(
  gateway: ITicketRoutingGateway | undefined,
  input: { teamId: number; assigneeId: string; routingRegion?: string; routingProjectKey?: string;
    routingDomainKey?: string; routingSpecializationKey?: string; routingTechnologyKey?: string },
): Promise<ITicketAssignmentEligibilityDecision | undefined> {
  if (!input.routingDomainKey && !input.routingSpecializationKey && !input.routingTechnologyKey) return undefined;
  if (input.routingTechnologyKey) {
    if (!input.routingDomainKey || !input.routingSpecializationKey) {
      return { allowed: false, reason: 'Chọn Lĩnh vực và Chuyên môn trước khi chọn Công nghệ.' };
    }
    const taxonomy = await gateway?.getRoutingTaxonomy?.();
    const same = (a: string | undefined, b: string | undefined): boolean =>
      Boolean(a && b && a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase());
    const technology = taxonomy?.technologies?.find((item) => same(item.value, input.routingTechnologyKey));
    const specialization = taxonomy?.specializations.find((item) => same(item.value, input.routingSpecializationKey));
    if (!technology || !specialization || !same(technology.specializationValue, specialization.value)
      || !same(technology.domainValue, input.routingDomainKey) || !same(specialization.domainValue, input.routingDomainKey)) {
      return { allowed: false, reason: 'Công nghệ không còn hợp lệ hoặc không thuộc Lĩnh vực/Chuyên môn đã chọn.' };
    }
  }
  if (!gateway?.getAssignmentCandidates) {
    if (input.routingRegion && input.routingDomainKey && input.routingSpecializationKey) return undefined;
    return { allowed: false, reason: 'Chưa có nguồn kiểm tra năng lực theo tiêu chí đã chọn.' };
  }
  const context = { region: input.routingRegion, projectKey: input.routingProjectKey,
    domainKey: input.routingDomainKey, specializationKey: input.routingSpecializationKey,
    technologyKey: input.routingTechnologyKey };
  
  const candidates = filterAssignmentCandidates(await gateway.getAssignmentCandidates(context), context);
  const allowed = candidates.some((candidate) => candidate.teamId === input.teamId
    && candidateMatchesIdentity(candidate, input.assigneeId));
  const assigneeRegion = allowed
    ? selectAssigneeSupportRegion(getAssigneeSupportRegions(candidates, input.teamId, input.assigneeId, context))
    : undefined;
  return {
    allowed,
    ...(assigneeRegion ? { assigneeRegion } : {}),
    reason: allowed ? undefined : 'Người xử lý không còn thuộc nhóm hoặc không đủ năng lực theo tiêu chí đã chọn.',
  };
}
