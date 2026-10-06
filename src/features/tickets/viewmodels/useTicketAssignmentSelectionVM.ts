import * as React from "react";
import { formatRegionDisplay } from "@features/supportCore";
import { useTicketAssignmentCandidatesVM } from "./useTicketAssignmentCandidatesVM";
import { candidateMatchesIdentity, filterAssignmentCandidates, getAssigneeSupportRegions, selectAssigneeSupportRegion } from "../services/policies/TicketAssignmentCandidatePolicy";
import type { TicketCatalogAdapter } from "../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../adapters/TicketRoutingAdapter";
import type {
  ITicketRoutingContext,
  ITicketRoutingSpecializationOption,
  ITicketRoutingTechnologyOption,
  ITicketRoutingTeamMatch,
} from "../contracts/ITicketDependencyGateways";
import type { ITicket } from "../models/ITicket";
import {
  buildTicketRoutingContext,
  resolveTicketRoutingDomainKey,
} from "../services/policies/TicketRoutingContextPolicy";
import { toTicketUserMessage } from "../viewmodels/ticketUserMessage";
import type { ITeamMemberWorkload } from "../components/TicketActionPanel/TicketMemberWorkloadCard";
import { isTicketAssignmentUnchanged, useTicketAssignmentVM, type IAssignmentFormValues } from "../viewmodels/useTicketAssignmentVM";
import { useTicketScopeRecommendationVM } from "../viewmodels/useTicketScopeRecommendationVM";
import { useTicketRoutingTaxonomyVM } from "../viewmodels/useTicketRoutingTaxonomyVM";

const EMPTY_TEAM_MEMBERS: readonly ITeamMemberWorkload[] = [];
const EMPTY_RECOMMENDATION_REASONS: readonly string[] = [];

interface IAssignmentRoutingSelection {
  domainKey: string;
  specializationKey: string;
  technologyKey: string;
}

export interface IAssignmentRecommendationSummary {
  readonly prompt?: string;
  readonly title: string;
  readonly suggestedTeam?: ITicketRoutingTeamMatch;
  readonly suggestedMember?: Pick<ITeamMemberWorkload, "userId" | "userName">;
  readonly suggestedMemberIsLeader: boolean;
  readonly matchReasons: readonly string[];
  readonly isLoading: boolean;
  readonly error?: string;
  readonly conflictMessage?: string;
  readonly conflictReason?: string;
  retry?(): void;
}

const normalizeKey = (value: string | undefined): string => value?.trim() || "";

const sameKey = (left: string | undefined, right: string | undefined): boolean =>
  Boolean(left && right && left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase());

const memberMatchesIdentity = (member: ITeamMemberWorkload, identities: readonly string[]): boolean => {
  const normalized = new Set(identities.map((identity) => identity.trim().toLocaleLowerCase()).filter(Boolean));
  return [String(member.userId), member.userEmail || ""]
    .map((identity) => identity.trim().toLocaleLowerCase())
    .some((identity) => normalized.has(identity));
};

const getMemberEmail = (member: ITeamMemberWorkload): string => {
  const email = member.userEmail?.trim();
  if (email) return email;
  const identity = String(member.userId).trim();
  return identity.includes("@") ? identity : "";
};

const isPrimaryLeader = (member: ITeamMemberWorkload): boolean => {
  const role = member.roleInTeam?.trim().toLocaleLowerCase();
  return role === "primaryleader" || role === "primary leader" || role === "leader";
};

const sortMembersForSuggestion = (left: ITeamMemberWorkload, right: ITeamMemberWorkload): number =>
  Number(!isPrimaryLeader(left)) - Number(!isPrimaryLeader(right))
  || (left.slaRiskCount || 0) - (right.slaRiskCount || 0)
  || left.activeTicketCount - right.activeTicketCount
  || left.userName.localeCompare(right.userName);

export interface ITicketAssignmentStepProps {
  ticket: ITicket;
  availableTeams: readonly { value: string; label: string }[];
  teamMembers?: readonly ITeamMemberWorkload[];
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  routingContext: ITicketRoutingContext;
  isRoutingContextReady?: boolean;
  onInitialLoadComplete?(): void;
  canBackToTriage?: boolean;
  onBackToTriage(): void;
  onSubmitAssignment(values: IAssignmentFormValues): Promise<void> | void;
  /** Renders the existing assignment experience inside another form without its own submit footer. */
  embedded?: boolean;
  onAssignmentChange?(values: IAssignmentFormValues, isReady: boolean, recommendation?: IAssignmentRecommendationSummary): void;
}

