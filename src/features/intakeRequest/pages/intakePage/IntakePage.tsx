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
import type { IIntakeConvertPayload, IIntakeRejectPayload, IIntakeRequest, IIntakeUpdatePayload, IQuickIntakePayload } from "../../models/IIntakeRequest";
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
  const toast = useToast();

  const handleCreateTicketFromIntake = (item: IIntakeRequest) => {
    navigate(`/tickets/new?intakeId=${item.id}`, { state: { intakeRequest: item } });
  };

  const handleUpdateIntake = async (payload: IIntakeUpdatePayload) => {
    try {
      await vm.updateIntake(payload);
      toast.success("Cập nhật thông tin Yêu cầu tiếp nhận thành công!", { title: "Thành công" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật Yêu cầu tiếp nhận.", { title: "Lỗi cập nhật" });
      throw err;
    }
  };

  const handleSubmitQuickIntake = async (payload: IQuickIntakePayload) => {
    try {
      await vm.submitQuickIntake(payload);
      toast.success("Tiếp nhận Yêu cầu mới thành công!", { title: "Thành công" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể tạo Tiếp nhận mới.", { title: "Lỗi tiếp nhận" });
      throw err;
    }
  };

  const handleConvertIntake = async (payload: IIntakeConvertPayload) => {
    try {
      await vm.convertIntake(payload);
      toast.success("Đã chuyển đổi Yêu cầu thành Ticket thành công!", { title: "Thành công" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể chuyển đổi Yêu cầu thành Ticket.", { title: "Lỗi chuyển đổi" });
      throw err;
    }
  };

  const handleRejectIntake = async (payload: IIntakeRejectPayload) => {
    try {
      await vm.rejectIntake(payload);
      toast.success("Đã cập nhật trạng thái từ chối thành công!", { title: "Thành công" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể thực hiện từ chối yêu cầu.", { title: "Lỗi xử lý" });
      throw err;
    }
  };

  const handleAcknowledge = async (id: number) => {
    try {
      await vm.acknowledge(id);
      toast.success("Đã xác nhận yêu cầu thành công!", { title: "Thành công" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xác nhận yêu cầu.", { title: "Lỗi xử lý" });
    }
  };

  const headerActions = (
    <div style={{ display: "flex", gap: "8px" }}>
      <ActionButton iconName="Refresh" label="Làm mới" variant="ghost" onClick={() => void vm.refresh()} disabled={vm.isLoading} />
      {access.can("intake.create") && (
        <ActionButton iconName="Add" label="Tiếp nhận trực tiếp" variant="full" onClick={() => vm.setIsSubmissionOpen(true)} />
      )}
    </div>
  );

  return (
    <PageLayout title="Tiếp nhận Yêu cầu (Intake)" description="Quản lý và ghi nhận cuộc gọi Hotline, email, tin nhắn trước khi tạo phiếu hỗ trợ Ticket" actions={headerActions}>
      <IntakeStats totalRequests={vm.totalItems} newRequests={vm.summary.totalNew} acknowledgedRequests={vm.statusCounts.inReview} criticalRequests={vm.summary.criticalCount} />

      <IntakeFilter
        selectedStatus={vm.selectedStatus} onSelectStatus={vm.setSelectedStatus} statusCounts={vm.statusCounts}
        selectedSource={vm.selectedSource} onSelectSource={vm.setSelectedSource}
        selectedLevel={vm.selectedLevel} onSelectLevel={vm.setSelectedLevel}
        dateRange={vm.dateRange} onDateRangeChange={vm.setDateRange}
        searchKeyword={vm.searchKeyword} onSearchChange={vm.setSearchKeyword}
        onResetFilters={vm.resetFilters}
        currentPage={vm.currentPage} totalPages={vm.totalPages} totalItems={vm.totalItems} onPageChange={vm.setCurrentPage}
        isMobile={vm.isMobile}
      />

      <div className={styles.dashboardGrid}>
        <div className={styles.mainColumn}>
          <IntakeList isLoading={vm.isLoading} error={vm.error} items={vm.paginatedRequests} isMobile={vm.isMobile} onOpenDetail={vm.openDetail} />
        </div>
        <div className={styles.sideColumn}>
          <IntakeSidebar activeAlerts={vm.summary.activeAlerts} activeNotifications={vm.summary.activeNotifications} unrepliedNotifications={vm.summary.unrepliedNotifications} requests={vm.requests} />
        </div>
      </div>

      <IntakeDetailModal isOpen={vm.isDetailOpen} onClose={vm.closeDetail} item={vm.selectedItem} onCreateTicket={handleCreateTicketFromIntake} onOpenConvert={vm.openConvertModal} onOpenReject={vm.openRejectModal} onOpenEdit={vm.openEditModal} onOpenReply={vm.openReplyModal} isLoading={vm.isDetailLoading} onAcknowledge={(id) => void handleAcknowledge(id)} />
      <IntakeEditModal isOpen={vm.isEditOpen} onClose={vm.closeEditModal} context={context} item={vm.targetEditItem} onUpdate={handleUpdateIntake} />
      <IntakeEmailReplyModal isOpen={vm.isReplyOpen} onClose={vm.closeReplyModal} intakeId={vm.targetReplyItem?.id} ticketId={vm.targetReplyItem?.confirmedTicketId ? Number(vm.targetReplyItem.confirmedTicketId) : undefined} ticketCode={vm.targetReplyItem?.convertedTicketId ? String(vm.targetReplyItem.convertedTicketId) : undefined} customerEmail={vm.targetReplyItem?.senderEmail} customerName={vm.targetReplyItem?.senderName} onSuccess={() => { if (vm.targetReplyItem?.id) void vm.markAsReplied(vm.targetReplyItem.id); }} />
      <IntakeSubmissionModal isOpen={vm.isSubmissionOpen} onClose={() => vm.setIsSubmissionOpen(false)} context={context} onCheckDuplicate={vm.checkDuplicateQuickIntake} onSubmit={handleSubmitQuickIntake} />
      <IntakeConvertModal isOpen={vm.isConvertOpen} onClose={vm.closeConvertModal} item={vm.targetConvertItem} onConvert={handleConvertIntake} />
      <IntakeRejectModal isOpen={vm.isRejectOpen} onClose={vm.closeRejectModal} item={vm.targetRejectItem} allRequests={vm.allRawRequests} onReject={handleRejectIntake} />
      <IntakeIntegrationDrawer isOpen={vm.isIntegrationOpen} onClose={() => vm.setIsIntegrationOpen(false)} logs={vm.integrationLogs} onRetrySync={async () => undefined} />
    </PageLayout>
  );
};

export default IntakePage;
