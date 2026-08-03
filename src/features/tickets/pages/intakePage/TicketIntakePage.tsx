import * as React from "react";
import { useNavigate } from "react-router-dom";

import ActionButton from "@core/ui/buttons/ActionButton";
import { PageLayout } from "@core/ui/page/PageLayout";

import { TicketIntakeConvertModal } from "../../components/TicketIntakeConvertModal/TicketIntakeConvertModal";
import { TicketIntakeDetailModal } from "../../components/TicketIntakeDetailModal/TicketIntakeDetailModal";
import { TicketIntakeFilter } from "../../components/TicketIntakeFilter/TicketIntakeFilter";
import { TicketIntakeIntegrationDrawer } from "../../components/TicketIntakeIntegrationDrawer/TicketIntakeIntegrationDrawer";
import { TicketIntakeList } from "../../components/TicketIntakeList/TicketIntakeList";
import { TicketIntakeRejectModal } from "../../components/TicketIntakeRejectModal/TicketIntakeRejectModal";
import { TicketIntakeSidebar } from "../../components/TicketIntakeSidebar/TicketIntakeSidebar";
import { TicketIntakeStats } from "../../components/TicketIntakeStats/TicketIntakeStats";
import { TicketIntakeSubmissionModal } from "../../components/TicketIntakeSubmissionModal/TicketIntakeSubmissionModal";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { useTicketIntakeVM } from "../../viewmodels/useTicketIntakeVM";

import styles from "../listPage/ListPage.module.scss";

export interface ITicketIntakePageProps {
  dataSource?: unknown;
}

export const TicketIntakePage: React.FC<ITicketIntakePageProps> = () => {
  const navigate = useNavigate();
  const vm = useTicketIntakeVM();

  const handleCreateTicketFromIntake = (item: IIntakeRequest) => {
    navigate("/tickets/new", { state: { intakeRequest: item } });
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
      <ActionButton
        iconName="Phone"
        label="Tiếp nhận Hotline / Chat"
        variant="full"
        onClick={() => vm.setIsSubmissionOpen(true)}
      />
    </div>
  );

  return (
    <PageLayout
      title="Quản lý Tiếp nhận Yêu cầu (Intake Dashboard)"
      description="Tổng quan tiếp nhận và xử lý yêu cầu HTKT gửi về từ các kênh viễn thông (Email, Hotline, Live Chat, Teams, Zalo...)"
      actions={actions}
    >
      <TicketIntakeStats
        totalRequests={vm.statusCounts.all}
        newRequests={vm.statusCounts.new}
        acknowledgedRequests={vm.statusCounts.acknowledged}
        criticalRequests={vm.summary.criticalCount}
      />

      <div className={styles.dashboardGrid}>
        <div className={styles.mainColumn}>
          <TicketIntakeFilter
            selectedStatus={vm.selectedStatus}
            onSelectStatus={vm.setSelectedStatus}
            statusCounts={vm.statusCounts}
            selectedSource={vm.selectedSource}
            onSelectSource={vm.setSelectedSource}
            selectedSeverity={vm.selectedSeverity}
            onSelectSeverity={vm.setSelectedSeverity}
            searchKeyword={vm.searchKeyword}
            onSearchChange={vm.setSearchKeyword}
            onResetFilters={vm.resetFilters}
            currentPage={vm.currentPage}
            totalPages={vm.totalPages}
            totalItems={vm.totalItems}
            onPageChange={vm.setCurrentPage}
            isMobile={vm.isMobile}
          />

          <TicketIntakeList
            isLoading={vm.isLoading}
            error={vm.error}
            items={vm.paginatedRequests}
            isMobile={vm.isMobile}
            onOpenDetail={vm.openDetail}
          />
        </div>

        <div className={styles.sideColumn}>
          <TicketIntakeSidebar
            activeAlerts={vm.summary.activeAlerts}
            activeNotifications={vm.summary.activeNotifications}
            requests={vm.requests}
          />
        </div>
      </div>

      <TicketIntakeDetailModal
        isOpen={vm.isDetailOpen}
        onClose={vm.closeDetail}
        item={vm.selectedItem}
        onCreateTicket={handleCreateTicketFromIntake}
        onOpenConvert={vm.openConvertModal}
        onOpenReject={vm.openRejectModal}
        onAcknowledge={(id) => void vm.acknowledge(id)}
      />

      <TicketIntakeSubmissionModal
        isOpen={vm.isSubmissionOpen}
        onClose={() => vm.setIsSubmissionOpen(false)}
        onSubmit={vm.submitQuickIntake}
      />

      <TicketIntakeConvertModal
        isOpen={vm.isConvertOpen}
        onClose={vm.closeConvertModal}
        item={vm.targetConvertItem}
        onConvert={vm.convertIntake}
      />

      <TicketIntakeRejectModal
        isOpen={vm.isRejectOpen}
        onClose={vm.closeRejectModal}
        item={vm.targetRejectItem}
        allRequests={vm.allRawRequests}
        onReject={vm.rejectIntake}
      />

      <TicketIntakeIntegrationDrawer
        isOpen={vm.isIntegrationOpen}
        onClose={() => vm.setIsIntegrationOpen(false)}
        logs={vm.integrationLogs}
        onRetrySync={vm.retrySync}
      />
    </PageLayout>
  );
};

export default TicketIntakePage;
