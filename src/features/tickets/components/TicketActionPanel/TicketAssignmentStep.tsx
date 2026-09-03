import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert";
import { Modal } from "@core/ui/Modal";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type {
  ITicketRoutingContext,
  ITicketRoutingRegionOption,
  ITicketRoutingSpecializationOption,
} from "../../contracts/ITicketDependencyGateways";
import type { ITicket } from "../../models/ITicket";
import {
  buildTicketRoutingContext,
  resolveTicketRoutingDomainKey,
} from "../../services/policies/TicketRoutingContextPolicy";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import { TicketMemberWorkloadCard, type ITeamMemberWorkload } from "./TicketMemberWorkloadCard";
import { useTicketAssignmentVM, type IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import { useTicketScopeRecommendationVM } from "../../viewmodels/useTicketScopeRecommendationVM";
import { useTicketRoutingTaxonomyVM } from "../../viewmodels/useTicketRoutingTaxonomyVM";
import styles from "../../styles/TicketActionPanel.module.scss";

const EMPTY_TEAM_MEMBERS: readonly ITeamMemberWorkload[] = [];

interface IAssignmentRoutingSelection {
  region: string;
  domainKey: string;
  specializationKey: string;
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
  onBackToTriage(): void;
  onSubmitAssignment(values: IAssignmentFormValues): Promise<void> | void;
}

export const TicketAssignmentStep: React.FC<ITicketAssignmentStepProps> = ({
  ticket,
  availableTeams,
  teamMembers: fallbackMembers = EMPTY_TEAM_MEMBERS,
  catalogAdapter,
  routingAdapter,
  routingContext,
  isRoutingContextReady,
  onBackToTriage,
  onSubmitAssignment,
}) => {
  const isOutOfScope = ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope";
  const assignmentRoutingAdapter = isOutOfScope ? undefined : routingAdapter;
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [loadedMembers, setLoadedMembers] = React.useState<readonly ITeamMemberWorkload[]>(fallbackMembers);
  const [isLoadingMembers, setIsLoadingMembers] = React.useState(false);
  const [memberError, setMemberError] = React.useState<string>();
  const [routingSelection, setRoutingSelection] = React.useState<IAssignmentRoutingSelection>(() => ({
    region: normalizeKey(routingContext.region),
    domainKey: normalizeKey(routingContext.domainKey),
    specializationKey: normalizeKey(routingContext.specializationKey),
  }));
  const memberRequestRef = React.useRef(0);

  const routingTaxonomy = useTicketRoutingTaxonomyVM({ routingAdapter: assignmentRoutingAdapter });

  React.useEffect(() => {
    setRoutingSelection({
      region: normalizeKey(routingContext.region),
      domainKey: normalizeKey(routingContext.domainKey),
      specializationKey: normalizeKey(routingContext.specializationKey),
    });
  }, [ticket.id, routingContext.region, routingContext.domainKey, routingContext.specializationKey]);

  const selectedRegion = React.useMemo(
    () => (routingTaxonomy.taxonomy?.regions || []).find((region) => sameKey(region.value, routingSelection.region)),
    [routingSelection.region, routingTaxonomy.taxonomy],
  );

  const selectedSpecialization = React.useMemo(
    () => routingTaxonomy.taxonomy?.specializations.find((specialization) => sameKey(specialization.value, routingSelection.specializationKey)),
    [routingSelection.specializationKey, routingTaxonomy.taxonomy],
  );
  const resolvedDomainKey = React.useMemo(
    () => resolveTicketRoutingDomainKey(routingSelection.specializationKey, routingTaxonomy.taxonomy)
      || routingSelection.domainKey,
    [routingSelection.domainKey, routingSelection.specializationKey, routingTaxonomy.taxonomy],
  );
  const selectedDomain = React.useMemo(
    () => routingTaxonomy.taxonomy?.domains.find((domain) => sameKey(domain.value, resolvedDomainKey)),
    [resolvedDomainKey, routingTaxonomy.taxonomy],
  );
  const specializationOptions = React.useMemo<readonly ITicketRoutingSpecializationOption[]>(() => {
    return routingTaxonomy.taxonomy?.specializations || [];
  }, [routingTaxonomy.taxonomy]);
  const hasValidRoutingSelection = Boolean(
    routingSelection.region
      && selectedDomain
      && selectedSpecialization
      && selectedSpecialization.domainValue.toLocaleLowerCase() === selectedDomain.value.toLocaleLowerCase(),
  );
  const effectiveRoutingContext = React.useMemo(() => buildTicketRoutingContext({
    ...routingContext,
    region: routingSelection.region || undefined,
    domainKey: resolvedDomainKey || undefined,
    specializationKey: routingSelection.specializationKey || undefined,
  }), [resolvedDomainKey, routingContext, routingSelection.region, routingSelection.specializationKey]);
  const canUseRoutingRecommendation = !assignmentRoutingAdapter
    || (!routingTaxonomy.isLoading && (!routingTaxonomy.taxonomy || hasValidRoutingSelection));

  React.useEffect(() => {
    if (!routingTaxonomy.taxonomy) return;
    const inferredDomainKey = resolveTicketRoutingDomainKey(
      routingSelection.specializationKey,
      routingTaxonomy.taxonomy,
    );
    if (!inferredDomainKey) {
      if (routingSelection.domainKey) {
        setRoutingSelection((previous) => ({ ...previous, domainKey: "" }));
      }
      return;
    }
    if (!sameKey(routingSelection.domainKey, inferredDomainKey)) {
      setRoutingSelection((previous) => ({ ...previous, domainKey: inferredDomainKey }));
    }
  }, [routingSelection.domainKey, routingSelection.specializationKey, routingTaxonomy.taxonomy]);

  const routing = useTicketScopeRecommendationVM({
    catalogAdapter,
    routingAdapter: assignmentRoutingAdapter,
    routingContext: effectiveRoutingContext,
    isRoutingContextReady: isRoutingContextReady !== false && canUseRoutingRecommendation,
  });

  const routingEligibleMemberIdsByTeam = React.useMemo<Readonly<Record<string, readonly string[]>>>(() => {
    const matches = routing.recommendation?.rankedTeams || [];
    return matches.reduce<Record<string, readonly string[]>>((result, match) => {
      if (match.eligibleMemberIds) result[String(match.teamId)] = match.eligibleMemberIds;
      return result;
    }, {});
  }, [routing.recommendation]);
  const enforceRoutingEligibility = Boolean(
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
    const teams = shouldFilterTeamOptions
      ? baseTeamOptions.filter((team) => rankedTeamOrder.has(String(team.value)))
      : baseTeamOptions;

    return [...teams]
      .map((team) => {
      const match = routingRecommendationTeams.find((candidate) => String(candidate.teamId) === String(team.value));
      const rank = rankedTeamOrder.get(String(team.value));
      return {
        ...team,
        label: match && rank !== undefined
          ? `${team.label} · Hạng ${rank + 1} · Ưu tiên ${match.highestPriority}`
          : team.label,
        rank: rank === undefined ? Number.MAX_SAFE_INTEGER : rank,
      };
      })
      .sort((left, right) => left.rank - right.rank || left.label.localeCompare(right.label))
      .map(({ rank: _rank, ...team }) => team);
  }, [baseTeamOptions, rankedTeamOrder, routing.error, routingRecommendationTeams, shouldFilterTeamOptions]);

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

  const vm = useTicketAssignmentVM({
    ticket,
    availableTeams: teamOptions,
    teamMembers: loadedMembers,
    proposedTeamId: routing.recommendation?.suggestedTeam?.teamId,
    proposedAssigneeId: suggestedAssignee
      ? getMemberEmail(suggestedAssignee) || suggestedAssignee.userId
      : undefined,
    routingEligibleMemberIdsByTeam,
    enforceRoutingEligibility,
    onSubmitAssignment: (values) => onSubmitAssignment({
      ...values,
      routingRegion: effectiveRoutingContext.region,
      routingProjectKey: effectiveRoutingContext.projectKey,
      routingDomainKey: effectiveRoutingContext.domainKey,
      routingSpecializationKey: effectiveRoutingContext.specializationKey,
    }),
  });

  const clearAssignmentForRoutingChange = React.useCallback(() => {
    vm.resetAssignmentForRoutingChange();
  }, [vm]);

  const handleRegionChange = React.useCallback((value: string) => {
    if (!sameKey(value, routingSelection.region)) clearAssignmentForRoutingChange();
    setRoutingSelection((previous) => ({ ...previous, region: value }));
  }, [clearAssignmentForRoutingChange, routingSelection.region]);

  const handleSpecializationChange = React.useCallback((value: string) => {
    const inferredDomainKey = resolveTicketRoutingDomainKey(value, routingTaxonomy.taxonomy);
    if (!sameKey(value, routingSelection.specializationKey)) clearAssignmentForRoutingChange();
    setRoutingSelection((previous) => ({
      ...previous,
      domainKey: inferredDomainKey || "",
      specializationKey: value,
    }));
  }, [clearAssignmentForRoutingChange, routingSelection.specializationKey, routingTaxonomy.taxonomy]);

  React.useEffect(() => {
    const requestId = memberRequestRef.current + 1;
    memberRequestRef.current = requestId;
    const teamId = Number(vm.values.assignedTeamId);
    setMemberError(undefined);
    if (!teamId || !catalogAdapter) {
      setLoadedMembers(teamId ? fallbackMembers : []);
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
      if (memberRequestRef.current === requestId) setIsLoadingMembers(false);
    });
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

  const regionOptions = React.useMemo<readonly ITicketRoutingRegionOption[]>(() => {
    const configuredRegions = routingTaxonomy.taxonomy?.regions || [];
    if (routingSelection.region && !configuredRegions.some((region) => sameKey(region.value, routingSelection.region))) {
      return [
        { value: routingSelection.region, label: `${routingSelection.region} (theo Ticket)` },
        ...configuredRegions,
      ];
    }
    return configuredRegions;
  }, [routingSelection.region, routingTaxonomy.taxonomy]);
  const routingRegionOptions = regionOptions.map((region) => ({
    value: region.value,
    label: region.label,
  }));
  const routingSpecializationOptions = specializationOptions.map((specialization) => ({
    value: specialization.value,
    label: `${specialization.label} (${specialization.value})`,
  }));
  const isRoutingScopeBlocking = Boolean(
    assignmentRoutingAdapter && (
      routingTaxonomy.isLoading
        || (routingTaxonomy.taxonomy && !hasValidRoutingSelection)
    ),
  );
  const isAssignmentReady = vm.isValidToSubmit && !isRoutingScopeBlocking;
  const selectedScopeLabel = routingSelection.region && selectedDomain && selectedSpecialization
    ? `${selectedRegion?.label || routingSelection.region} · ${selectedSpecialization.label}`
    : "Chưa chọn";
  const suggested = routing.recommendation?.suggestedTeam;

  return (
    <div className={styles.stepContentBox}>
      <div className={styles.triageStepCard}>
        <h5>2. Phân bổ nhân sự</h5>

        <div className={styles.formGrid}>
          {isOutOfScope ? (
            <div className={styles.fullWidth}>
              <InlineAlert
                type="info"
                message="Ticket ngoài phạm vi vẫn được phép xử lý. Hãy phân bổ thủ công Nhóm xử lý và Người xử lý chính; không yêu cầu Khu vực hoặc Chuyên môn."
              />
            </div>
          ) : (
            <>
              <div className={styles.fullWidth}>
                <div className={styles.routingScopeHeader}>
                  <strong>Phạm vi Ticket</strong>
                  <span>Chọn Khu vực và Chuyên môn để tự động tìm Nhóm ưu tiên và nhân sự phù hợp.</span>
                </div>
              </div>
              <div className={styles.fieldBlock}>
                <DropdownField
                  disabled={vm.isSubmitting}
                  label="Khu vực Ticket"
                  onChange={handleRegionChange}
                  options={[...routingRegionOptions]}
                  placeholder={routingTaxonomy.isLoading ? "Đang tải khu vực..." : "Chọn khu vực..."}
                  required
                  searchable
                  value={routingSelection.region}
                />
              </div>
              <div className={styles.fieldBlock}>
                <DropdownField
                  disabled={vm.isSubmitting}
                  label="Chuyên môn Ticket"
                  onChange={handleSpecializationChange}
                  options={[...routingSpecializationOptions]}
                  placeholder={routingTaxonomy.isLoading ? "Đang tải chuyên môn..." : "Chọn chuyên môn..."}
                  required
                  searchable
                  value={routingSelection.specializationKey}
                />
              </div>
            </>
          )}
          <div className={styles.fieldBlock}>
            <DropdownField
              disabled={vm.isSubmitting}
              error={vm.errors.assignedTeamId}
              label="Nhóm xử lý chính"
              onChange={(value) => vm.updateField("assignedTeamId", value || "")}
              options={[...teamOptions]}
              placeholder="Chọn nhóm hỗ trợ xử lý..."
              required
              searchable
              value={String(vm.values.assignedTeamId)}
            />
          </div>
          <div className={styles.fieldBlock}>
            <DropdownField
              error={vm.errors.primaryAssigneeId || memberError}
              label="Người xử lý chính"
              onChange={(value) => {
                const member = vm.filteredTeamMembers.find((candidate) => memberMatchesIdentity(candidate, [value]));
                if (member) handleSelectAssignee(member);
                else vm.updateField("primaryAssigneeId", value || "");
              }}
              options={[...assigneeOptions]}
              placeholder={isLoadingMembers ? "Đang tải thành viên..." : "Chọn người xử lý chính..."}
              required
              searchable
              searchPlaceholder="Tìm theo tên hoặc email..."
              value={String(vm.values.primaryAssigneeId || "")}
            />
          </div>
          {hasValidRoutingSelection && (
            <div className={`${styles.fullWidth} ${styles.routingScopeHint}`} aria-live="polite">
              Đang lọc định tuyến theo: <strong>{selectedScopeLabel}</strong>
            </div>
          )}

          {memberError && <div className={styles.fullWidth}><InlineAlert type="error" message={memberError} /></div>}
          {vm.isTeamChanged && (
            <div className={styles.fullWidth}>
              <InlineAlert type="warning" message="Bạn đang chọn nhóm khác với gợi ý định tuyến ADM." />
              <div style={{ marginTop: 8 }}>
                <CustomTextField
                  disabled={vm.isSubmitting}
                  error={vm.errors.teamChangeReason}
                  label="Lý do thay đổi nhóm"
                  onChange={(value) => vm.updateField("teamChangeReason", value)}
                  placeholder="Nhập lý do chọn nhóm khác với gợi ý ADM..."
                  required
                  value={vm.values.teamChangeReason || ""}
                />
              </div>
            </div>
          )}

          <div className={styles.fullWidth}>
            <label className={styles.fieldLabel}>Người phối hợp</label>
            <div className={styles.collaboratorBox}>
              {vm.availableCollaborators.length === 0 ? (
                <div className={styles.emptyCollaboratorText}>Không có thành viên khả dụng khác trong nhóm.</div>
              ) : (
                <div className={styles.collaboratorCheckGrid}>
                  {vm.availableCollaborators.map((member) => {
                    const checked = vm.values.collaboratorIds.some((id) => memberMatchesIdentity(member, [String(id)]));
                    return (
                      <label key={member.userId} className={`${styles.collaboratorCheckItem} ${checked ? styles.collaboratorChecked : ""}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={vm.isSubmitting}
                          onChange={(event) => vm.updateField("collaboratorIds", event.target.checked
                            ? [...vm.values.collaboratorIds, getMemberEmail(member) || member.userId]
                            : vm.values.collaboratorIds.filter((id) => !memberMatchesIdentity(member, [String(id)])))}
                        />
                        <span>{member.userName}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <TicketMemberWorkloadCard
          members={vm.filteredTeamMembers}
          selectedPrimaryAssigneeId={vm.values.primaryAssigneeId}
          onSelectMember={(userId) => {
            const member = vm.filteredTeamMembers.find((candidate) => String(candidate.userId) === String(userId));
            if (member) handleSelectAssignee(member);
          }}
        />

        <div className={styles.admRecommendationBox} aria-live="polite">
          <div className={styles.recommendHeader}>
            <span>Gợi ý định tuyến ADM:</span>
            <strong>
              {routingTaxonomy.isLoading
                ? "Đang tải danh mục..."
                : routingTaxonomy.taxonomy && !hasValidRoutingSelection
                  ? "Chọn Khu vực và Chuyên môn"
                  : routing.isLoading
                    ? "Đang tính..."
                    : suggested
                      ? `${suggested.teamName} (${suggested.teamCode})`
                      : "Cần phân bổ thủ công"}
            </strong>
          </div>
          {suggested && (
            <>
              <div style={{ fontSize: 12, color: "#616161", marginTop: 6 }}>
                Điểm {suggested.totalScore} · Ưu tiên {suggested.highestPriority}
                {suggested.eligibleMemberCount !== undefined && ` · ${suggested.eligibleMemberCount} người đúng Chuyên môn`}
              </div>
              {suggested.matchReasons.length > 0 && (
                <ul className={styles.recommendCriteria}>
                  {suggested.matchReasons.map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              )}
              {suggestedAssignee && (
                <div className={styles.recommendedMember}>
                  Tự điền người xử lý: <strong>{suggestedAssignee.userName}</strong>
                  {isPrimaryLeader(suggestedAssignee) && " · Trưởng nhóm đủ Chuyên môn"}
                </div>
              )}
            </>
          )}
          {routing.recommendation?.conflictReason && <InlineAlert type="warning" message={routing.recommendation.conflictReason} />}
          {routingTaxonomy.taxonomy && !hasValidRoutingSelection && (
            <InlineAlert type="warning" message="Chọn đúng Khu vực và Chuyên môn để hệ thống lọc Nhóm cùng năng lực." />
          )}
          {routingTaxonomy.error && (
            <div>
              <InlineAlert type="warning" message={`${routingTaxonomy.error} Có thể phân bổ thủ công theo danh sách hiện có.`} />
              <ActionButton iconName="Refresh" label="Thử lại tải danh mục" onClick={routingTaxonomy.retry} variant="ghost" />
            </div>
          )}
          {assignmentRoutingAdapter && !routingTaxonomy.isLoading && !routingTaxonomy.taxonomy && !routingTaxonomy.error && (
            <InlineAlert type="warning" message="Chưa có nguồn danh mục Chuyên môn; hệ thống chỉ có thể gợi ý theo tiêu chí định tuyến cũ." />
          )}
          {routing.error && (
            <div>
              <InlineAlert type="warning" message={`${routing.error} Bạn vẫn có thể chọn nhóm thủ công.`} />
              <ActionButton iconName="Refresh" label="Thử lại gợi ý" onClick={routing.retry} variant="ghost" />
            </div>
          )}
        </div>
      </div>

      <div className={styles.stickyFooter}>
        <ActionButton disabled={vm.isSubmitting} iconName="Edit" label="Điều chỉnh phân loại" onClick={onBackToTriage} variant="ghost" />
        <ActionButton
          disabled={!isAssignmentReady || vm.isSubmitting}
          iconName="AddGroup"
          label={vm.isSubmitting ? "Đang phân bổ..." : ticket.assigneeEmail ? "Cập nhật phân bổ" : "Xác nhận phân bổ"}
          loading={vm.isSubmitting}
          onClick={() => setIsConfirmOpen(true)}
          variant="full"
        />
      </div>

      {isConfirmOpen && (
        <Modal isOpen onClose={() => setIsConfirmOpen(false)} title="Xác nhận phân bổ nhân sự" size="medium">
          <div style={{ padding: "8px 4px" }}>
            <dl className={styles.confirmDetails}>
              <div className={styles.confirmRow}><dt>Mã phiếu:</dt><dd>{ticket.ticketNumber || `#${ticket.id}`}</dd></div>
              <div className={styles.confirmRow}><dt>Phạm vi định tuyến:</dt><dd>{selectedScopeLabel}</dd></div>
              <div className={styles.confirmRow}><dt>Nhóm xử lý:</dt><dd>{selectedTeamLabel}</dd></div>
              {vm.isTeamChanged && <div className={styles.confirmRow}><dt>Lý do đổi nhóm:</dt><dd>{vm.values.teamChangeReason}</dd></div>}
              <div className={styles.confirmRow}><dt>Người xử lý chính:</dt><dd>{selectedAssigneeLabel}</dd></div>
              <div className={styles.confirmRow}><dt>Người phối hợp:</dt><dd>{selectedCollaboratorNames}</dd></div>
            </dl>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 16 }}>
              <ActionButton disabled={vm.isSubmitting} iconName="Undo" label="Quay lại" onClick={() => setIsConfirmOpen(false)} variant="ghost" />
              <ActionButton
                disabled={vm.isSubmitting}
                iconName="CheckMark"
                label={vm.isSubmitting ? "Đang xử lý..." : "Xác nhận phân bổ"}
                loading={vm.isSubmitting}
                onClick={() => { setIsConfirmOpen(false); void vm.submitAssignment(); }}
                variant="full"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
