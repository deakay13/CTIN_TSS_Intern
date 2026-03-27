import * as React from "react";
import { createLogger } from "@core/helper";
import { useNavigate } from "react-router-dom";
import styles from "./CreatePage.module.scss";
import { useProjectCodeFormVM } from "../../viewmodels/form/useProjectCodeFormVM";
import { useCreateApprovalFlow } from "../../viewmodels/form/useCreateApprovalFlow";
import { useAssignProjectCodeContext } from "../../context/AssignProjectCodeContext";
import { UserRole } from "../../config/constants";
import { BackButton } from "@core/ui/buttons";
import { Spinner } from "@core/ui/Spinner";
import { ProjectCodeForm } from "../../components/ProjectCodeForm";
import { ApprovalFlowStepper } from "../../components/ApprovalFlowStepper";
import { StatusBadge } from "../../components/StatusBadge";
import { useAttachments } from "../../viewmodels/form/useAttachments";
import { useToast } from "@core/ui";
import type { IApproverInfo } from "../../services/DepartmentService";

const logger = createLogger("CreatePage");

const CreatePage: React.FC = () => {
  const ctx = useAssignProjectCodeContext();
  const navigate = useNavigate();
  const toast = useToast();

  // AM / Leader BU → auto-set BU từ departmentCodes
  const autoBu =
    ctx.userRole === UserRole.AM || ctx.userRole === UserRole.LeaderBU
      ? ctx.userDepartmentCodes[0] || ""
      : undefined;

  const vm = useProjectCodeFormVM(
    ctx.context,
    "create",
    ctx.year,
    undefined,
    autoBu,
    undefined,
    ctx.service,
    ctx.getSubmitStatus,
    ctx.currentUser ?? undefined,
    ctx.userRole ?? undefined,
  );

  // ── Determine if BU dropdown is locked ──
  const isBodWithAm =
    (ctx.userRole === UserRole.TGD || ctx.userRole === UserRole.PTGD) &&
    !!vm.form.amEmail;
  const isBuLocked =
    ctx.userRole === UserRole.AM ||
    ctx.userRole === UserRole.LeaderBU ||
    isBodWithAm;

  // ── Attachments ───────────────────────────────────────────────────────────
  const attachmentHook = useAttachments(ctx.service, ctx.year, vm.form.bu);

  // ── Load approver data for flow stepper (reactive to BU) ─────────────────
  const [step2Approvers, setStep2Approvers] = React.useState<IApproverInfo[]>(
    [],
  );
  const [step3Approvers, setStep3Approvers] = React.useState<IApproverInfo[]>(
    [],
  );
  const [loadingApprovers, setLoadingApprovers] = React.useState(true);

  React.useEffect(() => {
    if (!vm.form.bu) return;
    setLoadingApprovers(true);
    void ctx.departmentService
      .getPotentialApprovers(vm.form.bu, vm.form.budget)
      .then((result) => {
        setStep2Approvers(result.step2);
        setStep3Approvers(result.step3);
      })
      .catch(() => {
        /* approver info is non-critical */
      })
      .finally(() => setLoadingApprovers(false));
  }, [vm.form.bu, vm.form.budget, ctx.departmentService]);

  // ── Load BU Members for AM Picker ───────────────────────────────────────
  const [buMembers, setBuMembers] = React.useState<
    { email: string; displayName: string; buCode: string }[]
  >([]);

  React.useEffect(() => {
    void ctx.departmentService.getBUMembers().then((members) => {
      logger.table({
        label: "[DEBUG] getBUMembers result",
        totalMembers: members.length,
        members,
      });
      setBuMembers(members);
    });
  }, [ctx.departmentService]);

  const showAmPicker =
    ctx.userRole === UserRole.LeaderBU ||
    ctx.userRole === UserRole.TGD ||
    ctx.userRole === UserRole.PTGD;

  const amOptions = React.useMemo(() => {
    if (!showAmPicker) return undefined;

    // LeaderBU only sees members of the selected BU
    let filtered = buMembers;
    if (ctx.userRole === UserRole.LeaderBU) {
      if (!vm.form.bu) return []; // Require BU selection first
      filtered = buMembers.filter((m) => m.buCode === vm.form.bu);
    }

    const options = filtered.map((m) => ({
      value: m.email,
      label: `${m.displayName} (${m.email})`,
    }));

    logger.table({
      label: "[DEBUG] amOptions computed",
      userRole: ctx.userRole,
      selectedBU: vm.form.bu,
      totalBuMembers: buMembers.length,
      filteredCount: filtered.length,
      amOptions: options,
    });

    return options;
  }, [showAmPicker, ctx.userRole, buMembers, vm.form.bu]);

  // ── Auto-set amEmail for AM role ──
  React.useEffect(() => {
    if (ctx.userRole === UserRole.AM && ctx.currentUser?.email) {
      vm.updateForm({ amEmail: ctx.currentUser.email });
    }
  }, [ctx.userRole, ctx.currentUser?.email, vm]);

  // ── Auto-select AM on load for TGĐ/PTGĐ ──
  const [hasAutoSelectedAm, setHasAutoSelectedAm] = React.useState(false);

  React.useEffect(() => {
    if (
      (ctx.userRole === UserRole.TGD || ctx.userRole === UserRole.PTGD) &&
      !hasAutoSelectedAm &&
      amOptions &&
      amOptions.length > 0
    ) {
      vm.updateForm({ amEmail: amOptions[0].value });
      setHasAutoSelectedAm(true);
    }
  }, [ctx.userRole, hasAutoSelectedAm, amOptions, vm]);

  // ── Auto-set BU when TGĐ/PTGĐ selects AM ──
  React.useEffect(() => {
    if (
      (ctx.userRole === UserRole.TGD || ctx.userRole === UserRole.PTGD) &&
      vm.form.amEmail
    ) {
      const member = buMembers.find((m) => m.email === vm.form.amEmail);
      if (member && member.buCode !== vm.form.bu) {
        vm.updateForm({ bu: member.buCode });
      }
    }
  }, [vm.form.amEmail, buMembers, ctx.userRole, vm]);

  // ── Approval flow for create ─────────────────────────────────────────────
  const currentUserName =
    ctx.currentUser?.displayName || ctx.currentUser?.email || "";
  const selectedAmName =
    buMembers.find((m) => m.email === vm.form.amEmail)?.displayName || "";
  const flowResult = useCreateApprovalFlow(
    ctx.userRole,
    currentUserName,
    step2Approvers,
    step3Approvers,
    selectedAmName,
    vm.form.budget,
  );

  const handleSubmit = async () => {
    const result = await vm.save();
    if (result) {
      await attachmentHook.uploadPendingFiles(result.projectDetailId);
      toast.success("Tạo mã dự án thành công!");
      ctx.reload();
      navigate("..");
    }
  };

  const handleSaveDraft = async () => {
    const result = await vm.saveDraft();
    if (result) {
      await attachmentHook.uploadPendingFiles(result.projectDetailId);
      toast.success("Đã lưu nháp!");
      ctx.reload();
      navigate("..");
    }
  };

  const handleBack = () => navigate("..");

  const isPageLoading = !ctx.userRole;

  return (
    <div className={styles.createPageWrap}>
      <div className={styles.headerContainer}>
        <div className={styles.headerLeft}>
          <BackButton label="Quay lại" onClick={handleBack} />
          <h2>Tạo yêu cầu cấp mã dự án</h2>
        </div>
      </div>

      {isPageLoading ? (
        <Spinner size="large" label="Đang tải dữ liệu..." />
      ) : (
        <>
          {/* ── Approval Flow Stepper ── */}
          {flowResult && (
            <div className={styles.flowSection}>
              <div className={styles.statusBadgeRow}>
                <StatusBadge
                  label={flowResult.statusLabel}
                  variant={flowResult.statusVariant}
                />
              </div>
              <ApprovalFlowStepper
                steps={flowResult.steps}
                loadingApprovers={loadingApprovers}
              />
            </div>
          )}

          <ProjectCodeForm
            form={vm.form}
            onChange={vm.updateForm}
            onSubmit={handleSubmit}
            onSaveDraft={handleSaveDraft}
            onCancel={handleBack}
            saving={vm.saving}
            savingDraft={vm.savingDraft}
            error={vm.error}
            buLocked={isBuLocked}
            attachmentHook={attachmentHook}
            showAmPicker={showAmPicker}
            amOptions={amOptions}
          />
        </>
      )}
    </div>
  );
};

export default CreatePage;
