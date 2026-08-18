import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { Icon } from "@fluentui/react/lib/Icon";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type { ITicket } from "../../models/ITicket";
import type { ITicketTriageOption } from "../../models/ITicketTriage";
import { TicketDataSummaryCard } from "./TicketDataSummaryCard";
import { TicketTechnicalClassificationForm } from "./TicketTechnicalClassificationForm";
import { TicketSlaCheckCard } from "./TicketSlaCheckCard";
import { TicketTriageSuccessView } from "./TicketTriageSuccessView";
import { useTicketTriageVM, type ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import { useTicketScopeRecommendationVM } from "../../viewmodels/useTicketScopeRecommendationVM";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketTriageStepProps {
  ticket: ITicket;
  severities: readonly { id: number; code: string; label?: string }[];
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  ticketTypes: readonly ITicketTriageOption[];
  priorityOptions?: readonly { value: string; label: string }[];
  resolveSlaConfiguration?(projectId: number, severityId: number): Promise<{
    policyCode: string;
    policyRevisionLabel: string;
    responseMinutes?: number;
    resolutionMinutes?: number;
    responseDueAt?: Date;
    resolutionDueAt?: Date;
  }>;
  slaConfigurationError?: string;
  canAssign?: boolean;
  canOverrideSla?: boolean;
  onClose(): void;
  onSubmitTriage(values: ITriageFormValues): Promise<void> | void;
  onContinueToAssign(): void;
}

export const TicketTriageStep: React.FC<ITicketTriageStepProps> = ({
  ticket,
  severities,
  catalogAdapter,
  routingAdapter,
  ticketTypes,
  priorityOptions,
  resolveSlaConfiguration,
  slaConfigurationError,
  canAssign = true,
  canOverrideSla = false,
  onClose,
  onSubmitTriage,
  onContinueToAssign,
}) => {
  const vm = useTicketTriageVM({
    ticket,
    severities,
    ticketTypes,
    resolveSlaConfiguration,
    slaConfigurationError,
    onSubmitTriage,
  });
  const routing = useTicketScopeRecommendationVM({
    catalogAdapter,
    routingAdapter,
    initialTechnologyKey: ticket.technologyKey,
  });

  React.useEffect(() => {
    vm.updateField("routingScopeType", routing.scopeType);
    vm.updateField("routingScopeValue", routing.scopeValue);
    vm.updateField("technologyKey", routing.scopeType === "Technology" ? routing.scopeValue : "");
  }, [routing.scopeType, routing.scopeValue]);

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
        onChange={(field, val) => {
          if (field === "routingScopeType") {
            routing.setScopeType(String(val || ""));
            return;
          }
          if (field === "routingScopeValue") {
            routing.setScopeValue(String(val || ""));
            return;
          }
          vm.updateField(field as keyof ITriageFormValues, val as ITriageFormValues[keyof ITriageFormValues]);
        }}
        originalSeverityId={ticket.severityId}
        originalSeverityLabel={ticket.severity}
        priorityOptions={priorityOptions}
        severities={severities}
        scopeTypes={routing.scopeTypes}
        scopeValues={routing.scopeValues}
        ticketTypes={ticketTypes}
        values={{
          severityId: vm.values.severityId,
          severity: vm.values.severity,
          routingScopeType: routing.scopeType,
          routingScopeValue: routing.scopeValue,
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
              Ưu tiên phạm vi {routing.selectedScope?.priority ?? routing.recommendation.suggestedTeam.highestPriority}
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
