import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import { ActionButton } from "@core/ui/buttons";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert";
import { SidePanel } from "@core/ui/SidePanel";
import { Spinner } from "@core/ui/Spinner";
import type { ITicketWorklogInput, TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketRoutingContext, ITicketWorkflowFormGateway } from "../../contracts/ITicketDependencyGateways";

import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type { ITicket } from "../../models/ITicket";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageOption,
  ITicketTriageSelection,
  ITicketTypeChoice,
} from "../../models/ITicketTriage";
import { useTicketFormCatalog } from "../../viewmodels/useTicketFormCatalog";
import type { ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import { isTicketAssignmentUnchanged, type IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import type { ITeamMemberWorkload } from "./TicketMemberWorkloadCard";
import { TicketStepperHeader } from "./TicketStepperHeader";
import { TicketTriageStep } from "./TicketTriageStep";
import { TicketAssignmentStep } from "./TicketAssignmentStep";
import { TicketActionMenu } from "./TicketActionMenu";
import { TicketStatusChangeForm } from "./TicketStatusChangeForm";
import { TicketResolveForm } from "./TicketResolveForm";
import { TicketReasonActionForm } from "./TicketReasonActionForm";
import { TicketWorklogForm } from "./TicketWorklogForm";
import { TicketMilestoneForm, type TicketManualMilestone } from "./TicketMilestoneForm";
import { TicketResolutionContentForm } from "./TicketResolutionContentForm";
import { TicketScopeCorrectionForm, type ITicketScopeCorrectionValues } from "./TicketScopeCorrectionForm";
import { TicketMetadataEditForm, type IUpdateTicketMetadataValues } from "./TicketMetadataEditForm";
import { TicketWaitingApprovalForm } from "./TicketWaitingApprovalForm";
import type { ITicketResolutionContent } from "../../contracts/ITicketContracts";
import styles from "../../styles/TicketActionPanel.module.scss";

import { getTicketStatusLabel, getTicketStatusPresentation, type TicketStatusTone } from "../ticketStatusPresentation";
import { getTicketStatusAction, type TicketStatusAction } from "./TicketStatusAction";
import { getTicketActionAvailability, getTicketActionCatalogMode, hasTicketActionCapability } from "./ticketActionPanelPolicy";
import { buildTicketRoutingContext, resolveTicketRoutingRegion } from "../../services/policies/TicketRoutingContextPolicy";
import { formatSupportContact } from "@features/supportCore";
import { getTicketSeverityDisplay } from "../../ticketSeverityPresentation";

const STATUS_TONE_CLASS: Record<TicketStatusTone, string> = {
  purple: styles.statusTonePurple,
  neutral: styles.statusToneNeutral,
  info: styles.statusToneInfo,
  primary: styles.statusTonePrimary,
  warning: styles.statusToneWarning,
  success: styles.statusToneSuccess,
  danger: styles.statusToneDanger,
  closed: styles.statusToneClosed,
};

const SUCCESS_MESSAGE_TIMEOUT_MS = 3000;
const ASSIGNMENT_SUCCESS_CLOSE_DELAY_MS = 1500;
const EMPTY_TEAM_MEMBERS: readonly ITeamMemberWorkload[] = [];

export type TicketActionType = "menu" | "triage" | "assign" | "status" | "waitApproval" | "resolve" | "resolutionContent" | "correctScope" | "editMetadata" | "close" | "approve" | "reject" | "reopen" | "cancel" | "escalate" | "worklog" | "milestone";
export interface ITicketMutationResult { readonly warning?: string; readonly version?: string; }
export interface ITicketAssignmentSubmissionResult extends ITicketMutationResult {}

export interface ITicketActionPanelProps {
  isOpen: boolean;
  ticket: ITicket | null;
  capabilities?: Readonly<Record<string, boolean>>;
  initialAction?: TicketActionType;
  isActionContextLoading?: boolean;
  actionContextError?: string;
  onRetryActionContext?(): void;
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  severities?: readonly { id: number; code: string; label?: string }[];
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
  canApprove?: boolean;
  canReject?: boolean;
  canReopen?: boolean;
  canCancel?: boolean;
  canWorklog?: boolean;
  canMilestone?: boolean;
  canCorrectScope?: boolean;
  canOverrideSla?: boolean;
  onClose(): void;
  onNavigateToDetail?(ticketId: number | string): void;
  onTriage?(ticketId: number | string, selection: ITicketTriageSelection): Promise<void> | void;
  onSubmitTriage?(ticketId: number | string, values: ITriageFormValues, expectedVersion?: string): Promise<void> | void;
  onAssign?(ticketId: number | string, assigneeEmail: string): Promise<void> | void;
  onSubmitAssignment?(ticketId: number | string, values: IAssignmentFormValues, expectedVersion?: string): Promise<ITicketAssignmentSubmissionResult | string | void> | ITicketAssignmentSubmissionResult | string | void;
  onChangeStatus?(ticketId: number | string, status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string): Promise<void> | void;
  onStatusChange?(ticketId: number | string, nextStatus: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string): Promise<void> | void;
  onResolve?(ticketId: number | string, content: ITicketResolutionContent, expectedVersion?: string, closureFormResponseId?: number): Promise<void> | void;
  onUpdateResolutionContent?(ticketId: number | string, content: ITicketResolutionContent, expectedVersion?: string): Promise<void> | void;
  onCloseTicket?(ticketId: number | string, closureNote: string, content: ITicketResolutionContent, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onApprove?(ticketId: number | string, note?: string, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onApproveWaiting?(ticketId: number | string, note?: string, expectedVersion?: string): Promise<void> | void;
  onReject?(ticketId: number | string, reason: string, expectedVersion?: string): Promise<void> | void;
  onRejectWaiting?(ticketId: number | string, reason: string, expectedVersion?: string): Promise<void> | void;
  onReopen?(ticketId: number | string, reason: string, expectedVersion?: string): Promise<void> | void;
  onCancel?(ticketId: number | string, reason: string, expectedVersion?: string): Promise<void> | void;
  onEscalate?(ticketId: number | string, reason: string, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onWorklog?(ticketId: number | string, input: ITicketWorklogInput, expectedVersion?: string): Promise<string | void> | string | void;
  onMilestone?(ticketId: number | string, milestone: TicketManualMilestone, expectedVersion?: string): Promise<void> | void;
  onCorrectScope?(ticketId: number | string, values: ITicketScopeCorrectionValues, expectedVersion?: string): Promise<ITicketMutationResult | void> | ITicketMutationResult | void;
  onUpdateMetadata?(ticketId: number | string, values: IUpdateTicketMetadataValues, expectedVersion?: string): Promise<ITicketMutationResult | void> | ITicketMutationResult | void;
  closureFormGateway?: ITicketWorkflowFormGateway;
}

export const TicketActionPanel: React.FC<ITicketActionPanelProps> = ({
  isOpen,
  ticket,
  capabilities,
  initialAction = "menu",
  isActionContextLoading = false,
  actionContextError,
  onRetryActionContext,
  catalogAdapter,
  routingAdapter,
  severities = [],
  ticketTypes = [],
  triageOptions = [],
  categoryOptions = [],
  priorityOptions = [],
  availableTeams = [],
  teamMembers = EMPTY_TEAM_MEMBERS,
  // No persisted TKT override contract exists in the current SharePoint
  // snapshot; fail closed until a real capability is injected.
  canOverrideSla = false,
  onClose,
  onTriage,
  onSubmitTriage,
  onAssign,
  onSubmitAssignment,
  onChangeStatus,
  onStatusChange,
  onResolve,
  onUpdateResolutionContent,
  onCloseTicket,
  onApprove,
  onApproveWaiting,
  onReject,
  onRejectWaiting,
  onReopen,
  onCancel,
  onEscalate,
  onWorklog,
  onMilestone,
  onCorrectScope,
  onUpdateMetadata,
  closureFormGateway,
}) => {
  const [activeAction, setActiveAction] = React.useState<TicketActionType>(initialAction);
  const [assignmentLoadedKey, setAssignmentLoadedKey] = React.useState<string>();
  const panelRequestKey = JSON.stringify([isOpen, ticket?.id]);
  const assignmentLoadKey = JSON.stringify([panelRequestKey, activeAction]);
  const handleInitialAssignmentLoad = React.useCallback(() => {
    setAssignmentLoadedKey(assignmentLoadKey);
  }, [assignmentLoadKey]);
  const [currentWizardStep, setCurrentWizardStep] = React.useState<1 | 2>(1);
  const [error, setError] = React.useState<string | undefined>();
  const [successMessage, setSuccessMessage] = React.useState<string | undefined>();
  const [warningMessage, setWarningMessage] = React.useState<string | undefined>();
  const [closeAfterSuccess, setCloseAfterSuccess] = React.useState(false);
  const [isStatusSubmitting, setIsStatusSubmitting] = React.useState(false);
  const [triageRoutingContext, setTriageRoutingContext] = React.useState<Pick<ITicketRoutingContext, "severity" | "slaKey">>();
  const statusSubmissionRef = React.useRef(false);
  const [isCombinedSubmitting, setIsCombinedSubmitting] = React.useState(false);
  const [isCombinedScopeReady, setIsCombinedScopeReady] = React.useState(false);
  const [isCombinedAssignmentReady, setIsCombinedAssignmentReady] = React.useState(false);
  const [combinedSummary, setCombinedSummary] = React.useState("");
  const [combinedDescription, setCombinedDescription] = React.useState("");
  const combinedScopeValuesRef = React.useRef<ITicketScopeCorrectionValues>();
  const combinedAssignmentValuesRef = React.useRef<IAssignmentFormValues>();
  const combinedMetadataVersionRef = React.useRef<string>();
  const combinedMetadataSavedRef = React.useRef(false);
  const combinedScopeVersionRef = React.useRef<string>();
  const combinedScopeSavedRef = React.useRef(false);
  const combinedSubmittingRef = React.useRef(false);
  const handleCombinedScopeChange = React.useCallback((values: ITicketScopeCorrectionValues, isReady: boolean): void => {
    combinedScopeValuesRef.current = values;
    setIsCombinedScopeReady(isReady);
  }, []);
  const handleCombinedAssignmentChange = React.useCallback((values: IAssignmentFormValues, isReady: boolean): void => {
    combinedAssignmentValuesRef.current = values;
    setIsCombinedAssignmentReady(isReady);
  }, []);
  const resetCombinedState = React.useCallback((): void => {
    setIsCombinedSubmitting(false);
    setIsCombinedScopeReady(false);
    setIsCombinedAssignmentReady(false);
    combinedScopeValuesRef.current = undefined;
    combinedAssignmentValuesRef.current = undefined;
    combinedMetadataVersionRef.current = undefined;
    combinedMetadataSavedRef.current = false;
    combinedScopeVersionRef.current = undefined;
    combinedScopeSavedRef.current = false;
    combinedSubmittingRef.current = false;
  }, []);
  const effectiveCapabilities = ticket?.workflowCapabilities || capabilities;
  const isOutOfScope = Boolean(ticket && (ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope"));
  const hasCapability = React.useCallback(
    (action: TicketActionType): boolean => hasTicketActionCapability(action, ticket, effectiveCapabilities),
    [effectiveCapabilities, ticket],
  );
  const catalogMode = getTicketActionCatalogMode(activeAction);

  // Load catalog từ SharePoint backend qua catalogAdapter — xử lý async và sync prop tự động
  const catalog = useTicketFormCatalog({
    catalogAdapter,
    includeTeamMembers: false,
    severityOptions: severities,
    priorityOptions,
    activeCustomerId: ticket?.customerId,
    activeProjectId: ticket?.supportProjectId,
    isOutOfScope,
    mode: isOpen ? catalogMode : "idle",
    requestKey: panelRequestKey,
  });

  React.useEffect(() => {
    if (!isOpen || activeAction !== "assign" || catalog.isLoading) setAssignmentLoadedKey(undefined);
  }, [isOpen, activeAction, catalog.isLoading]);

  const resolveSlaConfiguration = React.useCallback(
    (projectId: number, severityId: number) => {
      if (!catalogAdapter) return Promise.reject(new Error("SLA configuration gateway is not configured for Ticket triage."));
      return catalogAdapter.resolveSlaConfiguration(projectId, severityId);
    },
    [catalogAdapter],
  );
  const resolveOutOfScopeSla = React.useCallback(
    () => {
      if (!catalogAdapter) return Promise.reject(new Error("SLA Ngoài phạm vi chưa được cấu hình cho Ticket."));
      return catalogAdapter.resolveOutOfScopeSla();
    },
    [catalogAdapter],
  );

  // Effective severities come from Project coverage for normal Tickets and
  // from the global catalog for OutOfScope triage.
  const effectiveSeverities = React.useMemo(() => {
    return catalog.severities;
  }, [catalog.severities]);

  // Effective ticket types: prop → adapter (Incident/Service Request/etc.) → ticket snapshot
  // KHÔNG dùng triageOptions (SLA policies) làm ticket types
  const effectiveTicketTypes = React.useMemo<readonly ITicketTypeChoice[]>(() => {
    const ticketType = ticket?.ticketType;

    if (ticketTypes.length > 0) return ticketTypes;
    if (catalog.ticketTypes.length > 0) {
      return catalog.ticketTypes.map((t) => ({
        key: t.value,
        label: t.label,
      }));
    }
    if (ticketType) {
      return [{ key: ticketType, label: ticketType }];
    }
    return [];
  }, [ticketTypes, catalog.ticketTypes, ticket?.ticketType]);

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
  const effectiveTeamMembers = teamMembers;



  React.useEffect(() => {
    setActiveAction(initialAction);
    setCurrentWizardStep(initialAction === "assign" ? 2 : 1);
    setError(undefined);
    setSuccessMessage(undefined);
    setWarningMessage(undefined);
    setCloseAfterSuccess(false);
    setIsStatusSubmitting(false);
    setTriageRoutingContext(undefined);
    statusSubmissionRef.current = false;
    setCombinedSummary(ticket?.summary || "");
    setCombinedDescription(ticket?.description || "");
    resetCombinedState();
  }, [initialAction, isOpen, resetCombinedState, ticket?.id]);

  React.useEffect(() => {
    if (!isOpen || isActionContextLoading) return;
    setCombinedSummary(ticket?.summary || "");
    setCombinedDescription(ticket?.description || "");
  }, [isActionContextLoading, isOpen, ticket?.description, ticket?.id, ticket?.summary]);

  React.useEffect(() => {
    resetCombinedState();
  }, [activeAction, resetCombinedState]);

  React.useEffect(() => {
    if (activeAction !== "menu" && !hasCapability(activeAction)) setActiveAction("menu");
  }, [activeAction, hasCapability]);

  React.useEffect(() => {
    if (!successMessage) return undefined;
    const messageTimeoutId = setTimeout(() => {
      setSuccessMessage(undefined);
    }, SUCCESS_MESSAGE_TIMEOUT_MS);
    const closeTimeoutId = closeAfterSuccess
      ? setTimeout(onClose, ASSIGNMENT_SUCCESS_CLOSE_DELAY_MS)
      : undefined;
    return () => {
      clearTimeout(messageTimeoutId);
      if (closeTimeoutId !== undefined) clearTimeout(closeTimeoutId);
    };
  }, [closeAfterSuccess, onClose, successMessage]);

  if (!ticket) return null;

  const routingCustomer = (catalog.customers || []).find((customer) => customer.id === ticket.customerId);
  const routingProject = (catalog.projects || []).find((project) => project.id === ticket.supportProjectId);
  const routingRegion = resolveTicketRoutingRegion(routingProject?.region, routingCustomer?.region);
  const isRoutingContextReady = (!ticket.customerId || Boolean(routingCustomer))
    && (!ticket.supportProjectId || catalog.isLoadingProjects !== true);
  const assignmentRoutingContext = buildTicketRoutingContext({
    customerKey: ticket.customerSnapshot?.code,
    projectKey: ticket.projectSnapshot?.code,
    region: routingRegion,
    slaKey: triageRoutingContext?.slaKey || ticket.slaSnapshot?.policyCode,
    severity: triageRoutingContext?.severity || ticket.severityCode || ticket.severity,
    domainKey: ticket.domainKey,
    specializationKey: ticket.specializationKey,
  });

  const availability = getTicketActionAvailability({
    ticket, capabilities: effectiveCapabilities,
    hasTriageHandler: Boolean(onSubmitTriage || onTriage), hasAssignmentHandler: Boolean(onSubmitAssignment || onAssign),
    hasResolveHandler: Boolean(onResolve), hasCloseHandler: Boolean(onCloseTicket), hasWorklogHandler: Boolean(onWorklog),
    hasResolutionContentHandler: Boolean(onUpdateResolutionContent), hasMilestoneHandler: Boolean(onMilestone),
  });
  const { currentStatus: currentStatusStr, isNewStatus, isAssigned, canTriage: effectiveCanTriage, canAssign: effectiveCanAssign,
    canResolve: effectiveCanResolve, canClose: effectiveCanClose, canWorklog: effectiveCanWorklog,
    canUpdateResolutionContent: effectiveCanUpdateResolutionContent, canMilestone: effectiveCanMilestone } = availability;
  const allows = (capability: string): boolean => effectiveCapabilities?.[capability] === true;
  const canCombineAssignmentAndScope = Boolean(
    effectiveCanAssign
    && ticket.status !== "New"
    && isOutOfScope
    && Boolean(onCorrectScope)
    && hasCapability("correctScope"),
  );
  const isCombinedUpdateInformation = activeAction === "assign" && canCombineAssignmentAndScope;
  const canEditAssignmentMetadata = Boolean(
    onUpdateMetadata && ((ticket.status as string) === "Triage" || ticket.status === "Triaged" || ticket.status === "Assigned" || ticket.status === "InProgress"),
  );
  const hasPrimaryAssignee = Boolean(ticket.assigneeEmail?.trim());
  const hasAssignedTeam = Boolean(ticket.assignedTeamId);
  const statusAction = getTicketStatusAction(
    ticket,
    effectiveCapabilities,
    Boolean(onChangeStatus || onStatusChange),
  );
  const panelTitle = isCombinedUpdateInformation
    ? `Cập nhật thông tin ${ticket.ticketNumber || `#${ticket.id}`}`
    : activeAction === "triage" || activeAction === "assign"
      ? `Phân loại & Phân bổ nhân sự ${ticket.ticketNumber || `#${ticket.id}`}`
      : `Thao tác Ticket ${ticket.ticketNumber || `#${ticket.id}`}`;

  // Handler: Triage submit — điều phối lời gọi callback sang parent
  const handleTriageSubmit = async (values: ITriageFormValues): Promise<void> => {
    setError(undefined);
    try {
      if (onSubmitTriage) {
        await onSubmitTriage(ticket.id, values, ticket.version);
      } else if (onTriage) {
        if (!values.severityId || !values.severity || !ticket.supportProjectId) {
          throw new Error("Không thể phân loại phiếu khi thiếu dự án hoặc mức độ nghiêm trọng hợp lệ.");
        }
        await onTriage(ticket.id, {
          severityId: values.severityId,
          severity: values.severity,
          supportProjectId: ticket.supportProjectId,
          categoryId: Number(values.categoryCode) || 0,
          ticketType: values.ticketType,
        });
      }
      setSuccessMessage("Đã hoàn tất phân loại phiếu.");
    } catch (err) {
      setError(toTicketUserMessage(err, "Không thể lưu kết quả phân loại."));
      throw err;
    }
  };

  // Handler: Assignment submit — điều phối lời gọi callback sang parent
  const handleAssignmentSubmit = async (values: IAssignmentFormValues): Promise<void> => {
    setError(undefined);
    try {
      let warning: string | undefined;
      let assignmentVersion = ticket.version;
      const summary = combinedSummary.trim();
      const description = combinedDescription.trim();
      if (canEditAssignmentMetadata && onUpdateMetadata) {
        if (!summary) throw new Error("Vui lòng nhập tiêu đề phiếu yêu cầu.");
        if (!combinedMetadataSavedRef.current) {
          const metadataChanged = summary !== (ticket.summary || "").trim() || description !== (ticket.description || "").trim();
          if (metadataChanged) {
            const metadataResult = await onUpdateMetadata(ticket.id, {
              summary,
              description,
              requesterName: ticket.requesterName,
              requesterEmail: ticket.requesterEmail,
              source: ticket.source,
              reason: "Cập nhật thông tin trong quá trình phân bổ nhân sự.",
            }, ticket.version);
            if (!metadataResult || !metadataResult.version) throw new Error("Không nhận được phiên bản Ticket mới sau khi cập nhật thông tin.");
            assignmentVersion = metadataResult.version;
            combinedMetadataVersionRef.current = assignmentVersion;
            warning = metadataResult.warning;
          }
          combinedMetadataSavedRef.current = true;
        } else {
          assignmentVersion = combinedMetadataVersionRef.current || ticket.version;
        }
      }
      if (isTicketAssignmentUnchanged(ticket, values)) {
        // Keep the persisted assignment when the user edits only Ticket metadata.
      } else if (onSubmitAssignment) {
        const result = await onSubmitAssignment(ticket.id, values, assignmentVersion);
        const assignmentWarning = typeof result === "string"
          ? result
          : result && typeof result === "object"
            ? result.warning
            : undefined;
        warning = [warning, assignmentWarning].filter(Boolean).join(" ") || undefined;
      } else if (onAssign) {
        await onAssign(ticket.id, String(values.primaryAssigneeId));
      }
      setSuccessMessage(ticket.assigneeEmail?.trim()
        ? "Đã cập nhật phân bổ thành công."
        : "Đã phân công và bắt đầu xử lý phiếu thành công.");
      setWarningMessage(warning);
      setCloseAfterSuccess(true);
    } catch (err) {
      setError(toTicketUserMessage(err, "Không thể phân bổ nhân sự."));
      throw err;
    }
  };

  const handleCombinedUpdate = async (): Promise<void> => {
    if (combinedSubmittingRef.current) return;
    const scopeValues = combinedScopeValuesRef.current;
    const assignmentValues = combinedAssignmentValuesRef.current;
    const summary = combinedSummary.trim();
    const description = combinedDescription.trim();
    if (!scopeValues || !isCombinedScopeReady || !assignmentValues || !isCombinedAssignmentReady) {
      setError("Vui lòng hoàn tất các trường bắt buộc trước khi cập nhật.");
      return;
    }
    if (canEditAssignmentMetadata && !summary) {
      setError("Vui lòng nhập tiêu đề phiếu yêu cầu.");
      return;
    }
    if (!onCorrectScope || (!onSubmitAssignment && !onAssign)) return;

    combinedSubmittingRef.current = true;
    setIsCombinedSubmitting(true);
    setError(undefined);
    setWarningMessage(undefined);
    try {
      const warnings: string[] = [];
      const metadataChanged = canEditAssignmentMetadata
        && (summary !== (ticket.summary || "").trim() || description !== (ticket.description || "").trim());
      if (canEditAssignmentMetadata && onUpdateMetadata && !combinedMetadataSavedRef.current) {
        if (metadataChanged) {
          const metadataResult = await onUpdateMetadata(ticket.id, {
            summary,
            description,
            requesterName: ticket.requesterName,
            requesterEmail: ticket.requesterEmail,
            source: ticket.source,
            reason: scopeValues.reason.trim(),
          }, ticket.version);
          if (!metadataResult || !metadataResult.version) {
            throw new Error("Không nhận được phiên bản Ticket mới sau khi cập nhật thông tin.");
          }
          combinedMetadataVersionRef.current = metadataResult.version;
          if (metadataResult.warning) warnings.push(metadataResult.warning);
        } else {
          combinedMetadataVersionRef.current = ticket.version;
        }
        combinedMetadataSavedRef.current = true;
      }

      let assignmentVersion = combinedScopeVersionRef.current;
      if (!combinedScopeSavedRef.current) {
        const scopeResult = await onCorrectScope(
          ticket.id,
          scopeValues,
          combinedMetadataVersionRef.current || ticket.version,
        );
        if (!scopeResult || !scopeResult.version) {
          throw new Error("Không nhận được phiên bản Ticket mới sau khi cập nhật phạm vi.");
        }
        assignmentVersion = scopeResult.version;
        combinedScopeVersionRef.current = assignmentVersion;
        combinedScopeSavedRef.current = true;
        if (scopeResult.warning) warnings.push(scopeResult.warning);
      }

      if (onSubmitAssignment) {
        const result = await onSubmitAssignment(ticket.id, assignmentValues, assignmentVersion);
        const warning = typeof result === "string"
          ? result
          : result && typeof result === "object"
            ? result.warning
            : undefined;
        if (warning) warnings.push(warning);
      } else if (onAssign) {
        await onAssign(ticket.id, String(assignmentValues.primaryAssigneeId));
      }
      setSuccessMessage("Đã cập nhật thông tin Ticket thành công.");
      setWarningMessage(warnings.length > 0 ? warnings.join(" ") : undefined);
      setCloseAfterSuccess(true);
    } catch (err) {
      setError(toTicketUserMessage(err, "Không thể cập nhật thông tin Ticket."));
    } finally {
      combinedSubmittingRef.current = false;
      setIsCombinedSubmitting(false);
    }
  };

  const handleBack = (): void => {
    setError(undefined);
    setSuccessMessage(undefined);
    setWarningMessage(undefined);
    if (initialAction === "menu") {
      setActiveAction("menu");
      return;
    }
    onClose();
  };

  const handleStatusAction = async (action: TicketStatusAction): Promise<void> => {
    if (statusSubmissionRef.current) return;
    if (action === "wait") {
      setActiveAction("status");
      return;
    }
    if (!hasAssignedTeam || !hasPrimaryAssignee || !allows("canWork")) return;

    const changeStatus = onStatusChange || onChangeStatus;
    if (!changeStatus) return;
    statusSubmissionRef.current = true;
    setIsStatusSubmitting(true);
    setError(undefined);
    try {
      await changeStatus(ticket.id, "InProgress", undefined, undefined, ticket.version);
      setSuccessMessage(action === "start"
        ? "Đã bắt đầu xử lý phiếu yêu cầu."
        : "Đã tiếp tục xử lý phiếu yêu cầu.");
      setCloseAfterSuccess(true);
    } catch (err) {
      setError(toTicketUserMessage(err, "Không thể cập nhật trạng thái phiếu yêu cầu."));
    } finally {
      statusSubmissionRef.current = false;
      setIsStatusSubmitting(false);
    }
  };

  const customerDisplay = ticket.customerSnapshot?.name || ticket.customerSnapshot?.code || "Chưa xác định";
  const projectDisplay = ticket.projectSnapshot?.name || ticket.projectSnapshot?.code || "Chưa gán";
  const primaryAssigneeDisplay = ticket.assigneeName
    ? (ticket.assigneeEmail ? `${ticket.assigneeName} (${ticket.assigneeEmail})` : ticket.assigneeName)
    : (ticket.assigneeEmail || "Chưa gán");
  const isWizard = activeAction === "triage" || activeAction === "assign";
  const isPanelLoading = isWizard && !catalog.error && (
    catalog.isLoading || (activeAction === "assign" && assignmentLoadedKey !== assignmentLoadKey)
  );
  const isActionContextBlocked = isActionContextLoading || Boolean(actionContextError);

  const statusPresentation = getTicketStatusPresentation(currentStatusStr);
  const statusToneClass = STATUS_TONE_CLASS[statusPresentation.tone] || styles.statusToneNeutral;

  return (
    <SidePanel isOpen={isOpen} title={panelTitle} onClose={onClose} width="wide" allowFullscreen={true}>
      <div className={styles.panelContent} aria-busy={Boolean(isPanelLoading || isActionContextLoading)}>
        {isPanelLoading && (
          <div className={styles.panelLoading} role="status" aria-live="polite">
            <Spinner size="large" label="Đang tải thông tin phiếu..." />
          </div>
        )}
        {isActionContextLoading && (
          <InlineAlert type="info" message="Đang cập nhật dữ liệu mới nhất của phiếu. Các thao tác lưu sẽ được mở sau khi hoàn tất." />
        )}
        {actionContextError && (
          <div>
            <InlineAlert type="error" message={actionContextError} />
            {onRetryActionContext && (
              <ActionButton iconName="Refresh" label="Thử lại tải dữ liệu phiếu" onClick={onRetryActionContext} variant="ghost" />
            )}
          </div>
        )}
        <fieldset
          disabled={isActionContextBlocked}
          style={{ border: 0, margin: 0, minWidth: 0, padding: 0 }}
        >
        <div hidden={Boolean(isPanelLoading || isActionContextLoading)}>
          {/* Thông tin tóm tắt Ticket */}
          <div className={styles.ticketSummaryCard}>
            <div className={`${styles.ticketSummaryHeader} ${styles.ticketMeta}`}>
              <div className={styles.ticketTitleBlock}>
                {activeAction !== "triage" && activeAction !== "assign" && (
                  <h3 className={styles.ticketNumberHeading}>{ticket.ticketNumber || `#${ticket.id}`}</h3>
                )}
                <div className={`${styles.ticketSubjectText} ${styles.ticketSubject}`}>{ticket.summary}</div>
              </div>
              <span className={`${styles.statusBadge} ${statusToneClass}`}>
                <Icon aria-hidden="true" iconName="CircleFill" />
                <span>{statusPresentation.label}</span>
              </span>
            </div>

            <div className={styles.summaryDivider} />

            <dl className={styles.gridInfo}>
              <div>
                <dt>Người yêu cầu:</dt>
                <dd>{formatSupportContact(ticket.requesterName, ticket.requesterEmail)}</dd>
              </div>
              <div>
                <dt>Khách hàng / Dự án:</dt>
                <dd>{customerDisplay} / {projectDisplay}</dd>
              </div>
              <div>
                <dt>Nhân viên phụ trách:</dt>
                <dd>{primaryAssigneeDisplay}</dd>
              </div>
              <div>
                <dt>Mức độ nghiêm trọng:</dt>
                <dd>{getTicketSeverityDisplay(ticket)}</dd>
              </div>
            </dl>
          </div>

      {error && <InlineAlert type="error" message={error} />}
      {catalog.error && (
        <div>
          <InlineAlert type="error" message={`Không thể tải catalog SharePoint: ${catalog.error}`} />
          <ActionButton iconName="Refresh" label="Thử lại tải dữ liệu" onClick={catalog.retry} variant="ghost" />
        </div>
      )}
      {successMessage && (
        <div className={styles.successAlertWrapper}>
          <InlineAlert type="success" message={successMessage} />
        </div>
      )}
      {warningMessage && <InlineAlert type="warning" message={warningMessage} />}

      {/* Stepper điều hướng Phân loại → Phân bổ nhân sự */}
      {(activeAction === "triage" || (activeAction === "assign" && !isCombinedUpdateInformation)) && (
        <TicketStepperHeader
          currentStep={currentWizardStep}
          canNavigateToStep1={effectiveCanTriage}
          canNavigateToStep2={allows("canAssign") && (currentStatusStr === "Triage" || currentWizardStep === 2)}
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
          canTriage={effectiveCanTriage}
          canAssign={effectiveCanAssign}
          canCombineAssignmentAndScope={canCombineAssignmentAndScope}
          statusAction={statusAction}
          isStatusSubmitting={isStatusSubmitting}
          canResolve={effectiveCanResolve}
          canClose={effectiveCanClose}
          canApprove={Boolean(onApprove) && allows("canApprove")}
          canEscalate={Boolean(onEscalate) && allows("canEscalate")}
          canReject={Boolean(onReject) && allows("canReject")}
          canReopen={Boolean(onReopen) && allows("canReopen")}
          canCancel={Boolean(onCancel) && allows("canCancel")}
          canWorklog={effectiveCanWorklog}
          canUpdateResolutionContent={effectiveCanUpdateResolutionContent}
          canMilestone={effectiveCanMilestone}
          canCorrectScope={Boolean(onCorrectScope) && hasCapability("correctScope")}
          canEditMetadata={Boolean(onUpdateMetadata) && (ticket.status === "New" || (ticket.status as string) === "Triage" || ticket.status === "Triaged" || ticket.status === "Assigned")}
          onSelectAction={(action) => {
            resetCombinedState();
            setCombinedSummary(ticket.summary || "");
            setCombinedDescription(ticket.description || "");
            if (action === "triage") setCurrentWizardStep(1);
            if (action === "assign") setCurrentWizardStep(2);
            setActiveAction(action);
          }}
          onRunStatusAction={(action) => void handleStatusAction(action)}
        />
      )}

      {/* Bước 1: Phân loại Ticket */}
      {activeAction === "triage" && (
        <TicketTriageStep
          canAssign={allows("canAssign")}
          canOverrideSla={canOverrideSla}
          catalogAdapter={catalogAdapter}
          onClose={onClose}
          onContinueToAssign={() => {
            resetCombinedState();
            setCombinedSummary(ticket.summary || "");
            setCombinedDescription(ticket.description || "");
            setCurrentWizardStep(2);
            setActiveAction("assign");
          }}
          // Return the Promise so the Triage VM waits for SharePoint persistence
          // before marking the step successful or moving to Assignment.
          onSubmitTriage={handleTriageSubmit}
          onTriageSaved={setTriageRoutingContext}
          priorityOptions={effectivePriorityOptions}
          resolveSlaConfiguration={catalogAdapter ? resolveSlaConfiguration : undefined}
          resolveOutOfScopeSla={isOutOfScope ? resolveOutOfScopeSla : undefined}
          isLoadingSeverities={catalog.isLoadingSeverities}
          severities={effectiveSeverities}
          routingAdapter={routingAdapter}
          routingRegion={routingRegion}
          isRoutingContextReady={isRoutingContextReady}
          ticket={ticket}
          ticketTypes={effectiveTicketTypes}
        />
      )}

      {/* Bước 2: Phân bổ nhân sự */}
      {isOpen && activeAction === "assign" && !catalog.error && (
        <>
          {canEditAssignmentMetadata && (
            <div className={styles.formBox}>
              <h4>Thông tin phiếu hỗ trợ kỹ thuật</h4>
              <CustomTextField
                disabled={isCombinedSubmitting || combinedMetadataSavedRef.current}
                label="Tiêu đề phiếu"
                onChange={setCombinedSummary}
                placeholder="Nhập tiêu đề phiếu..."
                required
                value={combinedSummary}
              />
              <CustomTextField
                disabled={isCombinedSubmitting || combinedMetadataSavedRef.current}
                label="Mô tả chi tiết"
                multiline
                onChange={setCombinedDescription}
                placeholder="Nhập mô tả chi tiết sự cố / yêu cầu..."
                rows={3}
                value={combinedDescription}
              />
              <span className={styles.helperText}>
                {isCombinedUpdateInformation
                  ? "Lý do hiệu chỉnh phạm vi bên dưới sẽ được ghi nhận làm căn cứ cập nhật thông tin phiếu."
                  : "Tiêu đề và mô tả sẽ được lưu cùng lần cập nhật phân bổ nhân sự."}
              </span>
            </div>
          )}
          {isCombinedUpdateInformation && onCorrectScope && (
            <TicketScopeCorrectionForm
              catalogAdapter={catalogAdapter}
              embedded
              onBack={handleBack}
              onError={setError}
              onSubmit={async (values, expectedVersion) => {
                await onCorrectScope(ticket.id, values, expectedVersion);
              }}
              onValuesChange={handleCombinedScopeChange}
              onSuccess={() => undefined}
              ticket={ticket}
            />
          )}
          <TicketAssignmentStep
            key={assignmentLoadKey}
            canBackToTriage={isCombinedUpdateInformation ? false : effectiveCanTriage}
            embedded={isCombinedUpdateInformation}
            onInitialLoadComplete={handleInitialAssignmentLoad}
            availableTeams={effectiveAvailableTeams}
            catalogAdapter={catalogAdapter}
            routingAdapter={routingAdapter}
            routingContext={assignmentRoutingContext}
            isRoutingContextReady={isRoutingContextReady}
            onBackToTriage={() => {
              setCurrentWizardStep(1);
              setActiveAction("triage");
            }}
            onAssignmentChange={isCombinedUpdateInformation ? handleCombinedAssignmentChange : undefined}
            onSubmitAssignment={handleAssignmentSubmit}
            teamMembers={effectiveTeamMembers}
            ticket={ticket}
          />
          {isCombinedUpdateInformation && (
            <div className={`${styles.stickyFooter} ${styles.assignmentFooter}`}>
              <div className={styles.assignmentFooterContent}>
                <div className={styles.assignmentFooterActions}>
                  <ActionButton
                    disabled={!isCombinedScopeReady || !isCombinedAssignmentReady || (canEditAssignmentMetadata && !combinedSummary.trim()) || isCombinedSubmitting}
                    iconName="Save"
                    label={isCombinedSubmitting ? "Đang cập nhật..." : "Cập nhật"}
                    loading={isCombinedSubmitting}
                    onClick={() => void handleCombinedUpdate()}
                    variant="full"
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}


      {/* Nghiệp vụ: Cập nhật Trạng thái */}
      {activeAction === "status" && (
        <TicketStatusChangeForm
          ticket={ticket}
          onBack={handleBack}
          onChangeStatus={onChangeStatus}
          onStatusChange={onStatusChange}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          onError={setError}
        />
      )}

      {activeAction === "waitApproval" && (
        <TicketWaitingApprovalForm
          onApprove={onApproveWaiting ? (ticketId, note, expectedVersion) => onApproveWaiting(ticketId, note, expectedVersion) : undefined}
          onBack={handleBack}
          onError={setError}
          onReject={onRejectWaiting ? (ticketId, reason, expectedVersion) => onRejectWaiting(ticketId, reason, expectedVersion) : undefined}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          ticket={ticket}
        />
      )}

      {/* Nghiệp vụ: Hoàn tất Xử lý */}
      {activeAction === "resolve" && (
        <TicketResolveForm
          ticket={ticket}
          onBack={handleBack}
          onResolve={onResolve}
          closureFormGateway={closureFormGateway}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          onError={setError}
        />
      )}

      {activeAction === "resolutionContent" && onUpdateResolutionContent && (
        <TicketResolutionContentForm
          ticket={ticket}
          onBack={handleBack}
          onSubmit={onUpdateResolutionContent}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          onError={setError}
        />
      )}

      {activeAction === "correctScope" && onCorrectScope && (
        <TicketScopeCorrectionForm
          catalogAdapter={catalogAdapter}
          onBack={handleBack}
          onError={setError}
          onSubmit={async (values, expectedVersion) => {
            await onCorrectScope(ticket.id, values, expectedVersion);
          }}
          onSuccess={(message) => { setSuccessMessage(message); onClose(); }}
          ticket={ticket}
        />
      )}

      {activeAction === "editMetadata" && onUpdateMetadata && (
        <TicketMetadataEditForm
          catalogAdapter={catalogAdapter}
          onBack={handleBack}
          onError={setError}
          onSubmit={async (values, expectedVersion) => {
            await onUpdateMetadata(ticket.id, values, expectedVersion);
          }}
          onSuccess={(message) => { setSuccessMessage(message); onClose(); }}
          ticket={ticket}
        />
      )}

      {/* Nghiệp vụ: Đóng Phiếu Yêu cầu */}
      {activeAction === "close" && (
        <TicketReasonActionForm
          closureFormGateway={closureFormGateway}
          dynamicFormAction="Close"
          resolutionContentMode="close"
          ticket={ticket}
          onBack={handleBack}
          onSubmit={(ticketId, note, expectedVersion, formResponseId, content) => content && onCloseTicket?.(ticketId, note, content, expectedVersion, formResponseId)}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          onError={setError}
          placeholder="Nhập ghi chú / bằng chứng đóng yêu cầu..."
          reasonRequired={false}
          requireConfirmation={false}
          submitLabel="Đóng phiếu yêu cầu"
          title="Đóng phiếu yêu cầu"
        />
      )}

      {activeAction === "approve" && onApprove && (
        <TicketReasonActionForm
          closureFormGateway={closureFormGateway}
          dynamicFormAction="Approve"
          resolutionContentMode="readonly"
          onBack={handleBack}
          onError={setError}
          onSubmit={(ticketId, note, expectedVersion, formResponseId) => onApprove(ticketId, note, expectedVersion, formResponseId)}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          placeholder="Nhập ghi chú phê duyệt (nếu có)..."
          reasonRequired={false}
          submitLabel="Phê duyệt đóng phiếu"
          ticket={ticket}
          title="Phê duyệt và đóng phiếu"
        />
      )}

      {activeAction === "escalate" && onEscalate && (
        <TicketReasonActionForm
          closureFormGateway={closureFormGateway}
          dynamicFormAction="Escalate"
          onBack={handleBack}
          onError={setError}
          onSubmit={(ticketId, reason, expectedVersion, formResponseId) => onEscalate(ticketId, reason, expectedVersion, formResponseId)}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          placeholder="Nhập lý do chuyển cấp..."
          submitLabel="Chuyển cấp phiếu"
          ticket={ticket}
          title="Chuyển cấp Ticket"
        />
      )}

      {activeAction === "reject" && onReject && (
        <TicketReasonActionForm
          onBack={handleBack}
          onError={setError}
          onSubmit={(ticketId, reason, expectedVersion) => onReject(ticketId, reason, expectedVersion)}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          placeholder="Nhập lý do từ chối..."
          submitLabel="Từ chối phê duyệt"
          ticket={ticket}
          title="Từ chối phê duyệt"
        />
      )}

      {activeAction === "reopen" && onReopen && (
        <TicketReasonActionForm
          onBack={handleBack}
          onError={setError}
          onSubmit={(ticketId, reason, expectedVersion) => onReopen(ticketId, reason, expectedVersion)}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          placeholder="Nhập lý do mở lại phiếu..."
          requireConfirmation={false}
          submitLabel="Mở lại phiếu"
          ticket={ticket}
          title="Mở lại Ticket"
        />
      )}

      {activeAction === "cancel" && onCancel && (
        <TicketReasonActionForm
          onBack={handleBack}
          onError={setError}
          onSubmit={(ticketId, reason, expectedVersion) => onCancel(ticketId, reason, expectedVersion)}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          placeholder="Nhập lý do hủy phiếu..."
          requireConfirmation={false}
          submitLabel="Hủy phiếu"
          ticket={ticket}
          title="Hủy Ticket"
        />
      )}

      {activeAction === "worklog" && onWorklog && (
        <TicketWorklogForm
          onBack={handleBack}
          onError={setError}
          onSubmit={(ticketId, input, expectedVersion) => {
            setWarningMessage(undefined);
            return onWorklog(ticketId, input, expectedVersion);
          }}
          onSuccess={(msg) => { setSuccessMessage(msg); setCloseAfterSuccess(true); }}
          onWarning={(msg) => { setWarningMessage(msg); setError(undefined); }}
          ticket={ticket}
        />
      )}

      {activeAction === "milestone" && onMilestone && (
        <TicketMilestoneForm
          onBack={handleBack}
          onError={setError}
          onSubmit={(ticketId, milestone, expectedVersion) => onMilestone(ticketId, milestone, expectedVersion)}
          onSuccess={(msg) => { setSuccessMessage(msg); onClose(); }}
          ticket={ticket}
        />
      )}
        </div>
        </fieldset>
      </div>
    </SidePanel>
  );
};
