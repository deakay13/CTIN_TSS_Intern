import * as React from "react";
import type { ITicket } from "../models/ITicket";
import type { ITeamMemberWorkload } from "../components/TicketActionPanel/TicketMemberWorkloadCard";

export interface IAssignmentFormValues {
  assignedTeamId: number | string;
  primaryAssigneeId: number | string;
  collaboratorIds: readonly (number | string)[];
  proposedTeamId?: number | string;
  teamChangeReason?: string;
  /** Transient routing selection; persistence awaits the approved Ticket schema. */
  routingRegion?: string;
  /** Resolved support region of the selected assignee. */
  assigneeRegion?: string;
  routingProjectKey?: string;
  routingDomainKey?: string;
  routingSpecializationKey?: string;
  routingTechnologyKey?: string;
}

export interface IUseTicketAssignmentVMOptions {
  ticket: ITicket;
  availableTeams: readonly { value: string; label: string }[];
  teamMembers?: readonly ITeamMemberWorkload[];
  proposedTeamId?: number | string;
  proposedAssigneeId?: number | string;
  routingEligibleMemberIdsByTeam?: Readonly<Record<string, readonly string[]>>;
  enforceRoutingEligibility?: boolean;
  routingCriteriaKey?: string;
  onSubmitAssignment(values: IAssignmentFormValues): Promise<void> | void;
}

const getActiveCollaboratorIds = (ticket: ITicket): readonly string[] => (ticket.participants || [])
  .filter((participant) => participant.isActive && participant.role === "Collaborator")
  .map((participant) => participant.email);

const normalizeMemberIdentity = (value: unknown): string => String(value ?? "").trim().toLocaleLowerCase();

const normalizeIdentities = (values: readonly (number | string)[]): string => values
  .map(normalizeMemberIdentity)
  .filter(Boolean)
  .sort()
  .join("|");

export const isTicketAssignmentUnchanged = (ticket: ITicket, values: IAssignmentFormValues): boolean =>
  Boolean(ticket.assignedTeamId && ticket.assigneeEmail?.trim())
  && String(values.assignedTeamId) === String(ticket.assignedTeamId)
  && normalizeMemberIdentity(values.primaryAssigneeId) === normalizeMemberIdentity(ticket.assigneeEmail)
  && normalizeIdentities(values.collaboratorIds) === normalizeIdentities(getActiveCollaboratorIds(ticket))
  && normalizeMemberIdentity(values.routingDomainKey) === normalizeMemberIdentity(ticket.domainKey)
  && normalizeMemberIdentity(values.routingSpecializationKey) === normalizeMemberIdentity(ticket.specializationKey)
  && normalizeMemberIdentity(values.routingTechnologyKey) === normalizeMemberIdentity(ticket.technologyKey);

const memberMatchesIdentity = (member: ITeamMemberWorkload, identity: unknown): boolean => {
  const normalizedIdentity = normalizeMemberIdentity(identity);
  if (!normalizedIdentity) return false;
  return [member.userId, member.userEmail]
    .map(normalizeMemberIdentity)
    .some((candidate) => candidate === normalizedIdentity);
};

const memberIdentitySet = (member: ITeamMemberWorkload | undefined, identity: unknown): ReadonlySet<string> => new Set(
  [identity, member?.userId, member?.userEmail]
    .map(normalizeMemberIdentity)
    .filter(Boolean),
);

