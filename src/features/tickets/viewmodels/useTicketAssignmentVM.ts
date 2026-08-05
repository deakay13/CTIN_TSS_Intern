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

export const useTicketAssignmentVM = ({
  ticket,
  availableTeams = [],
  teamMembers = [],
  proposedTeamId,
  onSubmitAssignment,
}: IUseTicketAssignmentVMOptions) => {
  const initialProposedTeamId = proposedTeamId || (ticket as any).selectedRoutingTeamId || ticket.assignedTeamId;

  const [values, setValues] = React.useState<IAssignmentFormValues>(() => ({
    assignedTeamId: initialProposedTeamId || (availableTeams[0]?.value ?? ""),
    primaryAssigneeId: (ticket as any).primaryAssigneeId || ticket.assigneeEmail || "",
    collaboratorIds: (ticket as any).collaboratorIds || [],
    proposedTeamId: initialProposedTeamId,
    teamChangeReason: "",
  }));

  const [errors, setErrors] = React.useState<Partial<Record<keyof IAssignmentFormValues, string>>>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    const effectiveProposed = proposedTeamId || (ticket as any).selectedRoutingTeamId || ticket.assignedTeamId;
    setValues((prev) => ({
      ...prev,
      assignedTeamId: prev.assignedTeamId || effectiveProposed || (availableTeams[0]?.value ?? ""),
      primaryAssigneeId: (ticket as any).primaryAssigneeId || ticket.assigneeEmail || prev.primaryAssigneeId,
      proposedTeamId: effectiveProposed,
    }));
  }, [ticket, proposedTeamId]);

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
      (m) => !m.teamId && !m.supportTeamId || String(m.teamId || m.supportTeamId) === String(values.assignedTeamId)
    );

    return membersInTeam.length > 0 ? membersInTeam : activeMembers;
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
        const selectedAssigneeInNewTeam = teamMembers.find(
          (m) => String(m.userId) === String(prev.primaryAssigneeId) &&
            (!m.teamId && !m.supportTeamId || String(m.teamId || m.supportTeamId) === String(val))
        );
        if (!selectedAssigneeInNewTeam) {
          next.primaryAssigneeId = "";
        }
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
    }
    if (!values.primaryAssigneeId) {
      nextErrors.primaryAssigneeId = "Vui lòng chọn người xử lý chính (Primary Assignee).";
    }
    if (isTeamChanged && (!values.teamChangeReason || !values.teamChangeReason.trim())) {
      nextErrors.teamChangeReason = "Vui lòng nhập lý do thay đổi nhóm xử lý.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const isValidToSubmit = React.useMemo(() => {
    if (!values.assignedTeamId || !values.primaryAssigneeId) return false;
    if (isTeamChanged && (!values.teamChangeReason || !values.teamChangeReason.trim())) return false;
    return true;
  }, [values.assignedTeamId, values.primaryAssigneeId, isTeamChanged, values.teamChangeReason]);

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
