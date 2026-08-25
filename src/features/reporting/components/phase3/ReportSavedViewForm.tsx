import { Dropdown, MessageBar, MessageBarType, PrimaryButton, Stack } from "@fluentui/react";
import * as React from "react";

import { CustomTextField, ModalSecondaryButton } from "@core";

import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportSavedViewShareOption } from "../../domain/models/ReportSavedView";
import type { IReportSavedViewFormDraft } from "../../viewmodels/useReportSavedViewsVM";
import ReportSavedViewCriteriaEditor from "./ReportSavedViewCriteriaEditor";
import ReportSavedViewSummaryBox from "./ReportSavedViewSummaryBox";
import styles from "../../styles/ReportPhase3.module.scss";

const PERSONAL_SCOPE_KEY = "__personal__";

export interface IReportSavedViewFormProps {
  readonly draft: IReportSavedViewFormDraft;
  readonly options?: IReportFilterOptionSnapshot;
  readonly canShare: boolean;
  readonly sharedScopeOptions: readonly IReportSavedViewShareOption[];
  readonly isSaving: boolean;
  readonly layoutMode: ReportSavedViewLayoutMode;
  onCancel(): void;
  onChange(update: Partial<IReportSavedViewFormDraft>): void;
  onSave(): void;
}

export type ReportSavedViewLayoutMode = "mobile" | "tablet" | "desktop";

export const ReportSavedViewForm: React.FC<IReportSavedViewFormProps> = ({
  draft,
  options,
  canShare,
  sharedScopeOptions,
  isSaving,
  layoutMode,
  onCancel,
  onChange,
  onSave,
}) => {
  const [isCustomizingCriteria, setIsCustomizingCriteria] = React.useState<boolean>(false);

  const isStaleSharedScope = !!draft.sharedScope && !sharedScopeOptions.some(
    (option) => option.key === draft.sharedScope,
  );

  const dropdownOptions = [
    { key: PERSONAL_SCOPE_KEY, text: "Chỉ mình tôi" },
    ...sharedScopeOptions,
  ];

  if (isStaleSharedScope) {
    dropdownOptions.push({
      key: draft.sharedScope!,
      text: "Phạm vi chia sẻ cũ không còn khả dụng",
      disabled: true,
    } as any);
  }

  return (
    <form
      aria-label="Lưu bộ lọc báo cáo"
      className={styles.formCard}
      data-layout="report-saved-view-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSaving && !isStaleSharedScope) onSave();
      }}
    >
      <CustomTextField
        disabled={isSaving}
        label="Tên bộ lọc"
        onChange={(value) => onChange({ viewName: value })}
        placeholder="Nhập tên bộ lọc (ví dụ: Công việc SLA quá hạn)..."
        required
        value={draft.viewName}
      />

      {canShare && (
        <Stack tokens={{ childrenGap: 4 }} styles={{ root: { marginTop: 12, marginBottom: 12 } }}>
          <Dropdown
            label="Phạm vi chia sẻ"
            onChange={(_event, option) => {
              const key = option ? String(option.key) : PERSONAL_SCOPE_KEY;
              onChange({ sharedScope: key === PERSONAL_SCOPE_KEY ? undefined : key });
            }}
            options={dropdownOptions}
            selectedKey={draft.sharedScope || PERSONAL_SCOPE_KEY}
          />
          {isStaleSharedScope && (
            <MessageBar messageBarType={MessageBarType.warning} styles={{ root: { marginTop: 8 } }}>
              Phạm vi chia sẻ cũ không còn hiệu lực. Hãy chọn phạm vi khác hoặc “Chỉ mình tôi”.
            </MessageBar>
          )}
        </Stack>
      )}

      {/* KHỐI TÓM TẮT & TÙY CHỈNH TIÊU CHÍ */}
      {draft.query && (
        <div style={{ marginTop: 14 }}>
          <ReportSavedViewSummaryBox
            disabled={isSaving}
            isExpanded={isCustomizingCriteria}
            onToggleExpand={() => setIsCustomizingCriteria((prev) => !prev)}
            options={options}
            query={draft.query}
          />

          {isCustomizingCriteria && (
            <div style={{ marginTop: 10 }}>
              <ReportSavedViewCriteriaEditor
                disabled={isSaving}
                onChange={(updatedQuery) => onChange({ query: updatedQuery })}
                options={options}
                query={draft.query}
              />
            </div>
          )}
        </div>
      )}

      <Stack
        aria-live="polite"
        data-layout="report-saved-view-form-actions"
        data-responsive-actions="form"
        horizontal={layoutMode !== "mobile"}
        styles={{ root: { marginTop: 18 } }}
        tokens={{ childrenGap: 8 }}
        wrap={layoutMode === "tablet"}
      >
        <PrimaryButton
          className={styles.primaryActionButton}
          disabled={isSaving || isStaleSharedScope}
          text={isSaving ? "Đang lưu..." : "Lưu bộ lọc"}
          type="submit"
        />
        <ModalSecondaryButton className={styles.secondaryModalButton} disabled={isSaving} onClick={onCancel} type="button">
          Hủy
        </ModalSecondaryButton>
      </Stack>
    </form>
  );
};

export default ReportSavedViewForm;

