import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
import { useToast } from "@core/ui/Toast";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type { ITicketRoutingContext } from "../../contracts/ITicketDependencyGateways";
import type { ITicketChannelOption } from "../../contracts/ITicketDependencyGateways";
import { TicketAttachmentField } from "./TicketAttachmentField";
import { TicketAssignmentStep } from "../TicketActionPanel/TicketAssignmentStep";
import type { IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import type { IAssignmentRecommendationSummary } from "../../viewmodels/useTicketAssignmentSelectionVM";
import { buildTicketRoutingContext, resolveTicketRoutingRegion } from "../../services/policies/TicketRoutingContextPolicy";
import type { ITicket } from "../../models/ITicket";
import {
  TicketClassificationFields,
  type ITicketPriorityOption,
  type ITicketSeverityOption,
  type ITicketTypeOption,
} from "./TicketClassificationFields";
import { TicketConfirmDialog } from "./TicketConfirmDialog";
import { TicketQuickEmailSuggestionModal } from "./TicketQuickEmailSuggestionModal";
import { TicketRequestFields, type ITicketRequestValues } from "./TicketRequestFields";
import {
  TicketScopeFields,
  type ITicketCustomerOption,
  type ITicketDeviceOption,
  type ITicketScopeError,
  type ITicketScopeProjectOption,
} from "./TicketScopeFields";
import { TicketSystemResolutionCard } from "./TicketSystemResolutionCard";
import { useTicketFormVM, type ITicketFormValues } from "../../viewmodels/useTicketFormVM";
import { useTicketFormCatalog } from "../../viewmodels/useTicketFormCatalog";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import { TICKET_TYPE_KEYS, ticketTypeAllowsMissingSerial } from "@features/supportCore";
import styles from "../../styles/TicketForm.module.scss";

export type { ITicketCustomerOption, ITicketDeviceOption } from "./TicketScopeFields";
export type { ITicketScopeError } from "./TicketScopeFields";
export type {
  ITicketPriorityOption,
  ITicketSeverityOption,
  ITicketTypeOption,
} from "./TicketClassificationFields";
export type { ITicketFormValues } from "../../viewmodels/useTicketFormVM";

export type ITicketSupportProjectOption = ITicketScopeProjectOption;

const EMPTY_TICKET_DEVICE_OPTIONS: readonly ITicketDeviceOption[] = [];
const TICKET_FORM_ERROR_LABELS: Readonly<Record<string, string>> = {
  summary: "Tiêu đề",
  description: "Mô tả",
  requesterEmail: "Người yêu cầu",
  source: "Kênh tiếp nhận",
  serial: "Số sê-ri",
  deviceId: "Thiết bị",
  customerId: "Khách hàng",
  supportProjectId: "Dự án",
  projectId: "Dự án",
  severityId: "Mức độ nghiêm trọng",
  priority: "Mức ưu tiên",
  ticketType: "Loại phiếu",
  overrideReason: "Lý do ngoại lệ",
  assignedTeamId: "Nhóm phụ trách",
  primaryAssigneeId: "Người xử lý chính",
};

export interface ITicketFormProps {
  initialValues: ITicketFormValues;
  supportProjects?: readonly ITicketSupportProjectOption[];
  supportCustomers?: readonly ITicketCustomerOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  channelOptions?: readonly ITicketChannelOption[];
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  isSubmitting?: boolean;
  canOverrideScope?: boolean;
  scopeError?: ITicketScopeError;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
  onCancel?(): void;
}

export const TicketForm: React.FC<ITicketFormProps> = ({
  initialValues,
  supportProjects = [],
  supportCustomers = [],
  supportDevices = EMPTY_TICKET_DEVICE_OPTIONS,
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions,
  channelOptions = [],
  catalogAdapter,
  routingAdapter,
  isSubmitting: externalIsSubmitting = false,
  canOverrideScope = false,
  scopeError,
  onSubmit,
  onCancel,
}) => {
  const toast = useToast();
  const [activeCustomerId, setActiveCustomerId] = React.useState<number | undefined>(initialValues.customerId);
  const [activeProjectId, setActiveProjectId] = React.useState<number | undefined>(
    initialValues.supportProjectId ?? initialValues.projectId,
  );

  const catalog = useTicketFormCatalog({
    catalogAdapter,
    supportCustomers,
    supportProjects,
    supportDevices,
    severityOptions,
    priorityOptions,
    ticketTypeOptions,
    channelOptions,
    activeCustomerId,
    activeProjectId,
    includeTeamMembers: true,
  });

  const resolveSlaConfiguration = React.useCallback(
    (projectId: number, severityId: number) => {
      if (!catalogAdapter) return Promise.reject(new Error("Kết nối cấu hình SLA chưa được thiết lập để tạo phiếu yêu cầu."));
      return catalogAdapter.resolveSlaConfiguration(projectId, severityId);
    },
    [catalogAdapter],
  );

  const resolveOutOfScopeSla = React.useCallback(
    () => {
      if (!catalogAdapter) return Promise.reject(new Error("Kết nối cấu hình SLA Ngoài phạm vi chưa được thiết lập."));
      return catalogAdapter.resolveOutOfScopeSla();
    },
    [catalogAdapter],
  );

  const resolveRoutingRecommendation = React.useMemo(
    () => routingAdapter
      ? (context: ITicketRoutingContext) => routingAdapter.suggestTeam(context)
      : undefined,
    [routingAdapter],
  );

  const vm = useTicketFormVM({
    initialValues,
    supportCustomers: catalog.customers,
    supportProjects: catalog.projects,
    supportDevices: catalog.devices,
    severityOptions: catalog.severities,
    priorityOptions: catalog.priorities,
    ticketTypeOptions: catalog.ticketTypes,
    channelOptions: catalog.channels,
    preferredSeverityId: catalog.preferredSeverityId,
    severityConfigurationMessage: catalog.severityConfigurationMessage,
    isLoadingSeverityCoverage: catalog.isLoadingSeverities,
    resolveSlaConfiguration,
    resolveOutOfScopeSla,
    resolveRoutingRecommendation,
    resolveSerial: catalog.resolveSerial,
    onSerialResolved: (resolution) => {
      setActiveCustomerId(resolution?.customerId);
      setActiveProjectId(resolution && resolution.projects.length === 1 ? resolution.projectId : undefined);
    },
    onSubmit,
    onCancel,
    requireAssignment: Boolean(catalogAdapter?.loadSupportTeams && catalogAdapter.loadTeamMembers),
  });

  const isSubmitting = externalIsSubmitting || vm.isSubmitting;
  const supportsManagedChannels = typeof (catalogAdapter as { loadTicketChannels?: unknown } | undefined)?.loadTicketChannels === "function";
  const isChannelCatalogUnavailable = Boolean(supportsManagedChannels && !catalog.isLoading && catalog.channels.length === 0);
  const isFormBusy = isSubmitting || catalog.isLoading || isChannelCatalogUnavailable;
  const isWaitingOnSla = vm.resolution.isResolvingSla;
  const isSubmitDisabled = isFormBusy || isWaitingOnSla;
  const isOutOfScope = vm.values.scopeResolutionState === "OutOfScope" || vm.values.scopeStatus === "OutOfScope";
  const resolvedOutOfScopeSeverity = catalog.severities.find((severity) => severity.id === vm.values.severityId);
  const resolvedOutOfScopeSeverityLevel = resolvedOutOfScopeSeverity?.label
    && resolvedOutOfScopeSeverity.label !== resolvedOutOfScopeSeverity.code
    ? resolvedOutOfScopeSeverity.label
    : undefined;
  const severityDisplayOverride = isOutOfScope
    ? vm.resolution.severityLevel
      || resolvedOutOfScopeSeverityLevel
      || (isWaitingOnSla ? "Đang xác định mức độ nghiêm trọng..." : "Chưa xác định")
    : undefined;
  const validationSummary = Object.entries(vm.errors)
    .filter(([, message]) => Boolean(message))
    .map(([field, message]) => `${TICKET_FORM_ERROR_LABELS[field] || field}: ${message}`)
    .join("; ");
  const validationErrorMessage = validationSummary
    ? `Vui lòng kiểm tra các trường: ${validationSummary}`
    : undefined;
  const catalogErrorMessage = catalog.error
    ? `Không thể tải danh mục phiếu yêu cầu: ${catalog.error}`
    : undefined;
  const lastFormErrorToastRef = React.useRef<string | undefined>();
  const lastCatalogErrorToastRef = React.useRef<string | undefined>();
  const formErrorToastKey = vm.submitError
    ? `submit:${vm.submitError}`
    : validationErrorMessage
      ? "validation"
      : undefined;

  React.useEffect(() => {
    const message = vm.submitError || validationErrorMessage;
    if (!message || !formErrorToastKey || isWaitingOnSla) {
      lastFormErrorToastRef.current = undefined;
      return;
    }
    if (lastFormErrorToastRef.current === formErrorToastKey) return;

    lastFormErrorToastRef.current = formErrorToastKey;
    toast.error(message, { title: "Không thể tạo phiếu yêu cầu" });
  }, [formErrorToastKey, isWaitingOnSla, toast, validationErrorMessage, vm.submitError]);

  React.useEffect(() => {
    if (!catalogErrorMessage) {
      lastCatalogErrorToastRef.current = undefined;
      return;
    }
    if (lastCatalogErrorToastRef.current === catalogErrorMessage) return;

    lastCatalogErrorToastRef.current = catalogErrorMessage;
    toast.error(catalogErrorMessage, { title: "Không thể tải danh mục phiếu yêu cầu" });
  }, [catalogErrorMessage, toast]);

  const handleScopeChange = (field: string, value: number | string | boolean | undefined): void => {
    if (field === "customerId") {
      setActiveCustomerId(value as number | undefined);
      setActiveProjectId(undefined);
    } else if (field === "serial") {
      setActiveCustomerId(undefined);
      setActiveProjectId(undefined);
    } else if (field === "supportProjectId" || field === "projectId") {
      const projectId = value as number | undefined;
      const project = catalog.projects.find((candidate) => candidate.id === projectId);
      if (project?.customerId !== undefined) setActiveCustomerId(project.customerId);
      setActiveProjectId(projectId);
    }
    vm.handleScopeChange(field, value);
  };

  const [isEmailSuggestionModalOpen, setIsEmailSuggestionModalOpen] = React.useState(false);
  const [isSavingEmailSuggestion, setIsSavingEmailSuggestion] = React.useState(false);

  const handleQuickEmailSuggestionSubmit = async (input: {
    email: string;
    displayName: string;
    customerCode?: string;
  }): Promise<void> => {
    if (!catalog.saveEmailSuggestion) return;
    setIsSavingEmailSuggestion(true);
    try {
      const saved = await catalog.saveEmailSuggestion(input);
      vm.updateField("requesterEmail", saved.email);
      if (saved.displayName?.trim() && saved.displayName.trim().toLowerCase() !== saved.email.trim().toLowerCase()) {
        vm.updateField("requesterName", saved.displayName.trim());
      }
      toast.success(`Đã lưu gợi ý Email "${saved.email}" thành công.`);
      setIsEmailSuggestionModalOpen(false);
    } catch (err) {
      const msg = toTicketUserMessage(err, "Không thể lưu gợi ý Email.");
      toast.error(msg);
      throw err;
    } finally {
      setIsSavingEmailSuggestion(false);
    }
  };

  const requestValues: ITicketRequestValues = {
    summary: vm.values.summary,
    description: vm.values.description || "",
    requesterName: vm.values.requesterName || "",
    requesterEmail: vm.values.requesterEmail,
    source: vm.values.source,
    channelId: vm.values.channelId,
  };
  const serialRequired = vm.values.ticketType === TICKET_TYPE_KEYS.incident;
  const assignmentCustomer = catalog.customers.find((customer) => customer.id === vm.values.customerId);
  const assignmentProject = catalog.projects.find((project) => project.id === (vm.values.supportProjectId ?? vm.values.projectId));
  const assignmentSeverity = catalog.severities.find((severity) => severity.id === vm.values.severityId);
  const assignmentRegion = resolveTicketRoutingRegion(assignmentProject?.region, assignmentCustomer?.region);
  const assignmentTicket: ITicket = {
    id: 0,
    ticketNumber: "Phiếu mới",
    source: vm.values.source as ITicket["source"],
    status: "Triaged",
    summary: vm.values.summary,
    description: vm.values.description,
    requesterEmail: vm.values.requesterEmail,
    requesterName: vm.values.requesterName,
    customerId: vm.values.customerId,
    supportProjectId: vm.values.supportProjectId ?? vm.values.projectId,
    severityId: vm.values.severityId,
    severityCode: assignmentSeverity?.code,
    priority: vm.values.priority,
    ticketType: vm.values.ticketType,
    serialNumber: vm.values.serial,
    scopeStatus: vm.values.scopeStatus,
    scopeResolutionState: vm.values.scopeResolutionState,
    assignedTeamId: vm.values.assignedTeamId,
    assigneeEmail: vm.values.primaryAssigneeId,
    region: assignmentRegion as ITicket["region"],
    customerSnapshot: assignmentCustomer ? { id: assignmentCustomer.id, code: assignmentCustomer.code, name: assignmentCustomer.label } : undefined,
    projectSnapshot: assignmentProject ? { id: assignmentProject.id, code: assignmentProject.code, name: assignmentProject.label } : undefined,
  };
  const assignmentRoutingContext = buildTicketRoutingContext({
    customerKey: assignmentCustomer?.code,
    projectKey: assignmentProject?.code,
    region: assignmentRegion,
    slaKey: vm.resolution.slaName,
    severity: assignmentSeverity?.code,
  });
  const [assignmentRecommendation, setAssignmentRecommendation] = React.useState<IAssignmentRecommendationSummary>();
  const handleAssignmentChange = (
    assignment: IAssignmentFormValues,
    isReady: boolean,
    recommendation?: IAssignmentRecommendationSummary,
  ): void => {
    setAssignmentRecommendation(recommendation);
    vm.updateAssignment({
      assignedTeamId: assignment.assignedTeamId ? Number(assignment.assignedTeamId) : undefined,
      primaryAssigneeId: assignment.primaryAssigneeId ? String(assignment.primaryAssigneeId) : undefined,
      collaboratorIds: assignment.collaboratorIds.map(String),
      routingRegion: assignment.routingRegion,
      assigneeRegion: assignment.assigneeRegion,
      routingProjectKey: assignment.routingProjectKey,
      routingDomainKey: assignment.routingDomainKey,
      routingSpecializationKey: assignment.routingSpecializationKey,
      routingTechnologyKey: assignment.routingTechnologyKey,
      assignmentReady: isReady,
    });
  };

  return (
    <form className={styles.form} noValidate onSubmit={(event) => { event.preventDefault(); vm.initiateSubmit(); }}>
      {vm.submitError && (
        <InlineAlert type={isWaitingOnSla ? "info" : "error"} message={vm.submitError} />
      )}

      {validationErrorMessage && (
        <div className={styles.noticeMargin}>
          <InlineAlert
            type="error"
            message={validationErrorMessage}
          />
        </div>
      )}

      {catalogErrorMessage && (
        <div className={styles.noticeMargin}>
          <InlineAlert type="error" message={catalogErrorMessage} />
        </div>
      )}

      {/* Nhóm 1: Thông tin yêu cầu & Đính kèm */}
      <TicketRequestFields
        disabled={isFormBusy}
        channels={catalog.channels}
        emailSuggestions={catalog.emailSuggestions}
        errors={vm.errors}
        onChange={(field, value) => vm.updateField(field, value)}
        onAddEmailSuggestion={catalog.saveEmailSuggestion ? () => setIsEmailSuggestionModalOpen(true) : undefined}
        values={requestValues}
      />

      <TicketAttachmentField
        disabled={isSubmitting}
        attachments={vm.values.attachments || []}
        onChangeAttachments={(attachments) => vm.updateField("attachments", attachments)}
      />

      {/* Nhóm 2: Phạm vi hỗ trợ */}
      <TicketScopeFields
        customers={catalog.customers}
        devices={catalog.devices}
        disabled={isSubmitting}
        errors={vm.errors}
        isLoadingProjects={catalog.isLoadingProjects}
        isLoadingDevices={catalog.isLoadingDevices}
        canOverrideScope={canOverrideScope}
        loadSerialOptions={catalog.searchSerialOptions}
        loadDeviceOptions={catalog.loadDeviceOptions}
        onCheckSerial={(serialNumber) => void vm.checkSerial(serialNumber)}
        onDeviceSelected={vm.handleDeviceSelected}
        onChange={handleScopeChange}
        projects={catalog.projects}
        scopeError={scopeError || vm.submitScopeError}
        manualScopeRequired={ticketTypeAllowsMissingSerial(vm.values.ticketType) && !vm.values.serial?.trim()}
        serialRequired={serialRequired}
        ticketTypeSelected={Boolean(vm.values.ticketType)}
        serialLookupMessage={vm.serialLookupMessage}
        serialLookupStatus={vm.serialLookupStatus}
        serialProjectIds={vm.serialProjectIds}
        scopeResolutionState={vm.values.scopeResolutionState}
        scopeStatus={vm.values.scopeStatus}
        values={{
          customerId: vm.values.customerId,
          supportProjectId: vm.values.supportProjectId ?? vm.values.projectId,
          deviceId: vm.values.deviceId,
          serial: vm.values.serial || "",
          isOverride: vm.values.isOverride,
          overrideReason: vm.values.overrideReason,
          scopeStatus: vm.values.scopeStatus,
          scopeResolutionState: vm.values.scopeResolutionState,
        }}
      />

      {/* Nhóm 3: Phân loại & Mức độ */}
      <TicketClassificationFields
        disabled={isSubmitting}
        errors={vm.errors}
        onChange={(field, value) => vm.updateField(field, value)}
        priorities={catalog.priorities}
        severities={catalog.severities}
        severityLoading={catalog.isLoadingSeverities || vm.serialLookupStatus === "checking"}
        severityConfigurationMessage={catalog.severityConfigurationMessage}
        severityDisplayOverride={severityDisplayOverride}
        severityRequired={!isOutOfScope}
        slaLoading={vm.resolution.isResolvingSla}
        slaName={vm.resolution.slaName}
        ticketTypes={catalog.ticketTypes}
        values={{ severityId: vm.values.severityId, priority: vm.values.priority, ticketType: vm.values.ticketType }}
      />

      <fieldset className={styles.section} disabled={isFormBusy}>
        <legend>Phân công nhân sự</legend>
        <TicketAssignmentStep
          embedded
          availableTeams={catalog.supportTeams}
          catalogAdapter={catalogAdapter}
          routingAdapter={routingAdapter}
          routingContext={assignmentRoutingContext}
          isRoutingContextReady={Boolean(assignmentRegion || vm.values.scopeResolutionState === "OutOfScope")}
          onAssignmentChange={handleAssignmentChange}
          onBackToTriage={() => undefined}
          onSubmitAssignment={() => undefined}
          teamMembers={catalog.teamMembers}
          ticket={assignmentTicket}
        />
      </fieldset>

      {/* Nhóm 4: Kết quả hệ thống xác định */}
      <TicketSystemResolutionCard
        assignmentRecommendation={assignmentRecommendation}
        resolution={vm.resolution}
        onRetryRouting={vm.retryRouting}
      />

      {/* Action bar */}
      <div className={styles.actions}>
        {onCancel && (
          <ActionButton
            disabled={isFormBusy}
            iconName="Cancel"
            label="Hủy bỏ"
            onClick={onCancel}
            variant="ghost"
          />
        )}
        <ActionButton
          buttonType="submit"
          disabled={isSubmitDisabled}
          iconName="Add"
          label={
            isSubmitting
              ? "Đang xử lý..."
              : catalog.isLoading
                ? "Đang tải danh mục..."
                : isChannelCatalogUnavailable
                  ? "Chưa có kênh tiếp nhận"
                  : isWaitingOnSla
                    ? "Đang kiểm tra SLA..."
                    : "Tạo phiếu yêu cầu"
          }
          loading={isSubmitting || isWaitingOnSla}
          onClick={vm.initiateSubmit}
          size="medium"
          variant="full"
        />
      </div>

      {/* Dialog xác nhận trước khi tạo phiếu */}
      <TicketConfirmDialog
        isOpen={vm.isConfirmDialogOpen}
        isSubmitting={isSubmitting}
        summary={vm.confirmSummary}
        onCancel={vm.cancelConfirm}
        onConfirm={() => void vm.confirmAndSubmit()}
      />

      {/* Modal thêm gợi ý Email người yêu cầu */}
      {catalog.saveEmailSuggestion && (
        <TicketQuickEmailSuggestionModal
          isOpen={isEmailSuggestionModalOpen}
          initialEmail={vm.values.requesterEmail}
          initialDisplayName={vm.values.requesterName}
          isSubmitting={isSavingEmailSuggestion}
          customers={catalog.customers}
          onClose={() => setIsEmailSuggestionModalOpen(false)}
          onSubmit={handleQuickEmailSuggestionSubmit}
        />
      )}
    </form>
  );
};
