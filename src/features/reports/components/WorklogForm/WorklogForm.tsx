import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { Icon } from "@fluentui/react/lib/Icon";
import {
  CustomTextField,
  DropdownField,
  DateField,
  MultiSelectDropdown,
  SearchableDropdown,
  formControlStyles,
  InlineAlert,
  BackButton,
  ConfirmDialog,
} from "@core/ui";
import { useUnsavedChangesGuard, useBlocker } from "@core/hooks";
import { useWorklogFormVM } from "../../viewmodels/useWorklogFormVM";
import type { ActivityType } from "../../models/IWorklog";
import {
  ACTIVITY_TYPES,
  EFFORT_INPUT_MIN,
  EFFORT_INPUT_MAX,
  EFFORT_INPUT_STEP,
} from "../../config/constants";
import { getProjectCodeSummary } from "../../../projects/utils/projectDisplay";
import WeekSelector from "../WeekSelector/WeekSelector";
import { useIsMobile } from "@core/hooks";
import styles from "./WorklogForm.module.scss";


interface IWorklogFormProps {
  context: WebPartContext;
  worklogId?: number;
  preselectedProjectId?: number;
  preselectedPlanId?: number;
  preselectedActivityType?: ActivityType;
  preselectedWeek?: number;
  preselectedYear?: number;
  lockPreselectedProject?: boolean;
  onSaved: () => void;
  onCancel: () => void;
  onDirtyStateChange?: (isDirty: boolean) => void;
  isActive?: boolean;
  embedded?: boolean;
}

const getScopeDescription = (description?: string): string | undefined => {
  const trimmedDescription = description?.trim();
  return trimmedDescription || undefined;
};

