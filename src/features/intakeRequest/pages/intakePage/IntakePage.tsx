import * as React from "react";
import { useNavigate } from "react-router-dom";

import type { WebPartContext } from "@microsoft/sp-webpart-base";

import ActionButton from "@core/ui/buttons/ActionButton";
import { PageLayout } from "@core/ui/page/PageLayout";
import { useToast } from "@core/ui/Toast";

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
import { IntakeEmailReplyModal } from "../../components/IntakeEmailReplyModal/IntakeEmailReplyModal";
import type {
  IIntakeConvertPayload,
  IIntakeRejectPayload,
  IIntakeRequest,
  IIntakeUpdatePayload,
  IQuickIntakePayload,
} from "../../models/IIntakeRequest";
import { useIntakeVM } from "../../viewmodels/useIntakeVM";
import { useIntakeAccess } from "../../components/IntakeAccessContext";
import type { IIntakeEmailReplyRuntime } from
  "../../contracts/IIntakeEmailReply";
import { createIntakeEmailReplyContext } from
  "../../helpers/intakeEmailReplyContext";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import styles from "./IntakePage.module.scss";

export interface IIntakePageProps {
  context?: WebPartContext;
  dataSource?: unknown;
  emailReplyRuntime?: IIntakeEmailReplyRuntime;
}

const unavailableEmailReplyRuntime: IIntakeEmailReplyRuntime = {
  status: "error",
  error: "Chức năng phản hồi email chưa được cấu hình.",
  retry: () => undefined,
};

