import * as React from "react";

import { InlineAlert } from "@core/ui/InlineAlert";
import { SidePanel } from "@core/ui/SidePanel";
import type { TicketStatus } from "@features/supportCore";

import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { ITicket } from "../../models/ITicket";
import type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageOption,
} from "../../models/ITicketTriage";
import { useTicketFormCatalog } from "../../viewmodels/useTicketFormCatalog";
import type { ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import type { IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import type { ITeamMemberWorkload } from "./TicketMemberWorkloadCard";
import { TicketStepperHeader } from "./TicketStepperHeader";
import { TicketTriageStep } from "./TicketTriageStep";
import { TicketAssignmentStep } from "./TicketAssignmentStep";
import { TicketActionMenu } from "./TicketActionMenu";
import { TicketStatusChangeForm } from "./TicketStatusChangeForm";
import { TicketResolveForm } from "./TicketResolveForm";
import { TicketCloseForm } from "./TicketCloseForm";
import styles from "./TicketActionPanel.module.scss";

export type TicketActionType = "menu" | "triage" | "assign" | "status" | "resolve" | "close";

export interface ITicketActionPanelProps {
  isOpen: boolean;
  ticket: ITicket | null;
  initialAction?: TicketActionType;
  catalogAdapter?: TicketCatalogAdapter;
  severities?: readonly { id: number; code: string; label?: string }[];
  technologies?: readonly ITicketCategoryOption[];
  ticketTypes?: readonly ITicketTriageOption[];
  triageOptions?: readonly ITicketTriageOption[];
  categoryOptions?: readonly ITicketCategoryOption[];
  priorityOptions?: readonly { value: string; label: string }[];
  assetOptions?: readonly ITicketAssetOption[];
  assets?: readonly ITicketAssetOption[];
  availableTeams?: readonly { value: string; label: string }[];
  teamMembers?: readonly ITeamMemberWorkload[];
  canTriage?: boolean;
  canAssign?: boolean;
  canChangeStatus?: boolean;
  canResolve?: boolean;
  canClose?: boolean;
  canOverrideSla?: boolean;
  onClose(): void;
  onNavigateToDetail?(ticketId: any): void;
  onEditTicket?(ticket: ITicket): void;
  onTriage?(ticketId: any, selection: any): Promise<void> | void;
  onSubmitTriage?(ticketId: number | string, values: ITriageFormValues): Promise<void> | void;
  onAssign?(ticketId: any, assigneeEmail: any): Promise<void> | void;
  onSubmitAssignment?(ticketId: number | string, values: IAssignmentFormValues): Promise<void> | void;
  onChangeStatus?(ticketId: any, status: any): Promise<void> | void;
  onStatusChange?(ticketId: number | string, nextStatus: TicketStatus, note?: string): Promise<void> | void;
  onResolve?(ticketId: any, summary: string, rootCauseCode?: string): Promise<void> | void;
  onCloseTicket?(ticketId: any, closureNote: string): Promise<void> | void;
}

export const TicketActionPanel: React.FC<ITicketActionPanelProps> = ({
  isOpen,
  ticket,
  initialAction = "menu",
  catalogAdapter,
  severities = [],
  technologies = [],
  ticketTypes = [],
  triageOptions = [],
  categoryOptions = [],
  priorityOptions = [],
  availableTeams = [],
  teamMembers = [],
  canTriage = true,
  canAssign = true,
  canChangeStatus = true,
  canResolve = true,
  canClose = true,
  canOverrideSla = true,
  onClose,
  onEditTicket,
  onTriage,
  onSubmitTriage,
  onAssign,
  onSubmitAssignment,
  onChangeStatus,
  onStatusChange,
  onResolve,
  onCloseTicket,
}) => {
  const [activeAction, setActiveAction] = React.useState<TicketActionType>(initialAction);
  const [currentWizardStep, setCurrentWizardStep] = React.useState<1 | 2>(1);
  const [error, setError] = React.useState<string | undefined>();
  const [successMessage, setSuccessMessage] = React.useState<string | undefined>();

  // Load catalog từ SharePoint backend qua catalogAdapter — xử lý async và sync prop tự động
  const catalog = useTicketFormCatalog({
    catalogAdapter,
    severityOptions: severities,
    priorityOptions,
  });

  // Effective severities: adapter → triageOptions (SLA policies) → ticket snapshot
  const effectiveSeverities = React.useMemo(() => {
    if (catalog.severities.length > 0) return catalog.severities;
    if (triageOptions.length > 0) {
      const map = new Map<number, { id: number; code: string; label?: string }>();
      for (const opt of triageOptions) {
        if (opt.severityId && !map.has(opt.severityId)) {
          const codeName = opt.severity || `Mức ${opt.severityId}`;
          map.set(opt.severityId, { id: opt.severityId, code: codeName, label: `Mức ${opt.severityId} (${codeName})` });
        }
      }
      if (map.size > 0) return Array.from(map.values()).sort((a, b) => a.id - b.id);
    }
    if (ticket?.severityId) {
      return [{ id: ticket.severityId, code: ticket.severity || `Mức ${ticket.severityId}`, label: `Mức ${ticket.severityId} (${ticket.severity || "Standard"})` }];
    }
    return [];
  }, [catalog.severities, triageOptions, ticket?.severityId, ticket?.severity]);

  // Effective categories: prop → categoryOptions
  const effectiveCategoryOptions = technologies.length > 0 ? technologies : categoryOptions;

  // Effective ticket types: prop → adapter (Incident/Service Request/etc.) → ticket snapshot
  // KHÔNG dùng triageOptions (SLA policies) làm ticket types
  const effectiveTicketTypes = React.useMemo<readonly ITicketTriageOption[]>(() => {
    if (ticketTypes.length > 0) return ticketTypes;
    if (catalog.ticketTypes.length > 0) {
      return catalog.ticketTypes.map((t) => ({
        key: t.value,
        label: t.label,
        severityId: ticket?.severityId || 3,
        severity: ticket?.severity || "Medium",
        supportProjectId: ticket?.supportProjectId || 0,
      }));
    }
    if (ticket?.ticketType) {
      return [{ key: ticket.ticketType, label: ticket.ticketType, severityId: ticket.severityId || 3, severity: ticket.severity || "Medium", supportProjectId: ticket.supportProjectId || 0 }];
    }
    return [];
  }, [ticketTypes, catalog.ticketTypes, ticket?.ticketType, ticket?.severityId, ticket?.severity, ticket?.supportProjectId]);

  // Effective priorities: adapter → prop → ticket snapshot
  const effectivePriorityOptions = React.useMemo(() => {
    if (catalog.priorities.length > 0) return catalog.priorities;
    if (priorityOptions.length > 0) return priorityOptions;
    if (ticket?.priority) return [{ value: ticket.priority, label: ticket.priority }];
    return [];
  }, [catalog.priorities, priorityOptions, ticket?.priority]);

  // Effective available teams: prop → loaded from SharePoint adapter
  const effectiveAvailableTeams = React.useMemo(() => {
    if (availableTeams.length > 0) return availableTeams;
    if (catalog.supportTeams.length > 0) return catalog.supportTeams;
    return [];
  }, [availableTeams, catalog.supportTeams]);



  React.useEffect(() => {
    setActiveAction(initialAction);
    setCurrentWizardStep(initialAction === "assign" ? 2 : 1);
    setError(undefined);
    setSuccessMessage(undefined);
  }, [initialAction, isOpen, ticket?.id]);

  if (!ticket) return null;

  const currentStatusStr = (ticket.status as string) || "New";
  const isNewStatus = currentStatusStr === "New";
  const isTriageOrAssigned = currentStatusStr === "Triage" || currentStatusStr === "Assigned" || currentStatusStr === "InProgress";
  const isAssigned = currentStatusStr === "Assigned" || currentStatusStr === "InProgress";

  const panelTitle =
    activeAction === "triage" || activeAction === "assign"
      ? `Phân loại & Phân công ${ticket.ticketNumber || `#${ticket.id}`}`
      : `Thao tác Ticket ${ticket.ticketNumber || `#${ticket.id}`}`;

  // Handler: Triage submit — điều phối lời gọi callback sang parent
  const handleTriageSubmit = async (values: ITriageFormValues): Promise<void> => {
    setError(undefined);
    try {
      if (onSubmitTriage) {
        await onSubmitTriage(ticket.id, values);
      } else if (onTriage) {
        await onTriage(ticket.id, {
          severityId: values.severityId || 3,
          severity: values.severity || "Medium",
          supportProjectId: (ticket as any).supportProjectId || 0,
          categoryId: Number(values.categoryCode) || 0,
          technology: values.technology,
          ticketType: values.ticketType,
          assignedTeamId: Number(values.selectedTeamCode) || undefined,
        });
      }
      setSuccessMessage("Đã hoàn tất phân loại Ticket.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu kết quả phân loại.");
      throw err;
    }
  };

  // Handler: Assignment submit — điều phối lời gọi callback sang parent
  const handleAssignmentSubmit = async (values: IAssignmentFormValues): Promise<void> => {
    setError(undefined);
    try {
      if (onSubmitAssignment) {
        await onSubmitAssignment(ticket.id, values);
      } else if (onAssign) {
        await onAssign(ticket.id, String(values.primaryAssigneeId));
      }
      setSuccessMessage("Đã phân công chuyên viên xử lý thành công.");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể phân công chuyên viên.");
      throw err;
    }
  };

  const customerDisplay = (ticket as any).customerName || ticket.customerSnapshot?.name || ticket.customerSnapshot?.code || "Chưa xác định";
  const projectDisplay = (ticket as any).projectName || ticket.projectSnapshot?.name || ticket.projectSnapshot?.code || "Chưa gán";
  const primaryAssigneeDisplay = (ticket as any).primaryAssigneeName || ticket.assigneeEmail || "Chưa gán";

  return (
    <SidePanel isOpen={isOpen} title={panelTitle} onClose={onClose} width="wide">
      {/* Thông tin tóm tắt Ticket */}
      <div className={styles.ticketMeta}>
        <h3>{ticket.ticketNumber || `#${ticket.id}`}</h3>
        <span>
          Trạng thái: <strong>{currentStatusStr === "Triaged" || currentStatusStr === "Triage" ? "Triage (Đã phân loại)" : currentStatusStr}</strong>
        </span>
      </div>
      <p className={styles.ticketSubject}>{ticket.summary}</p>
      <dl className={styles.gridInfo}>
        <div>
          <dt>Người yêu cầu:</dt>
          <dd>{ticket.requesterName || ticket.requesterEmail || "Chưa xác định"}</dd>
        </div>
        <div>
          <dt>Khách hàng / Dự án:</dt>
          <dd>{customerDisplay} / {projectDisplay}</dd>
        </div>
        <div>
          <dt>Người xử lý chính:</dt>
          <dd>{primaryAssigneeDisplay}</dd>
        </div>
        <div>
          <dt>Mức độ (Severity):</dt>
          <dd>{ticket.severity || `Mức ${ticket.severityId || "chưa chọn"}`}</dd>
        </div>
      </dl>

      {error && <InlineAlert type="error" message={error} />}
      {successMessage && <InlineAlert type="success" message={successMessage} />}

      {/* Stepper điều hướng Phân loại → Phân công */}
      {(activeAction === "triage" || activeAction === "assign") && (
        <TicketStepperHeader
          currentStep={currentWizardStep}
          canNavigateToStep2={canAssign && (isTriageOrAssigned || currentWizardStep === 2)}
          onSelectStep={(step) => {
            setCurrentWizardStep(step);
            setActiveAction(step === 1 ? "triage" : "assign");
          }}
        />
      )}

      {/* Menu thao tác chính */}
      {activeAction === "menu" && (
        <TicketActionMenu
          isNewStatus={isNewStatus}
          isAssigned={isAssigned}
          canTriage={canTriage}
          canAssign={canAssign}
          canChangeStatus={canChangeStatus}
          canResolve={canResolve}
          canClose={canClose}
          onSelectAction={(action) => {
            if (action === "triage") setCurrentWizardStep(1);
            if (action === "assign") setCurrentWizardStep(2);
            setActiveAction(action);
          }}
        />
      )}

      {/* Bước 1: Phân loại Ticket */}
      {activeAction === "triage" && (
        <TicketTriageStep
          availableTeams={effectiveAvailableTeams}
          canAssign={canAssign}
          canOverrideSla={canOverrideSla}
          onClose={onClose}
          onContinueToAssign={() => {
            setCurrentWizardStep(2);
            setActiveAction("assign");
          }}
          onEditTicket={() => { if (onEditTicket) onEditTicket(ticket); }}
          onSubmitTriage={(values) => void handleTriageSubmit(values)}
          priorityOptions={effectivePriorityOptions}
          severities={effectiveSeverities}
          technologies={effectiveCategoryOptions}
          ticket={ticket}
          ticketTypes={effectiveTicketTypes}
        />
      )}

      {/* Bước 2: Phân công Chuyên viên */}
      {activeAction === "assign" && (
        <TicketAssignmentStep
          availableTeams={effectiveAvailableTeams}
          proposedTeamId={(ticket as any).selectedRoutingTeamId || (ticket as any).proposedTeamId || ticket.assignedTeamId}
          onBackToTriage={() => {
            setCurrentWizardStep(1);
            setActiveAction("triage");
          }}
          onSubmitAssignment={(values) => void handleAssignmentSubmit(values)}
          teamMembers={teamMembers}
          ticket={ticket}
        />
      )}


      {/* Nghiệp vụ: Cập nhật Trạng thái */}
      {activeAction === "status" && (
        <TicketStatusChangeForm
          ticket={ticket}
          onBack={() => setActiveAction("menu")}
          onChangeStatus={onChangeStatus}
          onStatusChange={onStatusChange}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          onError={setError}
        />
      )}

      {/* Nghiệp vụ: Hoàn tất Xử lý */}
      {activeAction === "resolve" && (
        <TicketResolveForm
          ticket={ticket}
          onBack={() => setActiveAction("menu")}
          onResolve={onResolve}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          onError={setError}
        />
      )}

      {/* Nghiệp vụ: Đóng Phiếu Yêu cầu */}
      {activeAction === "close" && (
        <TicketCloseForm
          ticket={ticket}
          onBack={() => setActiveAction("menu")}
          onCloseTicket={onCloseTicket}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          onError={setError}
        />
      )}
    </SidePanel>
  );
};
