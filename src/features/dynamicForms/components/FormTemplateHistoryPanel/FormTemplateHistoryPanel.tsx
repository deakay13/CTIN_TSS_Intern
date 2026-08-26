import * as React from "react";
import { DefaultButton, Panel, PanelType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import type { IFormTemplateRevision, IFormTemplateVersion } from "../../models/formTemplate";
import { getFormTemplateVersionLabel, getTemplateStatusLabel } from "../frmUiLabels";
import styles from "../../styles/FormTemplateHistoryPanel.module.scss";

export interface IFormTemplateHistoryPanelProps {
  template?: IFormTemplateVersion;
  revisions: readonly IFormTemplateRevision[];
  isLoading: boolean;
  error?: string;
  onDismiss(): void;
  onRetry(): void;
}

const formatDateTime = (value: string): string => new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
}).format(new Date(value));

export const FormTemplateHistoryPanel: React.FC<IFormTemplateHistoryPanelProps> = ({
  template,
  revisions,
  isLoading,
  error,
  onDismiss,
  onRetry,
}) => (
  <Panel
    isOpen={!!template}
    type={PanelType.medium}
    headerText={template ? `Lịch sử ${template.templateCode}` : "Lịch sử biểu mẫu"}
    closeButtonAriaLabel="Đóng lịch sử biểu mẫu"
    onDismiss={onDismiss}
  >
    {isLoading ? (
      <PageState kind="loading" message="Đang tải lịch sử biểu mẫu..." />
    ) : error ? (
      <PageState
        kind="error"
        message={error}
        action={{ label: "Thử lại", onClick: onRetry }}
      />
    ) : revisions.length === 0 ? (
      <PageState kind="empty" message="Biểu mẫu chưa có lịch sử phiên bản." />
    ) : (
      <ol className={styles.timeline} aria-label="Các phiên bản">
        {revisions.map((revision) => (
          <li className={styles.revision} key={revision.versionId}>
            <div className={styles.heading}>
              <strong>{getFormTemplateVersionLabel(revision.template)} · Phiên bản kỹ thuật SharePoint {revision.revisionLabel}</strong>
              {revision.isCurrentVersion && <span className={styles.current}>Hiện tại</span>}
            </div>
            <div>{getTemplateStatusLabel(revision.template.status)}</div>
            <div className={styles.meta}>
              {revision.createdBy || "Không có thông tin người sửa"} · {formatDateTime(revision.created)}
            </div>
          </li>
        ))}
      </ol>
    )}
    <div className={styles.footer}>
      <DefaultButton text="Đóng" onClick={onDismiss} />
    </div>
  </Panel>
);
