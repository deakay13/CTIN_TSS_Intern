import * as React from "react";
import type { ITicket } from "../models/ITicket";
import type { ITeamMemberWorkload } from "../components/TicketActionPanel/TicketMemberWorkloadCard";

export interface IAssignmentFormValues {
  assignedTeamId: number | string;
  primaryAssigneeId: number | string;
  collaboratorIds: readonly (number | string)[];
  proposedTeamId?: number | string;
  teamChangeReason?: string;
}

export interface IUseTicketAssignmentVMOptions {
  ticket: ITicket;
  availableTeams: readonly { value: string; label: string }[];
  teamMembers?: readonly ITeamMemberWorkload[];
  proposedTeamId?: number | string;
  onSubmitAssignment(values: IAssignmentFormValues): Promise<void> | void;
}

const getActiveCollaboratorIds = (ticket: ITicket): readonly string[] => (ticket.participants || [])
  .filter((participant) => participant.isActive && participant.role === "Collaborator")
  .map((participant) => participant.email);

export const useTicketAssignmentVM = ({
  ticket,
  availableTeams = [],
  teamMembers = [],
  proposedTeamId,
  onSubmitAssignment,
}: IUseTicketAssignmentVMOptions) => {
  const initialProposedTeamId = proposedTeamId;

  const [values, setValues] = React.useState<IAssignmentFormValues>(() => ({
    assignedTeamId: ticket.assignedTeamId || initialProposedTeamId || "",
    primaryAssigneeId: ticket.assigneeEmail || "",
    collaboratorIds: getActiveCollaboratorIds(ticket),
    proposedTeamId: initialProposedTeamId,
    teamChangeReason: "",
  }));

  const [errors, setErrors] = React.useState<Partial<Record<keyof IAssignmentFormValues, string>>>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    const effectiveProposed = proposedTeamId;
    setValues((prev) => ({
      ...prev,
      assignedTeamId: prev.assignedTeamId || ticket.assignedTeamId || effectiveProposed || "",
      primaryAssigneeId: ticket.assigneeEmail || prev.primaryAssigneeId,
      proposedTeamId: effectiveProposed,
    }));
  }, [ticket, proposedTeamId]);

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

  // Lọc danh sách chuyên viên theo Team được chọn
  const filteredTeamMembers = React.useMemo(() => {
    const activeMembers = teamMembers.filter((m) => m.isActive !== false);
    if (!values.assignedTeamId) return [];

    // Nếu dữ liệu member có thông tin teamId/supportTeamId -> lọc theo teamId. Nếu không có -> hiển thị toàn bộ active members
    const membersInTeam = activeMembers.filter(
      (m) => String(m.teamId || m.supportTeamId) === String(values.assignedTeamId)
    );

    return membersInTeam;
  }, [teamMembers, values.assignedTeamId]);

  // Danh sách gợi ý Collaborators (loại trừ Primary Assignee đã chọn)
  const availableCollaborators = React.useMemo(() => {
    return filteredTeamMembers.filter((m) => String(m.userId) !== String(values.primaryAssigneeId));
  }, [filteredTeamMembers, values.primaryAssigneeId]);

  const updateField = <K extends keyof IAssignmentFormValues>(field: K, val: IAssignmentFormValues[K]): void => {
    setValues((prev) => {
      const next = { ...prev, [field]: val };
      // Nếu đổi team -> reset primaryAssigneeId nếu assignee đó không nằm trong team mới
      if (field === "assignedTeamId") {
        next.collaboratorIds = [];
        const selectedAssigneeInNewTeam = teamMembers.find(
          (m) => String(m.userId) === String(prev.primaryAssigneeId) &&
            String(m.teamId || m.supportTeamId) === String(val)
        );
        if (!selectedAssigneeInNewTeam) {
          next.primaryAssigneeId = "";
        }
      } else if (field === "primaryAssigneeId") {
        next.collaboratorIds = prev.collaboratorIds.filter(
          (id) => String(id).toLowerCase() !== String(val).toLowerCase(),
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
    const nextErrors: Partial<Record<keyof IAssignmentFormValues, string>> = {};
    if (!values.assignedTeamId) {
      nextErrors.assignedTeamId = "Vui lòng chọn nhóm xử lý.";
    } else if (!availableTeams.some((team) => String(team.value) === String(values.assignedTeamId))) {
      nextErrors.assignedTeamId = "Nhóm xử lý không còn hoạt động hoặc không khả dụng.";
    }
    if (!values.primaryAssigneeId) {
      nextErrors.primaryAssigneeId = "Vui lòng chọn người xử lý chính.";
    } else if (!filteredTeamMembers.some((member) => String(member.userId) === String(values.primaryAssigneeId))) {
      nextErrors.primaryAssigneeId = "Người xử lý chính phải là thành viên đang hoạt động của nhóm đã chọn.";
    }
    if (isTeamChanged && (!values.teamChangeReason || !values.teamChangeReason.trim())) {
      nextErrors.teamChangeReason = "Vui lòng nhập lý do thay đổi nhóm xử lý.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const isValidToSubmit = React.useMemo(() => {
    if (!values.assignedTeamId || !values.primaryAssigneeId) return false;
    if (!availableTeams.some((team) => String(team.value) === String(values.assignedTeamId))) return false;
    if (!filteredTeamMembers.some((member) => String(member.userId) === String(values.primaryAssigneeId))) return false;
    if (isTeamChanged && (!values.teamChangeReason || !values.teamChangeReason.trim())) return false;
    return true;
  }, [availableTeams, filteredTeamMembers, values.assignedTeamId, values.primaryAssigneeId, isTeamChanged, values.teamChangeReason]);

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
    updateField,
    submitAssignment,
  };
};
