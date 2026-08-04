import { DefaultButton, Dropdown, PrimaryButton, Stack, TextField } from "@fluentui/react";
import * as React from "react";

import type { IReportSavedViewFormDraft } from "../../viewmodels/useReportSavedViewsVM";

export interface IReportSavedViewFormProps {
  readonly draft: IReportSavedViewFormDraft;
  readonly canShare: boolean;
  readonly sharedScopes: readonly string[];
  readonly isSaving: boolean;
  readonly layoutMode: ReportSavedViewLayoutMode;
  onCancel(): void;
  onChange(update: Partial<IReportSavedViewFormDraft>): void;
  onSave(): void;
}

export type ReportSavedViewLayoutMode = "mobile" | "tablet" | "desktop";

export const ReportSavedViewForm: React.FC<IReportSavedViewFormProps> = ({
  draft,
  canShare,
  sharedScopes,
  isSaving,
  layoutMode,
  onCancel,
  onChange,
  onSave,
}) => (
  <form
    aria-label="Lưu bộ lọc báo cáo"
    data-layout="report-saved-view-form"
    onSubmit={(event) => {
      event.preventDefault();
      if (!isSaving) onSave();
    }}
  >
    <TextField
      label="Tên bộ lọc"
      onChange={(_event, value) => onChange({ viewName: value || "" })}
      required
      value={draft.viewName}
    />
    {canShare && (
      <Dropdown
        label="Phạm vi chia sẻ"
        onChange={(_event, option) => onChange({ sharedScope: option ? String(option.key) : undefined })}
        options={sharedScopes.map((scope) => ({ key: scope, text: scope }))}
        placeholder="Chỉ phạm vi bạn được cấp"
        selectedKey={draft.sharedScope}
      />
    )}
    <Stack
      aria-live="polite"
      data-layout="report-saved-view-form-actions"
      data-responsive-actions="form"
      horizontal={layoutMode !== "mobile"}
      tokens={{ childrenGap: 8 }}
      wrap={layoutMode === "tablet"}
    >
      <PrimaryButton disabled={isSaving} text={isSaving ? "Đang lưu..." : "Lưu bộ lọc"} type="submit" />
      <DefaultButton disabled={isSaving} onClick={onCancel} text="Hủy" type="button" />
    </Stack>
  </form>
);

export default ReportSavedViewForm;
