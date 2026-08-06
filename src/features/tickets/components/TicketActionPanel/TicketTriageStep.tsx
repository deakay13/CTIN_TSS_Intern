import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import type { ITicket } from "../../models/ITicket";
import type { ITicketCategoryOption, ITicketTriageOption } from "../../models/ITicketTriage";
import { TicketDataSummaryCard } from "./TicketDataSummaryCard";
import { TicketTechnicalClassificationForm } from "./TicketTechnicalClassificationForm";
import { TicketSlaCheckCard } from "./TicketSlaCheckCard";
import { TicketAdmRoutingCard } from "./TicketAdmRoutingCard";
import { TicketTriageSuccessView } from "./TicketTriageSuccessView";
import { useTicketTriageVM, type ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketTriageStepProps {
  ticket: ITicket;
  severities: readonly { id: number; code: string; label?: string }[];
  technologies: readonly ITicketCategoryOption[];
  ticketTypes: readonly ITicketTriageOption[];
  priorityOptions?: readonly { value: string; label: string }[];
  availableTeams: readonly { value: string; label: string }[];
  resolveSlaConfiguration?(projectId: number, severityId: number): Promise<{
    policyCode: string;
    slaCodeVersion: string;
    responseMinutes: number;
    resolutionMinutes?: number;
  }>;
  slaConfigurationError?: string;
  canAssign?: boolean;
  canOverrideSla?: boolean;
  onEditTicket?(): void;
  onClose(): void;
  onSubmitTriage(values: ITriageFormValues): Promise<void> | void;
  onContinueToAssign(): void;
}

export const TicketTriageStep: React.FC<ITicketTriageStepProps> = ({
  ticket,
  severities,
  technologies,
  ticketTypes,
  priorityOptions,
  availableTeams,
  resolveSlaConfiguration,
  slaConfigurationError,
  canAssign = true,
  canOverrideSla = false,
  onEditTicket,
  onClose,
  onSubmitTriage,
  onContinueToAssign,
}) => {
  const vm = useTicketTriageVM({
    ticket,
    severities,
    technologies,
    ticketTypes,
    availableTeams,
    resolveSlaConfiguration,
    slaConfigurationError,
    onSubmitTriage,
  });

  if (vm.isSuccess) {
    return (
      <TicketTriageSuccessView
        ticketNumber={ticket.ticketNumber || `#${ticket.id}`}
        canAssign={canAssign}
        onClose={onClose}
        onContinueToAssign={onContinueToAssign}
      />
    );
  }

  const projectCodeDisplay = ticket.projectSnapshot?.code || ticket.projectSnapshot?.name || "—";

  return (
    <div className={styles.stepContentBox}>
      {/* 1. Tóm tắt Dữ liệu Ticket */}
      <TicketDataSummaryCard ticket={ticket} onEditTicket={onEditTicket} />

      {/* 2. Phân loại Kỹ thuật */}
      <TicketTechnicalClassificationForm
        disabled={vm.isSubmitting}
        errors={vm.errors}
        onChange={(field, val) => vm.updateField(field as keyof ITriageFormValues, val as ITriageFormValues[keyof ITriageFormValues])}
        originalSeverityId={ticket.severityId}
        originalSeverityLabel={ticket.severity}
        priorityOptions={priorityOptions}
        severities={severities}
        technologies={technologies}
        ticketTypes={ticketTypes}
        values={{
          severityId: vm.values.severityId,
          severity: vm.values.severity,
          technology: vm.values.technology,
          ticketType: vm.values.ticketType,
          priority: vm.values.priority,
          categoryCode: vm.values.categoryCode,
        }}
      />

      {/* 3. Kiểm tra Dịch vụ & SLA */}
      <TicketSlaCheckCard
        canOverrideSla={canOverrideSla}
        disabled={vm.isSubmitting}
        invalidMessage={slaConfigurationError || vm.slaResolutionError}
        isOverrideSla={vm.values.isOverrideSla}
        onOverrideSlaChange={(field, val) => vm.updateField(field, val)}
        overrideSlaReason={vm.values.overrideSlaReason}
        sourceProjectCode={projectCodeDisplay}
        status={vm.slaCheckStatus}
        slaName={vm.slaResolution ? `${vm.slaResolution.policyCode} v${vm.slaResolution.slaCodeVersion}` : undefined}
        firstResponseTarget={vm.slaResolution ? `${vm.slaResolution.responseMinutes} phút` : undefined}
        resolutionTarget={vm.slaResolution?.resolutionMinutes ? `${vm.slaResolution.resolutionMinutes} phút` : undefined}
      />

      {/* 4. Đề xuất Định tuyến ADM */}
      <TicketAdmRoutingCard
        availableTeams={availableTeams}
        disabled={vm.isSubmitting}
        error={vm.errors.selectedTeamCode}
        onChange={(field, val) => vm.updateField(field, val)}
        recommendedTeamCode={vm.admRecommendation.teamCode}
        recommendedTeamName={vm.admRecommendation.teamName}
        routingOverrideReason={vm.values.routingOverrideReason}
        selectedTeamCode={vm.values.selectedTeamCode}
      />

      {/* Sticky Footer */}
      <div className={styles.stickyFooter}>
        <ActionButton
          disabled={vm.isSubmitting}
          iconName="Cancel"
          label="Hủy"
          onClick={onClose}
          variant="ghost"
        />
        <ActionButton
          disabled={vm.isSubmitting}
          iconName="Tag"
          label={vm.isSubmitting ? "Đang xử lý..." : "Xác nhận phân loại"}
          loading={vm.isSubmitting}
          onClick={() => void vm.submitTriage()}
          variant="full"
        />
      </div>
    </div>
  );
};
