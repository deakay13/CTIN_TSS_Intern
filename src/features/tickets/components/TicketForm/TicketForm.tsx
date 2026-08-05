import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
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
import styles from "./TicketForm.module.scss";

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
  isSubmitting: externalIsSubmitting = false,
  canOverrideScope = true,
  onSubmit,
  onCancel,
}) => {
  const activeProjectId = initialValues.supportProjectId ?? initialValues.projectId;

  const catalog = useTicketFormCatalog({
    catalogAdapter,
    supportCustomers,
    supportProjects,
    supportDevices,
    severityOptions,
    priorityOptions,
    ticketTypeOptions,
    activeProjectId,
  });

  const vm = useTicketFormVM({
    initialValues,
    supportCustomers: catalog.customers,
    supportProjects: catalog.projects,
    supportDevices: catalog.devices,
    severityOptions: catalog.severities,
    priorityOptions: catalog.priorities,
    ticketTypeOptions: catalog.ticketTypes,
    onSubmit,
    onCancel,
  });

  const isSubmitting = externalIsSubmitting || vm.isSubmitting;

  const requestValues: ITicketRequestValues = {
    summary: vm.values.summary,
    description: vm.values.description || "",
    requesterName: vm.values.requesterName || "",
    requesterEmail: vm.values.requesterEmail,
    source: vm.values.source,
  };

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
        onChange={(field, value) => vm.handleScopeChange(field, value)}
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
        ticketTypes={catalog.ticketTypes}
        values={{ severityId: vm.values.severityId, priority: vm.values.priority, ticketType: vm.values.ticketType }}
      />

      {/* Nhóm 4: Kết quả Hệ thống Xác định */}
      <TicketSystemResolutionCard resolution={vm.resolution} />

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
