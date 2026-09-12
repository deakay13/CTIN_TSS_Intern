import * as React from "react";
import { useNavigate } from "react-router-dom";

import type { WebPartContext } from "@microsoft/sp-webpart-base";

import ActionButton from "@core/ui/buttons/ActionButton";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { useToast } from "@core/ui/Toast";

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
  IIntakeRejectPayload,
  IIntakeRequest,
  IIntakeUpdatePayload,
  IQuickIntakePayload,
} from "../../models/IIntakeRequest";
import { useIntakeVM } from "../../viewmodels/useIntakeVM";
import { useIntakeAccess } from "../../components/IntakeAccessContext";
import type { IIntakeEmailReplyRuntime } from
  "../../contracts/IIntakeEmailReply";
import type { IIntakeEmailReviewRuntime } from "../../email";
import { createIntakeEmailReplyContext } from
  "../../helpers/intakeEmailReplyContext";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import styles from "./IntakePage.module.scss";

export interface IIntakePageProps {
  context?: WebPartContext;
  dataSource?: unknown;
  emailReplyRuntime?: IIntakeEmailReplyRuntime;
  reviewRuntime?: IIntakeEmailReviewRuntime;
}

const unavailableEmailReplyRuntime: IIntakeEmailReplyRuntime = {
  status: "error",
  error: "Chức năng phản hồi email chưa được cấu hình.",
  retry: () => undefined,
};

export const IntakePage: React.FC<IIntakePageProps> = ({
  context,
  emailReplyRuntime = unavailableEmailReplyRuntime,
  reviewRuntime,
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
      toast.success("Đã tiếp nhận và tự động xác nhận Yêu cầu thành công!", { title: "Thành công" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể tạo Tiếp nhận mới.";
      toast.error(msg, { title: "Lỗi tiếp nhận" });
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

  const isInitialLoading = vm.isLoading && (!vm.allRawRequests || vm.allRawRequests.length === 0);
  const isInitialError = !isInitialLoading && !!vm.error && (!vm.allRawRequests || vm.allRawRequests.length === 0);

  return (
    <PageLayout
      title="Quản lý Tiếp nhận Yêu cầu"
      description="Tổng quan tiếp nhận và xử lý yêu cầu hỗ trợ kỹ thuật gửi về từ các kênh viễn thông"
      actions={vm.isMobile ? undefined : actions}
    >
      {isInitialLoading ? (
        <PageState kind="loading" message="Đang tải dữ liệu tiếp nhận yêu cầu..." />
      ) : isInitialError ? (
        <PageState
          kind="error"
          message={vm.error || "Không thể tải dữ liệu tiếp nhận yêu cầu."}
          action={{
            label: "Thử lại",
            onClick: () => { void vm.refresh(); },
          }}
        />
      ) : (
        <>
          <IntakeStats
            totalRequests={vm.statusCounts.all}
            pendingRequests={vm.statusCounts.confirmedPending}
            needsInfoRequests={vm.statusCounts.needsInfo || 0}
            unrepliedRequests={vm.statusCounts.unreplied || 0}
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
                onOpenDetail={vm.openDetail}
                onOpenEdit={vm.openEditModal}
                onOpenReply={vm.openReplyModal}
              />
            </div>
          </div>
        </>
      )}

      <IntakeDetailModal
        isOpen={vm.isDetailOpen}
        onClose={vm.closeDetail}
        context={context}
        item={vm.selectedItem}
        allRequests={vm.allRawRequests}
        onSelectRequest={vm.openDetail}
        onCreateTicket={handleCreateTicketFromIntake}
        onOpenReject={vm.openRejectModal}
        onOpenEdit={vm.openEditModal}
        onOpenReply={vm.openReplyModal}
        isLoading={vm.isDetailLoading}
        reviewRuntime={reviewRuntime}
        onReviewCompleted={() => void vm.refresh()}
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
