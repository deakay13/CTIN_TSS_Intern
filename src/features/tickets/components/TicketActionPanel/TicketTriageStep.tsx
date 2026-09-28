import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { Icon } from "@fluentui/react/lib/Icon";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type { ITicket } from "../../models/ITicket";
import type { ITicketTypeChoice } from "../../models/ITicketTriage";
import { TicketDataSummaryCard } from "./TicketDataSummaryCard";
import { TicketTechnicalClassificationForm } from "./TicketTechnicalClassificationForm";
import { TicketSlaCheckCard } from "./TicketSlaCheckCard";
import { TicketTriageSuccessView } from "./TicketTriageSuccessView";
import { useTicketTriageVM, type ITicketTriageSlaResolution, type ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import { useTicketScopeRecommendationVM } from "../../viewmodels/useTicketScopeRecommendationVM";
import { buildTicketRoutingContext } from "../../services/policies/TicketRoutingContextPolicy";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITicketTriageStepProps {
  ticket: ITicket;
  severities: readonly { id: number; code: string; label?: string }[];
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  routingRegion?: string;
  isRoutingContextReady?: boolean;
  ticketTypes: readonly ITicketTypeChoice[];
  priorityOptions?: readonly { value: string; label: string }[];
  isLoadingSeverities?: boolean;
  resolveSlaConfiguration?(projectId: number, severityId: number): Promise<ITicketTriageSlaResolution>;
  resolveOutOfScopeSla?(): Promise<ITicketTriageSlaResolution>;
  slaConfigurationError?: string;
  canAssign?: boolean;
  canOverrideSla?: boolean;
  onClose(): void;
  onSubmitTriage(values: ITriageFormValues): Promise<void> | void;
  onTriageSaved?(routing: { severity?: string; slaKey?: string }): void;
  onContinueToAssign(): void;
}

export const TicketTriageStep: React.FC<ITicketTriageStepProps> = ({
  ticket,
  severities,
  catalogAdapter,
  routingAdapter,
  routingRegion,
  isRoutingContextReady,
  ticketTypes,
  priorityOptions,
  isLoadingSeverities = false,
  resolveSlaConfiguration,
  resolveOutOfScopeSla,
  slaConfigurationError,
  canAssign = true,
  canOverrideSla = false,
  onClose,
  onSubmitTriage,
  onTriageSaved,
  onContinueToAssign,
}) => {
  const vm = useTicketTriageVM({
    ticket,
    severities,
    resolveSlaConfiguration,
    resolveOutOfScopeSla,
    slaConfigurationError,
    isLoadingSeverities,
    onSubmitTriage,
  });
  const routing = useTicketScopeRecommendationVM({
    catalogAdapter,
    routingAdapter,
    routingContext: buildTicketRoutingContext({
      customerKey: ticket.customerSnapshot?.code,
      projectKey: ticket.projectSnapshot?.code,
      region: routingRegion,
      slaKey: vm.slaResolution?.policyCode || ticket.slaSnapshot?.policyCode,
      severity: severities.find((severity) => severity.id === vm.values.severityId)?.code
        || ticket.severityCode
        || ticket.severity,
      domainKey: ticket.domainKey,
      specializationKey: ticket.specializationKey,
    }),
    isRoutingContextReady,
  });
  const resolvedOutOfScopeSeverity = severities.find((severity) => severity.id === vm.values.severityId);
  const resolvedOutOfScopeSeverityLevel = resolvedOutOfScopeSeverity?.label
    && resolvedOutOfScopeSeverity.label !== resolvedOutOfScopeSeverity.code
    ? resolvedOutOfScopeSeverity.label
    : undefined;

  const handleSubmitTriage = async (): Promise<void> => {
    const isSaved = await vm.submitTriage();
    if (!isSaved) return;

    onTriageSaved?.({
      severity: severities.find((severity) => severity.id === vm.values.severityId)?.code
        || vm.values.severity,
      slaKey: vm.slaResolution?.policyCode || ticket.slaSnapshot?.policyCode,
    });
  };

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

  const isOutOfScope = ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope";
  const projectCodeDisplay = isOutOfScope
    ? "Ngoài phạm vi"
    : ticket.projectSnapshot?.code || ticket.projectSnapshot?.name || "—";
  const severityConfigurationMessage = !isOutOfScope && !isLoadingSeverities && severities.length === 0
    ? `Dự án ${projectCodeDisplay} chưa có mapping SLA đang hiệu lực. Hãy cấu hình Project + Mức độ nghiêm trọng trước khi phân loại.`
    : undefined;
  const formatTarget = (minutes: number | undefined, dueAt?: Date): string | undefined => {
    if (dueAt) return `Hạn ${dueAt.toLocaleString("vi-VN")}`;
    if (minutes === undefined) return undefined;
    return minutes % 60 === 0 ? `${minutes / 60} giờ` : `${minutes} phút`;
  };

  return (
    <div className={styles.stepContentBox}>
      {/* 1. Tóm tắt Dữ liệu Ticket */}
      <TicketDataSummaryCard ticket={ticket} />

      {/* 2. Phân loại */}
      <TicketTechnicalClassificationForm
        disabled={vm.isSubmitting}
        errors={vm.errors}
        isLoadingSeverities={isLoadingSeverities}
        severityConfigurationMessage={severityConfigurationMessage}
        severityDisabled={isOutOfScope}
        severityDisplayOverride={isOutOfScope
          ? vm.slaResolution?.severityLevel
            || resolvedOutOfScopeSeverityLevel
            || (isLoadingSeverities || vm.isResolvingSla ? "Đang xác định mức độ nghiêm trọng..." : "Chưa xác định")
          : undefined}
        onChange={(field, val) => {
          vm.updateField(field as keyof ITriageFormValues, val as ITriageFormValues[keyof ITriageFormValues]);
          if (field === "severityId") {
            const selected = severities.find((severity) => severity.id === val);
            vm.updateField("severity", selected?.code as ITriageFormValues["severity"]);
          }
        }}
        originalSeverityId={ticket.severityId}
        originalSeverityLabel={ticket.severityLevel || ticket.severity || ticket.severityCode}
        priorityOptions={priorityOptions}
        severities={severities}
        ticketTypes={ticketTypes}
        values={{
          severityId: vm.values.severityId,
          severity: vm.values.severity,
          ticketType: vm.values.ticketType,
          priority: vm.values.priority,
          categoryCode: vm.values.categoryCode,
        }}
      />

      {/* 3. Kiểm tra Dịch vụ & SLA */}
      <TicketSlaCheckCard
        canOverrideSla={canOverrideSla}
        disabled={vm.isSubmitting}
        invalidMessage={severityConfigurationMessage || slaConfigurationError || vm.slaResolutionError
          || (isOutOfScope && vm.slaCheckStatus === "invalid" ? "Không thể xác định SLA Ngoài phạm vi đã phát hành." : undefined)}
        isOverrideSla={vm.values.isOverrideSla}
        onOverrideSlaChange={(field, val) => vm.updateField(field, val)}
        overrideSlaReason={vm.values.overrideSlaReason}
        sourceProjectCode={projectCodeDisplay}
        status={vm.slaCheckStatus}
        slaName={vm.slaResolution?.policyCode}
        firstResponseTarget={formatTarget(vm.slaResolution?.responseMinutes, vm.slaResolution?.responseDueAt)}
        resolutionTarget={formatTarget(vm.slaResolution?.resolutionMinutes, vm.slaResolution?.resolutionDueAt)}
      />

      <div className={styles.triageStepCard} aria-live="polite">
        <h5>4. Đề xuất nhóm và thành viên</h5>
        {routing.isLoading && (
          <div className={styles.loadingBox}><Icon iconName="Spinner" className={styles.spinIcon} /><span>Đang tính đề xuất theo độ ưu tiên phạm vi...</span></div>
        )}
        {routing.error && (
          <div>
            <InlineAlert type="error" message={routing.error} />
            <ActionButton iconName="Refresh" label="Thử lại đề xuất" onClick={routing.retry} variant="ghost" />
          </div>
        )}
        {!routing.isLoading && !routing.error && !routing.recommendation?.suggestedTeam && (
          <InlineAlert type="warning" message="Chưa tìm thấy nhóm phù hợp với phạm vi đã chọn. Cần phân bổ thủ công." />
        )}
        {routing.recommendation?.suggestedTeam && (
          <div className={styles.admRecommendationBox}>
            <div className={styles.recommendHeader}>
              <span>Nhóm đề xuất:</span>
              <strong>{routing.recommendation.suggestedTeam.teamName} ({routing.recommendation.suggestedTeam.teamCode})</strong>
            </div>
            <div className={styles.recommendMeta}>
              Ưu tiên {routing.recommendation.suggestedTeam.highestPriority}
            </div>
            {routing.suggestedMember ? (
              <div className={styles.recommendedMember}>
                <Icon iconName="Contact" />
                <span>Thành viên đề xuất: <strong>{routing.suggestedMember.userName}</strong> · {routing.suggestedMember.activeTicketCount} phiếu đang xử lý · {routing.suggestedMember.slaRiskCount || 0} rủi ro SLA</span>
              </div>
            ) : (
              <div className={styles.recommendMeta}>Nhóm chưa có thành viên đang hoạt động để đề xuất.</div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Footer */}
      <div className={styles.stickyFooter}>
        <ActionButton
          disabled={vm.isSubmitting || isLoadingSeverities || severities.length === 0}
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
          onClick={() => void handleSubmitTriage()}
          variant="full"
        />
      </div>
    </div>
  );
};
