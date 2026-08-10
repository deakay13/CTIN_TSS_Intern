import * as React from "react";
import { useNavigate } from "react-router-dom";

import type { WebPartContext } from "@microsoft/sp-webpart-base";

import ActionButton from "@core/ui/buttons/ActionButton";
import { PageLayout } from "@core/ui/page/PageLayout";

import { IntakeConvertModal } from "../../components/IntakeConvertModal/IntakeConvertModal";
import { IntakeDetailModal } from "../../components/IntakeDetailModal/IntakeDetailModal";
import { IntakeFilter } from "../../components/IntakeFilter/IntakeFilter";
import { IntakeIntegrationDrawer } from "../../components/IntakeIntegrationDrawer/IntakeIntegrationDrawer";
import { IntakeList } from "../../components/IntakeList/IntakeList";
import { IntakeRejectModal } from "../../components/IntakeRejectModal/IntakeRejectModal";
import { IntakeSidebar } from "../../components/IntakeSidebar/IntakeSidebar";
import { IntakeStats } from "../../components/IntakeStats/IntakeStats";
import { IntakeSubmissionModal } from "../../components/IntakeSubmissionModal/IntakeSubmissionModal";
import { IntakeEditModal } from "../../components/IntakeEditModal/IntakeEditModal";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { useIntakeVM } from "../../viewmodels/useIntakeVM";
import { useIntakeAccess } from "../../components/IntakeAccessContext";

import styles from "./IntakePage.module.scss";

export interface IIntakePageProps {
  context?: WebPartContext;
  dataSource?: unknown;
}

export const IntakePage: React.FC<IIntakePageProps> = ({ context }) => {
  const navigate = useNavigate();
  const vm = useIntakeVM({ context });
  const { access } = useIntakeAccess();

  const handleCreateTicketFromIntake = (item: IIntakeRequest) => {
    navigate(`/tickets/new?intakeId=${item.id}`, { state: { intakeRequest: item } });
  };

  const actions = (
    <div className={styles.actionHeaderGroup}>
      <ActionButton
        iconName="PlugConnected"
        label="Nhật ký Tích hợp"
        variant="ghost"
        onClick={() => vm.setIsIntegrationOpen(true)}
      />
      <ActionButton
        iconName="Refresh"
        label="Làm mới"
        variant="ghost"
        onClick={() => void vm.refresh()}
      />
      {access.can('intake.create') && (
        <ActionButton
          iconName="Phone"
          label="Tiếp nhận Hotline / Chat"
          variant="full"
          onClick={() => vm.setIsSubmissionOpen(true)}
        />
      )}
    </div>
  );

  return (
    <PageLayout
      title="Quản lý Tiếp nhận Yêu cầu (Intake Dashboard)"
      description="Tổng quan tiếp nhận và xử lý yêu cầu HTKT gửi về từ các kênh viễn thông (Email, Hotline, Live Chat, Teams, Zalo...)"
      actions={actions}
    >
      <IntakeStats
        totalRequests={vm.statusCounts.all}
        newRequests={vm.statusCounts.new}
        acknowledgedRequests={vm.statusCounts.inReview}
        criticalRequests={vm.summary.criticalCount}
      />

      <div className={styles.dashboardGrid}>
        <div className={styles.mainColumn}>
          <IntakeFilter
            selectedStatus={vm.selectedStatus}
            onSelectStatus={vm.setSelectedStatus}
            statusCounts={vm.statusCounts}
            selectedSource={vm.selectedSource}
            onSelectSource={vm.setSelectedSource}
            selectedLevel={vm.selectedLevel}
            onSelectLevel={vm.setSelectedLevel}
            dateRange={vm.dateRange}
            onDateRangeChange={vm.setDateRange}
            searchKeyword={vm.searchKeyword}
            onSearchChange={vm.setSearchKeyword}
            onResetFilters={vm.resetFilters}
            currentPage={vm.currentPage}
            totalPages={vm.totalPages}
            totalItems={vm.totalItems}
            onPageChange={vm.setCurrentPage}
            isMobile={vm.isMobile}
          />

          <IntakeList
            isLoading={vm.isLoading}
            error={vm.error}
            items={vm.paginatedRequests}
            isMobile={vm.isMobile}
            onOpenDetail={vm.openDetail}
          />
        </div>

        <div className={styles.sideColumn}>
          <IntakeSidebar
            activeAlerts={vm.summary.activeAlerts}
            activeNotifications={vm.summary.activeNotifications}
            requests={vm.requests}
          />
        </div>
      </div>

      <IntakeDetailModal
        isOpen={vm.isDetailOpen}
        onClose={vm.closeDetail}
        item={vm.selectedItem}
        onCreateTicket={handleCreateTicketFromIntake}
        onOpenConvert={vm.openConvertModal}
        onOpenReject={vm.openRejectModal}
        onOpenEdit={vm.openEditModal}
        isLoading={vm.isDetailLoading}
        onAcknowledge={(id) => void vm.acknowledge(id)}
      />

      <IntakeEditModal
        isOpen={vm.isEditOpen}
        onClose={vm.closeEditModal}
        item={vm.targetEditItem}
        onUpdate={vm.updateIntake}
      />

      <IntakeSubmissionModal
        isOpen={vm.isSubmissionOpen}
        onClose={() => vm.setIsSubmissionOpen(false)}
        onCheckDuplicate={vm.checkDuplicateQuickIntake}
        onSubmit={vm.submitQuickIntake}
      />

      <IntakeConvertModal
        isOpen={vm.isConvertOpen}
        onClose={vm.closeConvertModal}
        item={vm.targetConvertItem}
        onConvert={vm.convertIntake}
      />

      <IntakeRejectModal
        isOpen={vm.isRejectOpen}
        onClose={vm.closeRejectModal}
        item={vm.targetRejectItem}
        allRequests={vm.allRawRequests}
        onReject={vm.rejectIntake}
      />

      <IntakeIntegrationDrawer
        isOpen={vm.isIntegrationOpen}
        onClose={() => vm.setIsIntegrationOpen(false)}
        logs={vm.integrationLogs}
        onRetrySync={vm.retrySync}
      />
    </PageLayout>
  );
};

export default IntakePage;
