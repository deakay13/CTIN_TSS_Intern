import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type { ITicketRoutingContext } from "../../contracts/ITicketDependencyGateways";
import { TicketAttachmentField } from "./TicketAttachmentField";
import {
  TicketClassificationFields,
  type ITicketPriorityOption,
  type ITicketSeverityOption,
  type ITicketTypeOption,
} from "./TicketClassificationFields";
import { TicketConfirmDialog } from "./TicketConfirmDialog";
import { TicketRequestFields, type ITicketRequestValues } from "./TicketRequestFields";
import {
  TicketScopeFields,
  type ITicketCustomerOption,
  type ITicketDeviceOption,
  type ITicketScopeProjectOption,
} from "./TicketScopeFields";
import { TicketSystemResolutionCard } from "./TicketSystemResolutionCard";
import { useTicketFormVM, type ITicketFormValues } from "../../viewmodels/useTicketFormVM";
import { useTicketFormCatalog } from "../../viewmodels/useTicketFormCatalog";
import styles from "../../styles/TicketForm.module.scss";

export type { ITicketCustomerOption, ITicketDeviceOption } from "./TicketScopeFields";
export type {
  ITicketPriorityOption,
  ITicketSeverityOption,
  ITicketTypeOption,
} from "./TicketClassificationFields";
export type { ITicketFormValues } from "../../viewmodels/useTicketFormVM";

export type ITicketSupportProjectOption = ITicketScopeProjectOption;

export interface ITicketFormProps {
  initialValues: ITicketFormValues;
  supportProjects?: readonly ITicketSupportProjectOption[];
  supportCustomers?: readonly ITicketCustomerOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  isSubmitting?: boolean;
  canOverrideScope?: boolean;
  onSubmit(values: ITicketFormValues): Promise<void> | void;
  onCancel?(): void;
}