const WorklogForm: React.FC<IWorklogFormProps> = ({
  context,
  worklogId,
  preselectedProjectId,
  preselectedPlanId,
  preselectedActivityType,
  preselectedWeek,
  preselectedYear,
  lockPreselectedProject = false,
  onSaved,
  onCancel,
  onDirtyStateChange,
  isActive = true,
  embedded = false,
}) => {
  const isMobile = useIsMobile();
  const {
    form, setField,
    loading, saving, error, errors,
    projects, plans,
    categoryOptions, phaseOptions, statusOptions, scopeOptions,
    handleSubmit,
    originalForm,
    isEdit,
  } = useWorklogFormVM(context, worklogId, {
    preselectedProjectId,
    preselectedPlanId,
    preselectedActivityType,
    preselectedWeek,
    preselectedYear,
  }, isActive);

  const isExplicitEdit = !!worklogId;
  const isProject = form.activityType === "Project";

  const { week, year, activityType, projectId, planId, ...currentInput } = form;
  const originalInput = React.useMemo(() => {
    if (!originalForm) return null;
    const { week: w, year: y, activityType: a, projectId: p, planId: pl, ...rest } = originalForm;
    return rest;
  }, [originalForm]);

  const computedIsDirty = React.useMemo(() => {
    if (saving) return false;
    if (isEdit) {
      if (!originalInput) return false;
      return JSON.stringify(currentInput) !== JSON.stringify(originalInput);
    }
    
    // Create mode: dirty only if there are actual manual edits/typing or changes from project/plan defaults
    if (form.description.trim() !== "") return true;
    if (form.nextPlan.trim() !== "") return true;
    if (form.risk.trim() !== "") return true;
    if (form.recommendation.trim() !== "") return true;
    if (form.effort !== 1) return true;

    if (form.activityType === "Project" && form.projectId) {
      const project = projects.find((p) => p.id === form.projectId);
      if (project) {
        const defaultTechs = [...(project.technologyIds || [])].sort().join(",");
        const currentTechs = [...(form.categoryIds || [])].sort().join(",");
        if (defaultTechs !== currentTechs) return true;
        if (form.phaseId !== project.milestoneId) return true;
        if (form.statusId !== project.statusId) return true;
        if (form.scopeIds && form.scopeIds.length > 0) return true;
        if (form.currentProgress.trim() !== (project.currentProgress || "").trim()) return true;
      }
    } else if (form.activityType && form.activityType !== "Project" && form.planId) {
      const plan = plans.find((p) => p.id === form.planId);
      if (plan) {
        const defaultTechs = plan.categoryId ? String(plan.categoryId) : "";
        const currentTechs = [...(form.categoryIds || [])].sort().join(",");
        if (defaultTechs !== currentTechs) return true;
        if (form.phaseId !== plan.phaseId) return true;
        if (form.statusId !== plan.statusId) return true;
        if (form.endDate !== plan.endDate) return true;
      }
    } else {
      if (form.categoryIds && form.categoryIds.length > 0) return true;
      if (form.phaseId !== undefined) return true;
      if (form.statusId !== undefined) return true;
    }

    return false;
  }, [form, projects, plans, isEdit, saving, originalInput, currentInput]);

  const isDirty = computedIsDirty;
  const blocker = useBlocker(isDirty);

  React.useEffect(() => {
    if (!isDirty) return;

    const handler = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);
  
  React.useEffect(() => {
    if (onDirtyStateChange) {
      onDirtyStateChange(isDirty);
    }
  }, [isDirty, onDirtyStateChange]);

  const [confirmDialog, setConfirmDialog] = React.useState<{
    isOpen: boolean;
    pendingKey?: keyof typeof form;
    pendingValue?: any;
    pendingExtraKey?: keyof typeof form;
    pendingExtraValue?: any;
  }>({ isOpen: false });

  const handleFieldChangeWithConfirm = (key: keyof typeof form, value: any, extraKey?: keyof typeof form, extraValue?: any) => {
    if (isDirty) {
      setConfirmDialog({
        isOpen: true,
        pendingKey: key,
        pendingValue: value,
        pendingExtraKey: extraKey,
        pendingExtraValue: extraValue,
      });
      return;
    }
    setField(key, value);
    if (extraKey !== undefined) {
      setField(extraKey, extraValue);
    }
  };

  const onConfirmDialogYes = () => {
    if (confirmDialog.pendingKey) {
      setField(confirmDialog.pendingKey, confirmDialog.pendingValue);
      if (confirmDialog.pendingExtraKey !== undefined) {
        setField(confirmDialog.pendingExtraKey, confirmDialog.pendingExtraValue);
      }
    }
    setConfirmDialog({ isOpen: false });
  };

  const onConfirmDialogNo = () => {
    setConfirmDialog({ isOpen: false });
  };

  const isProjectContextLocked =
    !isExplicitEdit &&
    lockPreselectedProject &&
    isProject &&
    !!preselectedProjectId &&
    form.projectId === preselectedProjectId;
  const selectedProject = isProject && form.projectId
    ? projects.find((project) => project.id === form.projectId)
    : undefined;

  const projectOpts = projects.map((p) => ({
    value: String(p.id),
    label: p.title,
    subtitle: getProjectCodeSummary(p),
  }));

  const planOpts = plans.map((p) => ({
    value: String(p.id),
    label: p.title,
  }));

  const catOpts = categoryOptions.map((c) => ({ value: String(c.id), label: c.title }));
  const phOpts = phaseOptions.map((c) => ({ value: String(c.id), label: c.title }));
  const stOpts = statusOptions.map((c) => ({ value: String(c.id), label: c.title }));

  const activityOpts = ACTIVITY_TYPES.map((t) => ({ value: t.value, label: t.label }));

  const handleSave = async (): Promise<void> => {
    const result = await handleSubmit();
    if (result) onSaved();
  };

  if (loading) {
    return (
      <div className={[styles.formPageWrap, embedded ? styles.embeddedForm : ""].filter(Boolean).join(" ")}>
        {!embedded && (
          <div className={styles.headerContainer}>
            <div className={styles.headerLeft}>
              <BackButton label="Quay lại" onClick={onCancel} />
              <h2>{isEdit ? "Lưu" : "Lưu báo cáo"}</h2>
            </div>
          </div>
        )}
        <div style={{ textAlign: "center", padding: 60, color: "#9ca3af" }}>Đang tải...</div>
      </div>
    );
  }

  return (
    <div className={[styles.formPageWrap, embedded ? styles.embeddedForm : ""].filter(Boolean).join(" ")}>
      {/* ── Header ── */}
      {!embedded && (
        <div className={styles.headerContainer}>
          <div className={styles.headerLeft}>
            <BackButton label="Quay lại" onClick={onCancel} />
            <h2>{isEdit ? "Lưu" : "Lưu báo cáo"}</h2>
          </div>
        </div>
      )}

      <InlineAlert type="error" message={error} />

      <div className={styles.formContainer}>
        {/* ── Section 1: Tuần & Loại hoạt động ── */}
        <div className={styles.formSection}>
          <h3>
            <Icon iconName="Calendar" />
            Tuần & Loại hoạt động
          </h3>
          <div className={styles.formGrid}>
            <div>
              <label className={styles.fieldLabel}>Tuần <span style={{ color: "red", marginLeft: "4px" }}>*</span></label>
              <WeekSelector
                week={form.week}
                year={form.year}
                onChange={(w, y) => handleFieldChangeWithConfirm("week", w, "year", y)}
                disabled={isExplicitEdit}
              />
            </div>
            <DropdownField
              label="Loại hoạt động"
              required
              options={[{ value: "", label: "— Chọn —" }, ...activityOpts]}
              value={form.activityType}
              onChange={(v) => handleFieldChangeWithConfirm("activityType", v as typeof form.activityType)}
              error={errors.activityType}
              disabled={isExplicitEdit || isProjectContextLocked}
            />
          </div>
        </div>

        {/* ── Section 2: Dự án / Kế hoạch (chỉ hiện sau khi chọn loại) ── */}
        {form.activityType && (
          <div className={styles.formSection}>
            <h3>
              <Icon iconName={isProject ? "ProjectDocument" : "ClipboardList"} />
              {isProject ? "Thông tin dự án" : "Thông tin kế hoạch"}
            </h3>
            <div className={styles.formGrid}>
              {isProject ? (
                <div className={styles.fullWidth}>
                  <SearchableDropdown
                    label="Dự án"
                    required
                    options={projectOpts}
                    value={form.projectId ? String(form.projectId) : null}
                    onChange={(v) => handleFieldChangeWithConfirm("projectId", v ? Number(v) : undefined)}
                    placeholder="Chọn dự án..."
                    error={errors.projectId}
                    disabled={isExplicitEdit || isProjectContextLocked}
                  />
                </div>
              ) : (
                <div className={styles.fullWidth}>
                  <SearchableDropdown
                    label="Kế hoạch"
                    required
                    options={planOpts}
                    value={form.planId ? String(form.planId) : null}
                    onChange={(v) => handleFieldChangeWithConfirm("planId", v ? Number(v) : undefined)}
                    placeholder="Chọn kế hoạch..."
                    error={errors.planId}
                    disabled={isExplicitEdit}
                  />
                </div>
              )}

              {isProject && selectedProject && (
                <div className={styles.fullWidth} style={{ marginTop: "-8px", marginBottom: "8px" }}>
                  <div style={{ padding: "8px 12px", backgroundColor: "#f3f2f1", borderRadius: "4px", fontSize: "13px", color: "#605e5c", borderLeft: "3px solid #0078d4", lineHeight: "1.4" }}>
                    <strong>Mô tả: </strong>{selectedProject.description || "Chưa có thông tin mô tả."}
                  </div>
                </div>
              )}

              {/* 3 field phụ: chỉ hiện khi đã chọn dự án hoặc kế hoạch */}
              {((isProject && form.projectId) || (!isProject && form.planId)) && (
                <>
                  <MultiSelectDropdown
                    label="Công nghệ"
                    required
                    multiple
                    options={catOpts}
                    value={form.categoryIds.map(String)}
                    onChange={(vals) => {
                      const arr = Array.isArray(vals) ? vals : vals ? [vals] : [];
                      setField("categoryIds", arr.map(Number));
                    }}
                    error={errors.categoryIds}
                  />
                  <DropdownField
                    label="Giai đoạn"
                    required
                    options={[{ value: "", label: "— Chọn —" }, ...phOpts]}
                    value={form.phaseId ? String(form.phaseId) : ""}
                    onChange={(v) => setField("phaseId", v ? Number(v) : undefined)}
                    error={errors.phaseId}
                  />
                  <DropdownField
                    label="Kết quả dự án"
                    required
                    options={[{ value: "", label: "— Chọn —" }, ...stOpts]}
                    value={form.statusId ? String(form.statusId) : ""}
                    onChange={(v) => setField("statusId", v ? Number(v) : undefined)}
                    error={errors.statusId}
                  />
                  {isProject && (
                    <MultiSelectDropdown
                      label="Phạm vi"
                      required
                      multiple
                      options={scopeOptions.map((opt) => ({
                        value: String(opt.id),
                        label: opt.title,
                        subtitle: getScopeDescription(opt.description),
                      }))}
                      value={form.scopeIds.map(String)}
                      onChange={(vals) => {
                        const arr = Array.isArray(vals) ? vals : vals ? [vals] : [];
                        setField("scopeIds", arr.map(Number));
                      }}
                      error={errors.scopeIds}
                    />
                  )}
                  {/* Ngày kết thúc: chỉ hiện với loại kế hoạch (Plan) */}
                  {!isProject && (
                    <DateField
                      label="Ngày kết thúc"
                      required
                      value={form.endDate && form.endDate.includes("T")
                        ? (() => { const d = new Date(form.endDate!); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; })()
                        : form.endDate || ""}
                      onChange={(val) => setField("endDate", val || undefined)}
                      error={errors.endDate}
                    />
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ── Section 3: Effort & work summary ── */}
        <div className={styles.formSection}>
          <h3>
            <Icon iconName="Clock" />
            Công việc thực hiện trong Tuần
          </h3>
          <div className={styles.formGrid}>
            <div>
              <label className={styles.fieldLabel}>Thời lượng (ngày) <span style={{ color: "red", marginLeft: "4px" }}>*</span></label>
              <input
                type="number"
                inputMode="decimal"
                className={styles.effortInput}
                min={EFFORT_INPUT_MIN}
                max={EFFORT_INPUT_MAX}
                step={EFFORT_INPUT_STEP}
                value={form.effort}
                onChange={(e) => setField("effort", Number(e.target.value))}
              />
              {errors.effort && <span style={{ color: "#a4262c", fontSize: "12px", paddingTop: "5px", display: "block" }}>{errors.effort}</span>}
            </div>
            <div /> {/* Spacer */}
            
            {isProject && (
              <div className={styles.fullWidth}>
                <CustomTextField
                  label="Tiến độ hiện tại"
                  required
                  multiline
                  rows={3}
                  autoResize
                  value={form.currentProgress}
                  onChange={(v) => setField("currentProgress", v)}
                  placeholder="Nhập tiến độ hiện tại của dự án..."
                  error={errors.currentProgress}
                  className={styles.worklogLongTextField}
                />
              </div>
            )}

            <div className={styles.fullWidth}>
              <CustomTextField
                label="Công việc thực hiện trong Tuần"
                required
                multiline
                rows={3}
                autoResize
                value={form.description}
                onChange={(v) => setField("description", v)}
                placeholder="Nhập công việc đã thực hiện trong tuần..."
                error={errors.description}
                className={styles.worklogDescriptionField}
              />
            </div>
          </div>
        </div>

        {/* ── Section 4: Bổ sung ── */}
        <div className={styles.formSection}>
          <h3>
            <Icon iconName="NoteReply" />
            Thông tin bổ sung
          </h3>
          <div className={styles.formGrid}>
            <div className={styles.fullWidth}>
              <CustomTextField
                label="Kế hoạch tiếp theo"
                multiline
                rows={3}
                autoResize
                value={form.nextPlan}
                onChange={(v) => setField("nextPlan", v)}
                placeholder="Dự kiến công việc kỳ tới..."
                className={styles.worklogLongTextField}
              />
            </div>
            <CustomTextField
              label="Rủi ro"
              multiline
              rows={2}
              value={form.risk}
              onChange={(v) => setField("risk", v)}
              placeholder="Rủi ro (nếu có)..."
            />
            <CustomTextField
              label="Đề xuất"
              multiline
              rows={2}
              value={form.recommendation}
              onChange={(v) => setField("recommendation", v)}
              placeholder="Đề xuất (nếu có)..."
            />
          </div>
        </div>

        {/* ── Footer ── */}
        <div className={styles.footerActions}>
          <button
            type="button"
            className={formControlStyles.buttonGhost}
            onClick={onCancel}
            disabled={saving}
          >
            Huỷ
          </button>
          <button
            type="button"
            className={formControlStyles.buttonPrimary}
            onClick={handleSave}
            disabled={saving}
          >
            {saving && <span className={styles.spinner} />}
            {saving ? "Đang lưu..." : isEdit ? "Lưu" : "Lưu báo cáo"}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDialog.isOpen}
        title="Bạn có dữ liệu chưa lưu"
        subText="Việc chuyển đổi tuần hoặc dự án sẽ làm mất toàn bộ các thay đổi chưa lưu trên form. Bạn có chắc chắn muốn tiếp tục?"
        confirmLabel="Đóng và huỷ thay đổi"
        cancelLabel="Tiếp tục báo cáo"
        onConfirm={onConfirmDialogYes}
        onCancel={onConfirmDialogNo}
      />
      <ConfirmDialog
        open={blocker.isBlocked}
        title="Bạn có dữ liệu chưa lưu"
        subText="Nếu rời trang bây giờ, toàn bộ thông tin đã nhập sẽ bị mất. Bạn có chắc muốn huỷ?"
        confirmLabel="Rời trang"
        cancelLabel="Tiếp tục chỉnh sửa"
        onConfirm={blocker.confirm}
        onCancel={blocker.cancel}
      />
    </div>
  );
};

export default WorklogForm;