export const IntakePage: React.FC<IIntakePageProps> = ({
  context,
  emailReplyRuntime = unavailableEmailReplyRuntime,
}) => {
  const navigate = useNavigate();
  const vm = useIntakeVM({ context });
  const { access } = useIntakeAccess();
  const toast = useToast();
  const canCreateIntake = access.can("intake.create");

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "intake:create",
      label: "Tiếp nhận trực tiếp",
      iconName: "Phone",
      intent: "primary",
      visible: canCreateIntake,
      onInvoke: () => vm.setIsSubmissionOpen(true),
      ariaLabel: "Mở form tiếp nhận trực tiếp",
    },
    {
      id: "intake:integration-log",
      label: "Nhật ký tích hợp",
      iconName: "PlugConnected",
      onInvoke: () => vm.setIsIntegrationOpen(true),
      ariaLabel: "Mở nhật ký tích hợp",
    },
    {
      id: "intake:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      onInvoke: vm.refresh,
      loading: vm.isLoading,
      disabled: vm.isLoading,
      ariaLabel: "Làm mới danh sách tiếp nhận",
    },
  ], [canCreateIntake, vm.isLoading, vm.refresh, vm.setIsIntegrationOpen, vm.setIsSubmissionOpen]);
  useRegisterMobileActions("intake", mobileActions);

  const handleCreateTicketFromIntake = (item: IIntakeRequest) => {
    navigate(`/tickets/new?intakeId=${item.id}`, { state: { intakeRequest: item } });
  };

  const handleUpdateIntake = async (payload: IIntakeUpdatePayload) => {
    try {
      await vm.updateIntake(payload);
      toast.success("Cập nhật thông tin Yêu cầu tiếp nhận thành công!", { title: "Thành công" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể cập nhật Yêu cầu tiếp nhận.";
      toast.error(msg, { title: "Lỗi cập nhật" });
      throw err;
    }
  };

  const handleSubmitQuickIntake = async (payload: IQuickIntakePayload) => {
    try {
      await vm.submitQuickIntake(payload);
      toast.success("Tiếp nhận Yêu cầu mới thành công!", { title: "Thành công" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể tạo Tiếp nhận mới.";
      toast.error(msg, { title: "Lỗi tiếp nhận" });
      throw err;
    }
  };

  const handleConvertIntake = async (payload: IIntakeConvertPayload) => {
    try {
      await vm.convertIntake(payload);
      const reqNum = vm.targetConvertItem?.requestNumber ? ` [${vm.targetConvertItem.requestNumber}]` : "";
      toast.success(`Đã chuyển đổi Yêu cầu${reqNum} thành Ticket thành công!`, { title: "Thành công" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể chuyển đổi Yêu cầu thành Ticket.";
      toast.error(msg, { title: "Lỗi chuyển đổi" });
      throw err;
    }
  };

  const handleRejectIntake = async (payload: IIntakeRejectPayload) => {
    try {
      await vm.rejectIntake(payload);
      const isDup = payload.type === "Duplicate";
      const reqNum = vm.targetRejectItem?.requestNumber ? ` [${vm.targetRejectItem.requestNumber}]` : "";
      toast.success(
        isDup
          ? `Đã đánh dấu phiếu trùng lặp cho Yêu cầu${reqNum}!`
          : `Đã từ chối tiếp nhận Yêu cầu${reqNum}!`,
        { title: "Thành công" }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể từ chối / xử lý Yêu cầu.";
      toast.error(msg, { title: "Lỗi xử lý" });
      throw err;
    }
  };

  const handleAcknowledge = async (id: number) => {
    try {
      await vm.acknowledge(id);
      toast.success("Đã xác nhận tiếp nhận Yêu cầu thành công!", { title: "Thành công" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể xác nhận tiếp nhận Yêu cầu.";
      toast.error(msg, { title: "Lỗi xác nhận" });
    }
  };

  const handleRetrySync = async (channelId: number) => {
    try {
      await vm.retrySync(channelId);
      toast.success("Đã thực hiện đồng bộ lại kênh tiếp nhận!", { title: "Thành công" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Thử lại đồng bộ kênh thất bại.";
      toast.error(msg, { title: "Lỗi đồng bộ" });
    }
  };

  const actions = (
    <div className={styles.actionHeaderGroup}>
      <ActionButton
        iconName="Refresh"
        label="Làm mới"
        variant="ghost"
        loading={vm.isLoading}
        disabled={vm.isLoading}
        onClick={() => void vm.refresh()}
      />
      <ActionButton
        iconName="PlugConnected"
        label="Nhật ký Tích hợp"
        variant="ghost"
        className={styles.integrationLogBtn}
        onClick={() => vm.setIsIntegrationOpen(true)}
      />
      {canCreateIntake && (
        <ActionButton
          iconName="Phone"
          label="Tiếp nhận trực tiếp"
          variant="full"
          onClick={() => vm.setIsSubmissionOpen(true)}
        />
      )}
    </div>
  );

  return (
    <PageLayout
      title="Quản lý Tiếp nhận Yêu cầu (Intake Dashboard)"
      description="Tổng quan tiếp nhận và xử lý yêu cầu HTKT gửi về từ các kênh viễn thông"
      actions={vm.isMobile ? undefined : actions}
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
            unrepliedNotifications={vm.summary.unrepliedNotifications}
            requests={vm.requests}
          />
        </div>
      </div>

      <IntakeDetailModal
        isOpen={vm.isDetailOpen}
        onClose={vm.closeDetail}
        context={context}
        item={vm.selectedItem}
        onCreateTicket={handleCreateTicketFromIntake}
        onOpenConvert={vm.openConvertModal}
        onOpenReject={vm.openRejectModal}
        onOpenEdit={vm.openEditModal}
        onOpenReply={vm.openReplyModal}
        isLoading={vm.isDetailLoading}
        onAcknowledge={(id) => void handleAcknowledge(id)}
      />

      <IntakeEditModal
        isOpen={vm.isEditOpen}
        onClose={vm.closeEditModal}
        context={context}
        item={vm.targetEditItem}
        onUpdate={handleUpdateIntake}
      />

      <IntakeEmailReplyModal
        isOpen={vm.isReplyOpen}
        onClose={vm.closeReplyModal}
        context={vm.targetReplyItem
          ? createIntakeEmailReplyContext(vm.targetReplyItem)
          : undefined}
        runtime={emailReplyRuntime}
        onSent={() => void vm.refresh()}
      />

      <IntakeSubmissionModal
        isOpen={vm.isSubmissionOpen}
        onClose={() => vm.setIsSubmissionOpen(false)}
        context={context}
        onCheckDuplicate={vm.checkDuplicateQuickIntake}
        onSubmit={handleSubmitQuickIntake}
      />

      <IntakeConvertModal
        isOpen={vm.isConvertOpen}
        onClose={vm.closeConvertModal}
        item={vm.targetConvertItem}
        onConvert={handleConvertIntake}
      />

      <IntakeRejectModal
        isOpen={vm.isRejectOpen}
        onClose={vm.closeRejectModal}
        item={vm.targetRejectItem}
        allRequests={vm.allRawRequests}
        onReject={handleRejectIntake}
      />

      <IntakeIntegrationDrawer
        isOpen={vm.isIntegrationOpen}
        onClose={() => vm.setIsIntegrationOpen(false)}
        logs={vm.integrationLogs}
        onRetrySync={handleRetrySync}
      />
    </PageLayout>
  );
};

export default IntakePage;
