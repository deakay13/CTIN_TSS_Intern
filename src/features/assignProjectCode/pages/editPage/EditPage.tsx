import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import styles from "./EditPage.module.scss";
import { useProjectCodeFormVM } from "../../viewmodels/form/useProjectCodeFormVM";
import { useApprovalFlow } from "../../viewmodels/form/useApprovalFlow";
import { useAssignProjectCodeContext } from "../../context/AssignProjectCodeContext";
import { BackButton } from "@core/ui/buttons";
import { Spinner } from "@core/ui/Spinner";
import { FormSkeleton } from "../../components/FormSkeleton";
import { ProjectCodeForm } from "../../components/ProjectCodeForm";
import { ApprovalFlowStepper } from "../../components/ApprovalFlowStepper";
import { StatusBadge } from "../../components/StatusBadge";
import { useAttachments } from "../../viewmodels/form/useAttachments";
import { useToast, InlineAlert } from "@core/ui";
import { UserRole } from "../../config/constants";
import type { IApproverInfo } from "../../services/DepartmentService";


const EditPage: React.FC = () => {
  const ctx = useAssignProjectCodeContext();
  const navigate = useNavigate();
  const toast = useToast();
  const { id } = useParams<{ id: string }>();
  const codeId = id ? Number(id) : undefined;

  const existingItem = React.useMemo(
    () => ctx.mergedItems.find((item) => item.id === codeId),
    [ctx.mergedItems, codeId],
  );

  const canEdit = existingItem ? ctx.canEditItem(existingItem) : false;

  const vm = useProjectCodeFormVM(
    ctx.context,
    "edit",
    ctx.year,
    codeId,
    existingItem?.bu,
    existingItem,
    ctx.service,
    ctx.getSubmitStatus,
    ctx.currentUser ?? undefined,
    ctx.userRole ?? undefined,
  );

  // ── Attachments ───────────────────────────────────────────────────────────
  const attachmentHook = useAttachments(
    ctx.service,
    ctx.year,
    existingItem?.bu || "",
  );

  React.useEffect(() => {
    if (existingItem?.projectDetailId) {
      void attachmentHook.loadAttachments(existingItem.projectDetailId);
    }
  }, [existingItem?.projectDetailId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load approver data for flow stepper ──────────────────────────────────────
  const [step2Approvers, setStep2Approvers] = React.useState<IApproverInfo[]>(
    [],
  );
  const [step3Approvers, setStep3Approvers] = React.useState<IApproverInfo[]>(
    [],
  );
  const [loadingApprovers, setLoadingApprovers] = React.useState(true);

  React.useEffect(() => {
    if (!existingItem?.bu) return;
    setLoadingApprovers(true);
    void ctx.departmentService
      .getPotentialApprovers(existingItem.bu, existingItem.budget)
      .then((result) => {
        setStep2Approvers(result.step2);
        setStep3Approvers(result.step3);
      })
      .catch(() => {
        /* approver info is non-critical */
      })
      .finally(() => setLoadingApprovers(false));
  }, [existingItem?.bu, existingItem?.budget, ctx.departmentService]);

  // ── Approval flow ────────────────────────────────────────────────────────────
  const flowResult = useApprovalFlow(existingItem, step2Approvers, step3Approvers);

  const handleSubmit = async () => {
    const result = await vm.save();
    if (result) {
      await attachmentHook.uploadPendingFiles(result.projectDetailId);
      toast.success("Cập nhật mã dự án thành công!");
      ctx.reload();
      navigate("/assign-project-code");
    }
  };

  const handleSaveDraft = async () => {
    const result = await vm.saveDraft();
    if (result) {
      await attachmentHook.uploadPendingFiles(result.projectDetailId);
      toast.success("Đã lưu nháp!");
      ctx.reload();
      navigate("/assign-project-code");
    }
  };

  const handleBack = () => navigate("/assign-project-code");



  const isPageLoading = ctx.loading;

  const isDraft = existingItem?.status === "Draft";

  return (
    <div className={styles.editPageWrap}>
      <div className={styles.headerContainer}>
        <div className={styles.headerLeft}>
          <BackButton label="Quay lại" onClick={handleBack} />
          <h2>
            {canEdit ? "Chỉnh sửa mã dự án" : "Chi tiết mã dự án"}
          </h2>
        </div>
      </div>

      {isPageLoading ? (
        <Spinner size="large" label="Đang tải dữ liệu..." />
      ) : (
        <>
          {/* ── Approval Flow Stepper ── */}
          {flowResult && existingItem && existingItem.status !== "Draft" && (
            <div className={styles.flowSection}>
              <div className={styles.statusBadgeRow}>
                <StatusBadge
                  label={flowResult.statusLabel}
                  variant={flowResult.statusVariant}
                />
              </div>
              <ApprovalFlowStepper steps={flowResult.steps} loadingApprovers={loadingApprovers} />
            </div>
          )}

          {!canEdit && existingItem && (
            <InlineAlert
              type="warning"
              message={`Bạn không thể chỉnh sửa đơn này (trạng thái: ${existingItem.status}).`}
            />
          )}

          {vm.loading ? (
            <FormSkeleton />
          ) : (
            <ProjectCodeForm
              form={vm.form}
              onChange={canEdit ? vm.updateForm : undefined}
              onSubmit={canEdit ? handleSubmit : undefined}
              onSaveDraft={canEdit && isDraft ? handleSaveDraft : undefined}
              onCancel={handleBack}
              saving={vm.saving}
              savingDraft={vm.savingDraft}
              error={vm.error}
              readOnly={!canEdit}
              buLocked={true}
              existingStatus={existingItem?.status}
              attachmentHook={attachmentHook}
              projectDetailId={existingItem?.projectDetailId}
              submitLabel={existingItem?.status === "Rejected" ? "Gửi lại yêu cầu" : "Cập nhật"}
              amDisplayName={
                existingItem?.am?.displayName
                  ? existingItem.am.email
                    ? `${existingItem.am.displayName} (${existingItem.am.email})`
                    : existingItem.am.displayName
                  : existingItem?.am?.email || ""
              }
            />
          )}




        </>
      )}
    </div>
  );
};

export default EditPage;