export const useTicketAssignmentVM = ({
  ticket,
  availableTeams = [],
  teamMembers = [],
  proposedTeamId,
  proposedAssigneeId,
  routingEligibleMemberIdsByTeam,
  enforceRoutingEligibility = false,
  routingCriteriaKey,
  onSubmitAssignment,
}: IUseTicketAssignmentVMOptions) => {
  const manualTeamOverrideRef = React.useRef(false);
  const manualAssigneeOverrideRef = React.useRef(false);
  const allowRecommendationTeamSyncRef = React.useRef(false);
  const allowRecommendationAssigneeSyncRef = React.useRef(false);
  const previousTicketIdRef = React.useRef(ticket.id);
  const previousProposedTeamIdRef = React.useRef<number | string | undefined>(proposedTeamId);
  const previousProposedAssigneeIdRef = React.useRef<number | string | undefined>(proposedAssigneeId);
  const previousRoutingCriteriaKeyRef = React.useRef(routingCriteriaKey);

  const [values, setValues] = React.useState<IAssignmentFormValues>(() => ({
    assignedTeamId: ticket.assignedTeamId || proposedTeamId || "",
    primaryAssigneeId: ticket.assigneeEmail || proposedAssigneeId || "",
    collaboratorIds: getActiveCollaboratorIds(ticket),
    proposedTeamId,
    teamChangeReason: "",
  }));

  const [errors, setErrors] = React.useState<Partial<Record<keyof IAssignmentFormValues, string>>>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Sync a fresh ADM recommendation only while the manager has not made an
  // explicit override. Persisted assignment values remain authoritative when
  // the panel is opened for an already assigned Ticket.
  React.useEffect(() => {
    const ticketChanged = previousTicketIdRef.current !== ticket.id;
    const criteriaChanged = previousRoutingCriteriaKeyRef.current !== routingCriteriaKey;
    if (ticketChanged) {
      previousTicketIdRef.current = ticket.id;
      manualTeamOverrideRef.current = false;
      manualAssigneeOverrideRef.current = false;
      allowRecommendationTeamSyncRef.current = false;
      allowRecommendationAssigneeSyncRef.current = false;
      previousProposedTeamIdRef.current = undefined;
      previousProposedAssigneeIdRef.current = undefined;
    }
    previousRoutingCriteriaKeyRef.current = routingCriteriaKey;

    const previousProposedTeamId = previousProposedTeamIdRef.current;
    const previousProposedAssigneeId = previousProposedAssigneeIdRef.current;
    setValues((prev) => {
      if (ticketChanged) {
        return {
          ...prev,
          assignedTeamId: ticket.assignedTeamId || proposedTeamId || "",
          primaryAssigneeId: ticket.assigneeEmail || proposedAssigneeId || "",
          collaboratorIds: getActiveCollaboratorIds(ticket),
          proposedTeamId,
          teamChangeReason: "",
        };
      }

      if (criteriaChanged) {
        if (prev.assignedTeamId) manualTeamOverrideRef.current = true;
        if (prev.primaryAssigneeId) manualAssigneeOverrideRef.current = true;
      }

      const next = { ...prev, proposedTeamId };
      const canSyncTeam = !manualTeamOverrideRef.current
        && (!ticket.assignedTeamId || allowRecommendationTeamSyncRef.current)
        && (!prev.assignedTeamId || String(prev.assignedTeamId) === String(previousProposedTeamId));
      if (canSyncTeam) {
        next.assignedTeamId = proposedTeamId || "";
        if (proposedTeamId) allowRecommendationTeamSyncRef.current = false;
      }

      const canSyncAssignee = !manualAssigneeOverrideRef.current
        && (!ticket.assigneeEmail || allowRecommendationAssigneeSyncRef.current)
        && (!prev.primaryAssigneeId || String(prev.primaryAssigneeId) === String(previousProposedAssigneeId));
      if (canSyncAssignee) {
        next.primaryAssigneeId = proposedAssigneeId || "";
        if (proposedAssigneeId) allowRecommendationAssigneeSyncRef.current = false;
      }
      return next;
    });
    previousProposedTeamIdRef.current = proposedTeamId;
    previousProposedAssigneeIdRef.current = proposedAssigneeId;
  }, [proposedAssigneeId, proposedTeamId, ticket.assignedTeamId, ticket.assigneeEmail, ticket.id, routingCriteriaKey]);

  const resetAssignmentForRoutingChange = React.useCallback((): void => {
    manualTeamOverrideRef.current = false;
    manualAssigneeOverrideRef.current = false;
    allowRecommendationTeamSyncRef.current = true;
    allowRecommendationAssigneeSyncRef.current = true;
    previousProposedTeamIdRef.current = undefined;
    previousProposedAssigneeIdRef.current = undefined;
    setValues((prev) => ({
      ...prev,
      assignedTeamId: "",
      primaryAssigneeId: "",
      collaboratorIds: [],
      proposedTeamId: undefined,
      teamChangeReason: "",
    }));
    setErrors({});
  }, []);

  React.useEffect(() => {
    setValues((prev) => ({
      ...prev,
      collaboratorIds: getActiveCollaboratorIds(ticket),
    }));
  }, [ticket.id, ticket.participants]);

  // Kiểm tra người dùng có đang chọn nhóm khác với nhóm gợi ý phân loại không
  const isTeamChanged = React.useMemo(() => {
    if (!values.proposedTeamId) return false;
    return String(values.assignedTeamId) !== String(values.proposedTeamId);
  }, [values.assignedTeamId, values.proposedTeamId]);

  // Thành viên active còn lại của Team là nguồn cho Người phối hợp.
  // Danh sách này không bị giới hạn bởi Chuyên môn của Ticket.
  const activeTeamMembers = React.useMemo(() => {
    const activeMembers = teamMembers.filter((m) => m.isActive !== false);
    if (!values.assignedTeamId) return [];

    return activeMembers.filter(
      (m) => String(m.teamId || m.supportTeamId) === String(values.assignedTeamId)
    );
  }, [teamMembers, values.assignedTeamId]);

  // Lọc danh sách chuyên viên đủ năng lực để làm Người xử lý chính.
  const filteredTeamMembers = React.useMemo(() => {
    if (!values.assignedTeamId) return [];

    if (!enforceRoutingEligibility) return activeTeamMembers;

    const allowedIds = routingEligibleMemberIdsByTeam?.[String(values.assignedTeamId)] || [];
    const normalizedAllowedIds = new Set(allowedIds.map((id) => String(id).trim().toLocaleLowerCase()));
    return activeTeamMembers.filter((member) => [member.userId, member.userEmail]
      .map((id) => String(id).trim().toLocaleLowerCase())
      .some((id) => normalizedAllowedIds.has(id)));
  }, [activeTeamMembers, enforceRoutingEligibility, routingEligibleMemberIdsByTeam, values.assignedTeamId]);

  // Người phối hợp là các thành viên active còn lại trong Team, không yêu cầu
  // phải có cùng Chuyên môn với người xử lý chính/Ticket.
  const availableCollaborators = React.useMemo(() => {
    return activeTeamMembers.filter((member) => !memberMatchesIdentity(member, values.primaryAssigneeId));
  }, [activeTeamMembers, values.primaryAssigneeId]);

  const updateField = <K extends keyof IAssignmentFormValues>(field: K, val: IAssignmentFormValues[K]): void => {
    if (field === "assignedTeamId") {
      manualTeamOverrideRef.current = true;
      // A manual Team choice intentionally requires a fresh manual assignee
      // choice; do not silently insert the previous ADM recommendation.
      manualAssigneeOverrideRef.current = true;
    } else if (field === "primaryAssigneeId") {
      manualAssigneeOverrideRef.current = true;
    }

    setValues((prev) => {
      const next = { ...prev, [field]: val };
      // Nếu đổi team -> reset primaryAssigneeId nếu assignee đó không nằm trong team mới
      if (field === "assignedTeamId") {
        next.collaboratorIds = [];
        const allowedIds = enforceRoutingEligibility
          ? routingEligibleMemberIdsByTeam?.[String(val)] || []
          : undefined;
        const normalizedAllowedIds = allowedIds
          ? new Set(allowedIds.map((id) => String(id).trim().toLocaleLowerCase()))
          : undefined;
        const selectedAssigneeInNewTeam = teamMembers.find(
          (m) => memberMatchesIdentity(m, prev.primaryAssigneeId) &&
            String(m.teamId || m.supportTeamId) === String(val)
            && (!normalizedAllowedIds || [m.userId, m.userEmail]
              .map((id) => String(id).trim().toLocaleLowerCase())
              .some((id) => normalizedAllowedIds.has(id)))
        );
        if (!selectedAssigneeInNewTeam) {
          next.primaryAssigneeId = "";
        }
      } else if (field === "primaryAssigneeId") {
        const selectedMember = teamMembers.find((member) => memberMatchesIdentity(member, val));
        const selectedIdentities = memberIdentitySet(selectedMember, val);
        next.collaboratorIds = prev.collaboratorIds.filter(
          (id) => !selectedIdentities.has(normalizeMemberIdentity(id)),
        );
      }
      return next;
    });

    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validate = (): boolean => {
    if (isTicketAssignmentUnchanged(ticket, values)) {
      setErrors({});
      return true;
    }
    const nextErrors: Partial<Record<keyof IAssignmentFormValues, string>> = {};
    if (!values.assignedTeamId) {
      nextErrors.assignedTeamId = "Vui lòng chọn nhóm xử lý.";
    } else if (!availableTeams.some((team) => String(team.value) === String(values.assignedTeamId))) {
      nextErrors.assignedTeamId = "Nhóm xử lý không còn hoạt động hoặc không khả dụng.";
    }
    if (!values.primaryAssigneeId) {
      nextErrors.primaryAssigneeId = "Vui lòng chọn người xử lý chính.";
    } else if (!filteredTeamMembers.some((member) => memberMatchesIdentity(member, values.primaryAssigneeId))) {
      nextErrors.primaryAssigneeId = enforceRoutingEligibility
        ? "Người xử lý chính phải thuộc nhóm và có đúng Chuyên môn của Ticket."
        : "Người xử lý chính phải là thành viên đang hoạt động của nhóm đã chọn.";
    }
    if (isTeamChanged && (!values.teamChangeReason || !values.teamChangeReason.trim())) {
      nextErrors.teamChangeReason = "Vui lòng nhập lý do thay đổi nhóm xử lý.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const isValidToSubmit = React.useMemo(() => {
    if (isTicketAssignmentUnchanged(ticket, values)) return true;
    if (!values.assignedTeamId || !values.primaryAssigneeId) return false;
    if (!availableTeams.some((team) => String(team.value) === String(values.assignedTeamId))) return false;
    if (!filteredTeamMembers.some((member) => memberMatchesIdentity(member, values.primaryAssigneeId))) return false;
    if (isTeamChanged && (!values.teamChangeReason || !values.teamChangeReason.trim())) return false;
    return true;
  }, [availableTeams, filteredTeamMembers, ticket, values, isTeamChanged]);

  const submitAssignment = async (): Promise<boolean> => {
    if (!validate()) return false;
    setIsSubmitting(true);
    try {
      await onSubmitAssignment(values);
      return true;
    } catch (err) {
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    values,
    errors,
    isSubmitting,
    isTeamChanged,
    isValidToSubmit,
    filteredTeamMembers,
    availableCollaborators,
    resetAssignmentForRoutingChange,
    updateField,
    submitAssignment,
  };
};