export const useTicketAssignmentSelectionVM = ({
  ticket,
  availableTeams,
  teamMembers: fallbackMembers = EMPTY_TEAM_MEMBERS,
  catalogAdapter,
  routingAdapter,
  routingContext,
  isRoutingContextReady,
  onBackToTriage,
  onSubmitAssignment,
}: ITicketAssignmentStepProps) => {
  const isOutOfScope = ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope";
  const assignmentRoutingAdapter = routingAdapter;
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [loadedMembers, setLoadedMembers] = React.useState<readonly ITeamMemberWorkload[]>(fallbackMembers);
  const [membersPending, setIsLoadingMembers] = React.useState(false);
  const [loadedTeamKey, setLoadedTeamKey] = React.useState<string>();
  const [memberError, setMemberError] = React.useState<string>();
  const [routingSelection, setRoutingSelection] = React.useState<IAssignmentRoutingSelection>(() => ({
    domainKey: normalizeKey(routingContext.domainKey),
    specializationKey: normalizeKey(routingContext.specializationKey),
    technologyKey: normalizeKey(routingContext.technologyKey),
  }));
  const memberRequestRef = React.useRef(0);
  const [employeeFirst, setEmployeeFirst] = React.useState(true);
  const [selectedEmployee, setSelectedEmployee] = React.useState(ticket.assigneeEmail || "");
  const [assigneeRoutingRegion, setAssigneeRoutingRegion] = React.useState<string>();
  const waitingForEmployee = employeeFirst && !selectedEmployee;
  const [selectionNotice, setSelectionNotice] = React.useState<string>();
  const [domainTouched, setDomainTouched] = React.useState(false);
  React.useEffect(() => setDomainTouched(false), [ticket.id]);

  const ticketRegion = normalizeKey(routingContext.region);
  const effectiveRegion = employeeFirst ? assigneeRoutingRegion || ticketRegion : ticketRegion;
  const isEffectiveRoutingContextReady = isRoutingContextReady !== false || Boolean(employeeFirst && assigneeRoutingRegion);
  const candidatesVM = useTicketAssignmentCandidatesVM(routingAdapter, ticket.id, ticketRegion, routingContext.projectKey);
  React.useEffect(() => {
    setSelectedEmployee(ticket.assigneeEmail || ""); setEmployeeFirst(true); setAssigneeRoutingRegion(undefined); setSelectionNotice(undefined);
  }, [ticket.id, ticket.assigneeEmail]);

  const routingTaxonomy = useTicketRoutingTaxonomyVM({ routingAdapter: assignmentRoutingAdapter });

  React.useEffect(() => {
    setRoutingSelection({
      domainKey: normalizeKey(routingContext.domainKey),
      specializationKey: normalizeKey(routingContext.specializationKey),
      technologyKey: normalizeKey(routingContext.technologyKey),
    });
  }, [ticket.id, routingContext.domainKey, routingContext.specializationKey, routingContext.technologyKey]);

  React.useEffect(() => {
    if (routingContext.domainKey || routingSelection.domainKey || domainTouched || !employeeFirst || !selectedEmployee
      || candidatesVM.isLoading || routingTaxonomy.isLoading) return;
    const employeeDomains = (routingTaxonomy.taxonomy?.domains || []).filter((domain) =>
      candidatesVM.candidates?.some((candidate) => candidateMatchesIdentity(candidate, selectedEmployee)
        && filterAssignmentCandidates([candidate], { domainKey: domain.value }).length > 0)
    );
    if (employeeDomains.length !== 1) return;
    setRoutingSelection((previous) => previous.domainKey
      ? previous
      : { ...previous, domainKey: employeeDomains[0].value });
  }, [candidatesVM.candidates, candidatesVM.isLoading, domainTouched, employeeFirst, routingContext.domainKey,
    routingSelection.domainKey, routingTaxonomy.isLoading, routingTaxonomy.taxonomy, selectedEmployee]);

  const selectedRegion = React.useMemo(
    () => (routingTaxonomy.taxonomy?.regions || []).find((region) => sameKey(region.value, effectiveRegion)),
    [effectiveRegion, routingTaxonomy.taxonomy],
  );

  const resolvedDomainKey = React.useMemo(
    () => waitingForEmployee ? "" : resolveTicketRoutingDomainKey(routingSelection.specializationKey, routingTaxonomy.taxonomy)
      || routingSelection.domainKey,
    [routingSelection.domainKey, routingSelection.specializationKey, routingTaxonomy.taxonomy, waitingForEmployee],
  );
  const selectedDomain = React.useMemo(
    () => routingTaxonomy.taxonomy?.domains.find((domain) => sameKey(domain.value, resolvedDomainKey)),
    [resolvedDomainKey, routingTaxonomy.taxonomy],
  );
  
  const selectedSpecialization = React.useMemo(
    () => waitingForEmployee ? undefined : routingTaxonomy.taxonomy?.specializations.find((specialization) => sameKey(specialization.value, routingSelection.specializationKey)),
    [routingSelection.specializationKey, routingTaxonomy.taxonomy, waitingForEmployee],
  );

  const selectedTechnology = React.useMemo(
    () => waitingForEmployee ? undefined : routingTaxonomy.taxonomy?.technologies?.find((technology) => sameKey(technology.value, routingSelection.technologyKey)),
    [routingSelection.technologyKey, routingTaxonomy.taxonomy, waitingForEmployee],
  );

  const specializationOptions = React.useMemo<readonly ITicketRoutingSpecializationOption[]>(() => {
    const matchingCandidates = employeeFirst && selectedEmployee
      ? candidatesVM.candidates?.filter((candidate) => candidateMatchesIdentity(candidate, selectedEmployee))
      : undefined;
    const employeeSkills = matchingCandidates && matchingCandidates.length > 0
      ? matchingCandidates.flatMap((candidate) => candidate.specializations.map((item) => item.value.toLocaleLowerCase()))
      : undefined;
    return (routingTaxonomy.taxonomy?.specializations || []).filter((item) =>
      (!routingSelection.domainKey || sameKey(item.domainValue, routingSelection.domainKey))
      && (!employeeSkills || employeeSkills.includes(item.value.toLocaleLowerCase())));
  }, [routingTaxonomy.taxonomy, routingSelection.domainKey, employeeFirst, selectedEmployee, candidatesVM.candidates]);

  const technologyOptions = React.useMemo<readonly ITicketRoutingTechnologyOption[]>(() => {
    if (!routingTaxonomy.taxonomy?.technologies) return [];
    return routingTaxonomy.taxonomy.technologies.filter((item) =>
      (!routingSelection.specializationKey || sameKey(item.specializationValue, routingSelection.specializationKey))
      && (!routingSelection.domainKey || sameKey(item.domainValue, routingSelection.domainKey)));
  }, [routingTaxonomy.taxonomy, routingSelection.specializationKey, routingSelection.domainKey]);

  const filteredCandidates = React.useMemo(() => filterAssignmentCandidates(candidatesVM.candidates || [], {
    domainKey: resolvedDomainKey, specializationKey: waitingForEmployee ? "" : routingSelection.specializationKey,
  }), [candidatesVM.candidates, resolvedDomainKey, routingSelection.specializationKey, waitingForEmployee]);
  const hasCapabilityCriteria = !waitingForEmployee && Boolean(resolvedDomainKey || routingSelection.specializationKey);
  const candidateEligibility = candidatesVM.candidates !== undefined && hasCapabilityCriteria;
  
  const specializationError = routingSelection.specializationKey && (!selectedSpecialization
    || !sameKey(selectedSpecialization.domainValue, selectedDomain?.value))
    ? "Chọn chuyên môn thuộc lĩnh vực đã chọn." : undefined;
  const technologyError = routingSelection.technologyKey && (!selectedTechnology || !selectedSpecialization
    || !sameKey(selectedTechnology.specializationValue, selectedSpecialization.value)
    || !sameKey(selectedTechnology.domainValue, selectedDomain?.value))
    ? "Chọn công nghệ thuộc chuyên môn đã chọn." : undefined;
  const hasValidRoutingSelection = Boolean((effectiveRegion || isOutOfScope) && selectedDomain && !specializationError && !technologyError);
  
  const effectiveRoutingContext = React.useMemo(() => buildTicketRoutingContext({
    ...routingContext,
    region: effectiveRegion || undefined,
    domainKey: resolvedDomainKey || undefined,
    specializationKey: waitingForEmployee ? undefined : routingSelection.specializationKey || undefined,
    technologyKey: waitingForEmployee ? undefined : routingSelection.technologyKey || undefined,
  }), [resolvedDomainKey, routingContext, effectiveRegion, routingSelection.specializationKey, routingSelection.technologyKey, waitingForEmployee]);
  
  const canUseRoutingRecommendation = !routingTaxonomy.isLoading && !routingTaxonomy.error && hasValidRoutingSelection;

  const routing = useTicketScopeRecommendationVM({
    catalogAdapter,
    routingAdapter: assignmentRoutingAdapter,
    routingContext: effectiveRoutingContext,
    isRoutingContextReady: isEffectiveRoutingContextReady && canUseRoutingRecommendation,
  });

  const routingEligibleMemberIdsByTeam = React.useMemo<Readonly<Record<string, readonly string[]>>>(() => {
    if (candidateEligibility) {
      return filteredCandidates.reduce<Record<string, readonly string[]>>((result, candidate) => {
        const key = String(candidate.teamId);
        result[key] = [...(result[key] || []), candidate.userId, candidate.userEmail];
        return result;
      }, {});
    }
    const matches = routing.recommendation?.rankedTeams || [];
    return matches.reduce<Record<string, readonly string[]>>((result, match) => {
      if (match.eligibleMemberIds) result[String(match.teamId)] = match.eligibleMemberIds;
      return result;
    }, {});
  }, [routing.recommendation, candidateEligibility, filteredCandidates]);
  
  const enforceRoutingEligibility = candidateEligibility || Boolean(
    hasValidRoutingSelection
      && routing.recommendation
      && !routing.error
      && !routing.recommendation.requiresManualDispatch,
  );

  const routingRecommendationTeams = React.useMemo(() => {
    const matches = [...(routing.recommendation?.rankedTeams || [])];
    const suggestedTeam = routing.recommendation?.suggestedTeam;
    if (suggestedTeam && !matches.some((team) => String(team.teamId) === String(suggestedTeam.teamId))) {
      matches.unshift(suggestedTeam);
    }
    return matches;
  }, [routing.recommendation]);

  const rankedTeamOrder = React.useMemo(() => {
    const order = new Map<string, number>();
    let rank = 0;
    const allowsManualDispatch = Boolean(routing.recommendation?.requiresManualDispatch);
    routingRecommendationTeams.forEach((team) => {
      if (allowsManualDispatch || team.eligibleMemberIds?.length) order.set(String(team.teamId), rank++);
    });
    return order;
  }, [routing.recommendation?.requiresManualDispatch, routingRecommendationTeams]);
  const shouldFilterTeamOptions = enforceRoutingEligibility;
  const baseTeamOptions = React.useMemo(() => {
    const optionsById = new Map<string, { value: string; label: string }>();
    availableTeams.forEach((team) => optionsById.set(String(team.value), team));
    routingRecommendationTeams.forEach((team) => {
      const key = String(team.teamId);
      if (!optionsById.has(key)) {
        optionsById.set(key, {
          value: key,
          label: `${team.teamName} (${team.teamCode})`,
        });
      }
    });
    return Array.from(optionsById.values());
  }, [availableTeams, routingRecommendationTeams]);
  
  const teamOptions = React.useMemo(() => {
    const teams = baseTeamOptions.filter((team) => {
      if (employeeFirst && selectedEmployee && !filteredCandidates.some((candidate) =>
        String(candidate.teamId) === String(team.value) && candidateMatchesIdentity(candidate, selectedEmployee))) return false;
      if (candidateEligibility) return filteredCandidates.some((candidate) => String(candidate.teamId) === String(team.value));
      return !shouldFilterTeamOptions || rankedTeamOrder.has(String(team.value));
    });

    return [...teams]
      .map((team) => {
        const rank = rankedTeamOrder.get(String(team.value));
        return {
          ...team,
          label: team.label,
          rank: rank === undefined ? Number.MAX_SAFE_INTEGER : rank,
        };
      })
      .sort((left, right) => left.rank - right.rank || left.label.localeCompare(right.label))
      .map(({ rank: _rank, ...team }) => team);
  }, [baseTeamOptions, rankedTeamOrder, routing.error, routingRecommendationTeams, shouldFilterTeamOptions, employeeFirst, selectedEmployee, filteredCandidates, candidateEligibility]);

  const suggestedAssignee = React.useMemo(() => {
    if (routing.suggestedMember) return routing.suggestedMember;
    const suggestedTeamId = routing.recommendation?.suggestedTeam?.teamId;
    if (!suggestedTeamId) return undefined;
    const allowedIds = routingEligibleMemberIdsByTeam[String(suggestedTeamId)] || [];
    const candidates = loadedMembers.filter((member) => String(member.teamId || member.supportTeamId) === String(suggestedTeamId));
    const eligibleCandidates = enforceRoutingEligibility
      ? candidates.filter((member) => memberMatchesIdentity(member, allowedIds))
      : candidates;
    return [...eligibleCandidates].sort(sortMembersForSuggestion)[0];
  }, [enforceRoutingEligibility, loadedMembers, routing.recommendation, routing.suggestedMember, routingEligibleMemberIdsByTeam]);

  const checkAssignmentReadyRef = React.useRef<() => boolean>(() => false);
  const routingCriteriaKey = JSON.stringify([
    effectiveRegion,
    routingContext.projectKey,
    resolvedDomainKey,
    selectedSpecialization?.value || routingSelection.specializationKey,
    selectedTechnology?.value || routingSelection.technologyKey
  ]);

  const vm = useTicketAssignmentVM({
    ticket,
    availableTeams: teamOptions,
    teamMembers: loadedMembers,
    proposedTeamId: employeeFirst ? undefined : routing.recommendation?.suggestedTeam?.teamId,
    proposedAssigneeId: !employeeFirst && suggestedAssignee
      ? getMemberEmail(suggestedAssignee) || suggestedAssignee.userId
      : undefined,
    routingEligibleMemberIdsByTeam,
    enforceRoutingEligibility,
    routingCriteriaKey,
    onSubmitAssignment: (values) => {
      if (!checkAssignmentReadyRef.current()) {
        throw new Error("Chưa đủ điều kiện phân bổ hợp lệ.");
      }
      const assigneeRegions = getAssigneeSupportRegions(candidatesVM.candidates || [],
        values.assignedTeamId, values.primaryAssigneeId, {
          domainKey: resolvedDomainKey, specializationKey: routingSelection.specializationKey,
        });
      return onSubmitAssignment({
        ...values,
        routingRegion: effectiveRoutingContext.region,
        assigneeRegion: selectAssigneeSupportRegion(assigneeRegions),
        routingProjectKey: effectiveRoutingContext.projectKey,
        routingDomainKey: effectiveRoutingContext.domainKey,
        routingSpecializationKey: effectiveRoutingContext.specializationKey || "",
        routingTechnologyKey: effectiveRoutingContext.technologyKey || "",
      });
    },
  });

  const clearAssignmentForRoutingChange = React.useCallback(() => {
    setSelectionNotice("Tiêu chí hỗ trợ đã thay đổi. Hệ thống sẽ kiểm tra lại nhân viên và nhóm đã chọn; chỉ có thể lưu khi còn phù hợp.");
  }, []);

  const handleDomainChange = (value: string): void => {
    setDomainTouched(true);
    if (sameKey(value, routingSelection.domainKey) || (!value && !routingSelection.domainKey)) return;
    setAssigneeRoutingRegion(undefined);
    if (!employeeFirst) vm.resetAssignmentForRoutingChange();
    setSelectionNotice(undefined);
    setRoutingSelection((previous) => ({
      ...previous,
      domainKey: value,
      specializationKey: !value || !sameKey(selectedSpecialization?.domainValue, value) ? "" : previous.specializationKey,
      technologyKey: !value || !sameKey(selectedTechnology?.domainValue, value) ? "" : previous.technologyKey,
    }));
  };

  const routingSpecializationOptions = specializationOptions.map((specialization) => ({
    value: specialization.value,
    label: `${specialization.label} (${specialization.value})`,
  }));

  const routingTechnologyOptions = technologyOptions.map((technology) => ({
    value: technology.value,
    label: `${technology.label} (${technology.value})`,
  }));

  const handleSpecializationChange = React.useCallback((value: string) => {
    const inferredDomainKey = resolveTicketRoutingDomainKey(value, routingTaxonomy.taxonomy);
    if (!sameKey(value, routingSelection.specializationKey)) {
      setAssigneeRoutingRegion(undefined);
      clearAssignmentForRoutingChange();
    }
    setRoutingSelection((previous) => {
      const nextSpec = value;
      // Clear technology if it doesn't match the new specialization
      let nextTech = previous.technologyKey;
      if (nextTech) {
        const techObj = routingTaxonomy.taxonomy?.technologies?.find(t => sameKey(t.value, nextTech));
        if (!techObj || !sameKey(techObj.specializationValue, nextSpec)) {
          nextTech = "";
        }
      }
      return {
        ...previous,
        domainKey: inferredDomainKey || previous.domainKey,
        specializationKey: nextSpec,
        technologyKey: nextTech,
      };
    });
  }, [clearAssignmentForRoutingChange, routingSelection.specializationKey, routingTaxonomy.taxonomy]);

  const handleTechnologyChange = React.useCallback((value: string) => {
    if (!sameKey(value, routingSelection.technologyKey)) clearAssignmentForRoutingChange();
    setRoutingSelection((previous) => {
      let inferredDomain = previous.domainKey;
      let inferredSpec = previous.specializationKey;
      if (value) {
        const techObj = routingTaxonomy.taxonomy?.technologies?.find(t => sameKey(t.value, value));
        if (techObj) {
          inferredDomain = techObj.domainValue;
          inferredSpec = techObj.specializationValue;
        }
      }
      return {
        ...previous,
        domainKey: inferredDomain,
        specializationKey: inferredSpec,
        technologyKey: value,
      };
    });
  }, [clearAssignmentForRoutingChange, routingSelection.technologyKey, routingTaxonomy.taxonomy]);

  const memberTeamKey = String(vm.values.assignedTeamId || "");
  const isLoadingMembers = membersPending || Boolean(catalogAdapter && memberTeamKey && loadedTeamKey !== memberTeamKey);
  React.useEffect(() => {
    const requestId = memberRequestRef.current + 1;
    memberRequestRef.current = requestId;
    const teamId = Number(vm.values.assignedTeamId);
    setMemberError(undefined);
    if (!teamId || !catalogAdapter) {
      setLoadedMembers(teamId ? fallbackMembers : []);
      setLoadedTeamKey(memberTeamKey);
      setIsLoadingMembers(false);
      return;
    }
    setLoadedMembers([]);
    setIsLoadingMembers(true);
    void catalogAdapter.loadTeamMembers(teamId).then((members) => {
      if (memberRequestRef.current === requestId) setLoadedMembers(members);
    }).catch((error: unknown) => {
      if (memberRequestRef.current === requestId) {
        setMemberError(toTicketUserMessage(error, "Không thể tải thành viên của nhóm hỗ trợ."));
      }
    }).finally(() => {
      if (memberRequestRef.current === requestId) {
        setLoadedTeamKey(memberTeamKey);
        setIsLoadingMembers(false);
      }
    });
    return () => { if (memberRequestRef.current === requestId) memberRequestRef.current += 1; };
  }, [catalogAdapter, fallbackMembers, vm.values.assignedTeamId]);

  const assigneeOptions = React.useMemo(() => [...vm.filteredTeamMembers]
    .sort(sortMembersForSuggestion)
    .map((member) => {
      const email = getMemberEmail(member);
      const roleLabel = isPrimaryLeader(member) ? " · Trưởng nhóm" : "";
      return {
        value: email || String(member.userId),
        label: `${member.userName}${email ? ` (${email})` : ""}${roleLabel}`,
      };
    }), [vm.filteredTeamMembers]);
  const selectedTeamLabel = teamOptions.find((team) => String(team.value) === String(vm.values.assignedTeamId))?.label || "Chưa chọn";
  const selectedAssignee = loadedMembers.find((member) => memberMatchesIdentity(member, [String(vm.values.primaryAssigneeId)]));
  const selectedAssigneeLabel = selectedAssignee
    ? `${selectedAssignee.userName}${getMemberEmail(selectedAssignee) ? ` (${getMemberEmail(selectedAssignee)})` : ""}`
    : "Chưa chọn";
  const selectedCollaboratorNames = loadedMembers
    .filter((member) => vm.values.collaboratorIds.some((id) => memberMatchesIdentity(member, [String(id)])))
    .map((member) => member.userName)
    .join(", ") || "Chưa chọn";

  const handleSelectAssignee = (member: ITeamMemberWorkload): void => {
    const assigneeId = getMemberEmail(member) || String(member.userId);
    vm.updateField("primaryAssigneeId", assigneeId);
  };
  const isRoutingScopeBlocking = routingTaxonomy.isLoading || Boolean(routingTaxonomy.error)
    || !hasValidRoutingSelection;
  const candidateReadBlocking = (employeeFirst || hasCapabilityCriteria)
    && (candidatesVM.isLoading || Boolean(candidatesVM.error));
  const selectedEmployeeMatches = !employeeFirst || Boolean(selectedEmployee
    && sameKey(selectedEmployee, String(vm.values.primaryAssigneeId))
    && filteredCandidates.some((candidate) => candidateMatchesIdentity(candidate, selectedEmployee)
      && String(candidate.teamId) === String(vm.values.assignedTeamId)));
  const existingAssignmentUnchanged = Boolean(effectiveRoutingContext.domainKey) && isTicketAssignmentUnchanged(ticket, {
    ...vm.values,
    routingDomainKey: effectiveRoutingContext.domainKey,
    routingSpecializationKey: effectiveRoutingContext.specializationKey || "",
    routingTechnologyKey: effectiveRoutingContext.technologyKey || "",
  });
  const isAssignmentReady = existingAssignmentUnchanged || (isEffectiveRoutingContextReady && vm.isValidToSubmit
    && !isRoutingScopeBlocking && !candidateReadBlocking && !isLoadingMembers && selectedEmployeeMatches
    && !routing.isLoading && !routing.error);
  checkAssignmentReadyRef.current = () => isAssignmentReady;
  const effectiveRegionLabel = !isEffectiveRoutingContextReady || routingTaxonomy.isLoading
    ? "Đang tải khu vực..."
    : (selectedRegion?.label || (effectiveRegion ? formatRegionDisplay(effectiveRegion) : "Chưa xác định"));
  const supportRegions = getAssigneeSupportRegions(candidatesVM.candidates || [],
    vm.values.assignedTeamId, vm.values.primaryAssigneeId, {
      domainKey: resolvedDomainKey, specializationKey: routingSelection.specializationKey,
    });
  const assigneeRegion = selectAssigneeSupportRegion(supportRegions);
  React.useEffect(() => {
    if (candidatesVM.isLoading) return;
    const nextRegion = employeeFirst ? assigneeRegion : undefined;
    setAssigneeRoutingRegion((current) => current === nextRegion ? current : nextRegion);
  }, [assigneeRegion, candidatesVM.isLoading, employeeFirst]);
  const assigneeSupportRegionLabel = routingTaxonomy.isLoading || candidatesVM.isLoading
    ? "Đang tải khu vực hỗ trợ..."
    : candidatesVM.error ? "Không thể tải khu vực hỗ trợ"
    : !vm.values.assignedTeamId || !vm.values.primaryAssigneeId ? "—"
    : supportRegions.length ? supportRegions.map(formatRegionDisplay).join(", ") : "Chưa có thông tin khu vực hỗ trợ";
  const assigneeSupportRegionHint = assigneeSupportRegionLabel === "—"
    ? "Hiển thị sau khi chọn nhân viên" : undefined;
  const collaboratorPlaceholderHint = !vm.values.assignedTeamId
    ? "Hiển thị sau khi chọn nhóm phụ trách" : undefined;
  const collaboratorEmptyMessage = !vm.values.assignedTeamId
    ? "Chọn nhóm phụ trách để xem người phối hợp."
    : isLoadingMembers ? "Đang tải người phối hợp..."
    : memberError ? "Không thể tải người phối hợp."
    : "Không có thành viên khả dụng khác trong nhóm.";
  const selectedScopeLabel = [effectiveRegionLabel, selectedDomain?.label, selectedSpecialization?.label, selectedTechnology?.label]
    .filter((label) => label && label !== "Chưa xác định").join(" · ") || "Phân bổ thủ công, không lọc năng lực";
  const suggested = hasValidRoutingSelection && !routing.isLoading && !routing.error
    ? routing.recommendation?.suggestedTeam : undefined;

  const employeeOptions = Array.from(new Map(filteredCandidates.filter((candidate) =>
    baseTeamOptions.some((team) => String(team.value) === String(candidate.teamId)))
    .map((candidate) => [candidate.userEmail.toLocaleLowerCase(), {
      value: candidate.userEmail, label: `${candidate.userName} (${candidate.userEmail})`,
    }])).values()).sort((a, b) => a.label.localeCompare(b.label));
  const handleEmployeeChange = (value: string): void => {
    if (sameKey(value, selectedEmployee) || (!value && !selectedEmployee)) return;
    setSelectedEmployee(value);
    setAssigneeRoutingRegion(undefined);

    if (!value) {
      setRoutingSelection((previous) => ({ ...previous, domainKey: "", specializationKey: "", technologyKey: "" }));
      vm.resetAssignmentForRoutingChange();
      vm.updateField("assignedTeamId", "");
      vm.updateField("primaryAssigneeId", "");
      setSelectionNotice(undefined);
      return;
    }

    const matchingCandidates = (candidatesVM.candidates || []).filter((candidate) =>
      candidateMatchesIdentity(candidate, value)
    );
    const employeeTeams = baseTeamOptions.filter((team) =>
      matchingCandidates.some((candidate) => String(candidate.teamId) === String(team.value))
    );
    const autoTeamId = employeeTeams.length === 1 ? String(employeeTeams[0].value) : "";

    const employeeDomains = (routingTaxonomy.taxonomy?.domains || []).filter((domain) =>
      candidatesVM.candidates?.some((candidate) =>
        candidateMatchesIdentity(candidate, value) &&
        filterAssignmentCandidates([candidate], { domainKey: domain.value }).length > 0
      )
    );
    const autoDomainKey = employeeDomains.length === 1 ? employeeDomains[0].value : "";

    setRoutingSelection((previous) => ({
      ...previous,
      domainKey: autoDomainKey,
      specializationKey: "",
      technologyKey: "",
    }));
    vm.resetAssignmentForRoutingChange();
    vm.updateField("assignedTeamId", autoTeamId);
    vm.updateField("primaryAssigneeId", value);

    if (autoTeamId && autoDomainKey) {
      setSelectionNotice("Đã tự động điền nhóm phụ trách và lĩnh vực duy nhất của nhân viên.");
    } else if (autoTeamId) {
      setSelectionNotice("Đã tự động điền nhóm phụ trách. Vui lòng chọn lĩnh vực phù hợp.");
    } else if (autoDomainKey) {
      setSelectionNotice("Đã tự động điền lĩnh vực. Vui lòng chọn nhóm tham gia của nhân viên.");
    } else {
      setSelectionNotice("Đã chọn nhân viên. Hãy chọn nhóm tham gia và lĩnh vực phù hợp; hệ thống không tự chọn thay.");
    }
  };
  const handleTeamChange = (value: string): void => {
    if (employeeFirst) setAssigneeRoutingRegion(undefined);
    vm.updateField("assignedTeamId", value);
    if (employeeFirst && selectedEmployee) vm.updateField("primaryAssigneeId", selectedEmployee);
  };
  const handleModeChange = (value: string): void => {
    const next = value === "employee";
    if (next === employeeFirst) return;
    setEmployeeFirst(next); setSelectedEmployee(""); setAssigneeRoutingRegion(undefined);
    if (next) setRoutingSelection((previous) => ({ ...previous, domainKey: "", specializationKey: "", technologyKey: "" }));
    vm.resetAssignmentForRoutingChange(); setSelectionNotice(undefined);
  };
  const handleAssigneeChange = (value: string): void => {
    const member = vm.filteredTeamMembers.find((candidate) => memberMatchesIdentity(candidate, [value]));
    if (member) handleSelectAssignee(member);
    else vm.updateField("primaryAssigneeId", value || "");
  };
  const handleWorkloadChange = (userId: string | number): void => {
    const member = vm.filteredTeamMembers.find((candidate) => String(candidate.userId) === String(userId));
    if (member) {
      if (employeeFirst) {
        setSelectedEmployee(getMemberEmail(member) || String(member.userId));
        setAssigneeRoutingRegion(undefined);
      }
      handleSelectAssignee(member);
    }
  };
  const domainOptions = [{ value: "", label: "Chọn lĩnh vực..." },
    ...(routingTaxonomy.taxonomy?.domains || []).filter((domain) => !employeeFirst || !selectedEmployee
      || !candidatesVM.candidates
      || candidatesVM.candidates.length === 0
      || candidatesVM.candidates.some((candidate) => candidateMatchesIdentity(candidate, selectedEmployee)
        && filterAssignmentCandidates([candidate], { domainKey: domain.value }).length > 0))
      .map((domain) => ({ value: domain.value, label: domain.label }))];
  const selectionError = employeeFirst && selectedEmployee && !employeeOptions.some((option) => sameKey(option.value, selectedEmployee))
    ? "Nhân viên đã chọn không còn phù hợp với tiêu chí hiện tại. Hãy đổi tiêu chí hoặc chọn nhân viên khác." : undefined;
  const eligibilityMessage = !candidateReadBlocking && !isLoadingMembers && vm.values.assignedTeamId
    && (!teamOptions.some((team) => String(team.value) === String(vm.values.assignedTeamId))
      || (vm.values.primaryAssigneeId && !vm.filteredTeamMembers.some((member) => memberMatchesIdentity(member, [String(vm.values.primaryAssigneeId)]))))
    ? "Nhóm hoặc người xử lý đã chọn không còn phù hợp. Vui lòng chọn lại từ danh sách hiện tại trước khi xác nhận." : undefined;

  const blockingReason = !isEffectiveRoutingContextReady ? "Đang tải thông tin khu vực của phiếu."
    : routingTaxonomy.isLoading ? "Đang tải danh mục lĩnh vực."
    : routingTaxonomy.error ? "Không tải được danh mục. Hãy thử lại."
    : !routingTaxonomy.taxonomy ? "Chưa có danh mục lĩnh vực để phân bổ."
    : waitingForEmployee ? "Chọn nhân viên để tiếp tục phân bổ."
    : !selectedDomain ? "Chọn lĩnh vực để tìm nhân sự phù hợp."
    : specializationError || technologyError || (!effectiveRegion && !isOutOfScope ? "Chưa xác định khu vực của phiếu." : undefined)
      || (candidateReadBlocking ? candidatesVM.error || "Đang kiểm tra nhân sự phù hợp." : undefined)
      || (routing.isLoading ? "Đang tải gợi ý phân bổ." : routing.error)
      || (isLoadingMembers ? "Đang tải thành viên của nhóm." : memberError)
      || selectionError || eligibilityMessage
      || (!vm.values.assignedTeamId ? "Chọn nhóm phụ trách." : undefined)
      || (!vm.values.primaryAssigneeId ? "Chọn nhân viên phụ trách." : undefined)
      || (!vm.isValidToSubmit ? "Kiểm tra các trường bắt buộc trước khi xác nhận." : undefined);
  const hasRoutingConflict = Boolean(routing.recommendation?.isConflict);
  const routingConflictMessage = React.useMemo(() => {
    if (!hasRoutingConflict) return undefined;
    if (routingRecommendationTeams.length < 2) {
      return "Hệ thống chưa xác định được nhóm phù hợp nhất. Vui lòng chọn một nhóm phụ trách để tiếp tục phân công.";
    }
    return `Hệ thống tìm thấy ${routingRecommendationTeams.length} nhóm có mức độ phù hợp tương đương. Vui lòng chọn một nhóm phụ trách để tiếp tục phân công.`;
  }, [hasRoutingConflict, routingRecommendationTeams]);
  const recommendationTitle = blockingReason && (!hasValidRoutingSelection || routing.isLoading || routing.error || candidateReadBlocking)
    ? blockingReason : hasRoutingConflict ? "Cần chọn nhóm hỗ trợ"
    : suggested ? `${suggested.teamName} (${suggested.teamCode})`
    : "Chưa có nhóm được gợi ý";
  const recommendationPrompt = !selectedDomain && blockingReason === "Chọn lĩnh vực để tìm nhân sự phù hợp."
    ? "Chọn lĩnh vực để xem nhóm và nhân viên phù hợp." : undefined;
  const assignmentRecommendation: IAssignmentRecommendationSummary = {
    prompt: recommendationPrompt,
    title: recommendationTitle,
    suggestedTeam: suggested,
    suggestedMember: !employeeFirst && suggestedAssignee
      ? { userId: suggestedAssignee.userId, userName: suggestedAssignee.userName }
      : undefined,
    suggestedMemberIsLeader: !employeeFirst && Boolean(suggestedAssignee && isPrimaryLeader(suggestedAssignee)),
    matchReasons: suggested?.matchReasons || EMPTY_RECOMMENDATION_REASONS,
    isLoading: routingTaxonomy.isLoading || routing.isLoading || (candidateReadBlocking && !candidatesVM.error),
    error: routing.error,
    conflictMessage: hasValidRoutingSelection && !routing.isLoading && !routing.error && hasRoutingConflict
      ? routingConflictMessage : undefined,
    conflictReason: hasValidRoutingSelection && !routing.isLoading && !routing.error && !hasRoutingConflict
      ? routing.recommendation?.conflictReason : undefined,
    retry: routing.retry,
  };
  const showNoMatchingTeams = hasValidRoutingSelection && !candidatesVM.isLoading && !candidatesVM.error
    && !routing.isLoading && !routing.error && teamOptions.length === 0;
  // Missing user criteria is an idle form, not an initial network request.
  // The form can render while the optional routing recommendation is still loading.
  // isAssignmentReady continues to block submission until the recommendation/error state settles.
  const isInitialLoading = !routingTaxonomy.error && !candidatesVM.error && !routing.error && !memberError && (
    routingTaxonomy.isLoading || candidatesVM.isLoading || isLoadingMembers
  );
  const assignmentValues: IAssignmentFormValues = {
    ...vm.values,
    routingRegion: effectiveRoutingContext.region,
    assigneeRegion,
    routingProjectKey: effectiveRoutingContext.projectKey,
    routingDomainKey: effectiveRoutingContext.domainKey,
    routingSpecializationKey: effectiveRoutingContext.specializationKey || "",
    routingTechnologyKey: effectiveRoutingContext.technologyKey || "",
  };
  return {
    isInitialLoading,
    domainError: domainTouched && !selectedDomain ? "Vui lòng chọn lĩnh vực." : undefined,
    blockingReason, recommendationTitle, recommendationPrompt, routingConflictMessage, collaboratorEmptyMessage, assigneeSupportRegionHint,
    collaboratorPlaceholderHint,
    showNoMatchingTeams, specializationError, technologyError,
    waitingForEmployee,
    showAssignmentDetails: !waitingForEmployee,
    showTeamDetails: !employeeFirst || Boolean(selectedEmployee && vm.values.assignedTeamId), assignmentValues, assignmentRecommendation,
    vm, isOutOfScope, isConfirmOpen, setIsConfirmOpen, routingTaxonomy, routing,
    assignmentRoutingAdapter, hasValidRoutingSelection, routingSelection, effectiveRegionLabel, assigneeSupportRegionLabel,
    routingSpecializationOptions, routingTechnologyOptions,
    handleSpecializationChange, handleTechnologyChange, teamOptions,
    assigneeOptions, memberError, isLoadingMembers, selectedScopeLabel, suggested, suggestedAssignee,
    suggestedAssigneeIsLeader: suggestedAssignee ? isPrimaryLeader(suggestedAssignee) : false,
    isAssignmentReady, selectedTeamLabel, selectedAssigneeLabel, selectedCollaboratorNames,
    employeeFirst, selectedEmployee, employeeOptions, handleEmployeeChange, handleTeamChange, handleModeChange,
    handleAssigneeChange, handleWorkloadChange,
    domainOptions, handleDomainChange, candidatesVM, selectionNotice, selectionError, eligibilityMessage,
  };
};