export const TicketForm: React.FC<ITicketFormProps> = ({
  initialValues,
  supportProjects = [],
  supportCustomers = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions,
  catalogAdapter,
  routingAdapter,
  isSubmitting: externalIsSubmitting = false,
  canOverrideScope = false,
  onSubmit,
  onCancel,
}) => {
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
    activeCustomerId,
    activeProjectId,
  });

  const resolveSlaConfiguration = React.useCallback(
    (projectId: number, severityId: number) => {
      if (!catalogAdapter) return Promise.reject(new Error("Kết nối cấu hình SLA chưa được thiết lập để tạo phiếu yêu cầu."));
      return catalogAdapter.resolveSlaConfiguration(projectId, severityId);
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
    resolveSlaConfiguration,
    resolveRoutingRecommendation,
    onSubmit,
    onCancel,
  });

  const isSubmitting = externalIsSubmitting || vm.isSubmitting;

  const handleScopeChange = (field: string, value: number | string | boolean | undefined): void => {
    if (field === "customerId") {
      setActiveCustomerId(value as number | undefined);
      setActiveProjectId(undefined);
    } else if (field === "supportProjectId" || field === "projectId") {
      setActiveProjectId(value as number | undefined);
    }
    vm.handleScopeChange(field, value);
  };

  const requestValues: ITicketRequestValues = {
    summary: vm.values.summary,
    description: vm.values.description || "",
    requesterName: vm.values.requesterName || "",
    requesterEmail: vm.values.requesterEmail,
    source: vm.values.source,
  };

  const severityConfigurationMessage = React.useMemo(() => {
    if (!activeProjectId || catalog.isLoadingSeverities || catalog.severities.length > 0) return undefined;
    const issue = catalog.severityConfigurationIssues[0];
    return issue ? formatSeverityConfigurationIssue(issue.code) : "Dự án chưa có cấu hình SLA đã phát hành theo mức độ nghiêm trọng.";
  }, [activeProjectId, catalog.isLoadingSeverities, catalog.severities.length, catalog.severityConfigurationIssues]);

  const severityConfigurationWarning = React.useMemo(() => {
    const selectedSeverityId = vm.values.severityId;
    if (
      !activeProjectId ||
      selectedSeverityId === undefined ||
      catalog.isLoadingSeverities ||
      catalog.severities.length === 0
    ) return undefined;
    const issue = catalog.severityConfigurationIssues.find(
      (candidate) => candidate.severityId === selectedSeverityId,
    );
    return issue ? `Một số mức độ nghiêm trọng chưa khả dụng: ${formatSeverityConfigurationIssue(issue.code)}` : undefined;
  }, [activeProjectId, catalog.isLoadingSeverities, catalog.severities.length, catalog.severityConfigurationIssues, vm.values.severityId]);

  return (
    <form className={styles.form} noValidate onSubmit={(event) => { event.preventDefault(); vm.initiateSubmit(); }}>
      {Object.keys(vm.errors).length > 0 && (
        <div className={styles.validationSummary} role="alert" aria-live="assertive">
          <InlineAlert type="error" message="Vui lòng kiểm tra lại các thông tin bắt buộc còn thiếu." />
          <ul>{Object.values(vm.errors).filter(Boolean).map((message) => <li key={message}>{message}</li>)}</ul>
        </div>
      )}

      {vm.submitError && (
        <InlineAlert type="error" message={vm.submitError} />
      )}

      {catalog.error && (
        <div className={styles.noticeMargin}>
          <InlineAlert type="error" message={`Không thể tải danh mục phiếu yêu cầu: ${catalog.error}`} />
          <ActionButton
            iconName="Refresh"
            label="Tải lại danh mục"
            onClick={catalog.retry}
            variant="ghost"
          />
        </div>
      )}

      {/* Nhóm 1: Thông tin yêu cầu & Đính kèm */}
      <TicketRequestFields
        disabled={isSubmitting}
        errors={vm.errors}
        onChange={(field, value) => vm.updateField(field, value)}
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
        onChange={handleScopeChange}
        projects={catalog.projects}
        values={{
          customerId: vm.values.customerId,
          supportProjectId: vm.values.supportProjectId ?? vm.values.projectId,
          deviceId: vm.values.deviceId,
          serial: vm.values.serial || "",
          isOverride: vm.values.isOverride,
          overrideReason: vm.values.overrideReason,
        }}
      />

      {/* Nhóm 3: Phân loại & Mức độ */}
      <TicketClassificationFields
        disabled={isSubmitting}
        errors={vm.errors}
        onChange={(field, value) => vm.updateField(field, value)}
        priorities={catalog.priorities}
        severities={catalog.severities}
        severityConfigurationMessage={severityConfigurationMessage}
        severityConfigurationWarning={severityConfigurationWarning}
        severityDisabled={!activeProjectId}
        severityLoading={catalog.isLoadingSeverities}
        ticketTypes={catalog.ticketTypes}
        values={{ severityId: vm.values.severityId, priority: vm.values.priority, ticketType: vm.values.ticketType }}
      />

      {/* Nhóm 4: Kết quả Hệ thống Xác định */}
      <TicketSystemResolutionCard resolution={vm.resolution} onRetryRouting={vm.retryRouting} />

      {/* Action bar */}
      <div className={styles.actions}>
        {onCancel && (
          <ActionButton
            disabled={isSubmitting}
            iconName="Cancel"
            label="Hủy bỏ"
            onClick={onCancel}
            variant="ghost"
          />
        )}
        <ActionButton
          buttonType="submit"
          disabled={isSubmitting}
          iconName="Add"
          label={isSubmitting ? "Đang xử lý..." : "Tạo phiếu yêu cầu"}
          loading={isSubmitting}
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
    </form>
  );
};

function formatSeverityConfigurationIssue(code: string): string {
  switch (code) {
    case "NotEffective": return "Cấu hình SLA của dự án chưa có hiệu lực tại thời điểm hiện tại.";
    case "NotPublished": return "SLA được ánh xạ cho dự án chưa ở trạng thái Đã phát hành.";
    case "SeverityMismatch": return "Mức độ nghiêm trọng trong ánh xạ không khớp với định nghĩa SLA.";
    case "PriorityConflict": return "Có nhiều cấu hình SLA cùng có hiệu lực cho dự án và mức độ nghiêm trọng này.";
    case "MissingCalendar": return "Định nghĩa SLA chưa được cấu hình lịch làm việc.";
    case "NoMapping":
    default: return "Dự án chưa có cấu hình SLA đã phát hành theo mức độ nghiêm trọng.";
  }
}
