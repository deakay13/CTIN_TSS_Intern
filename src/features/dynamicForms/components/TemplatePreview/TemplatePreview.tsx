import * as React from "react";
import { Icon } from "@fluentui/react";
import type { IEmailTemplatePreview } from "../../services/TemplatePreviewService";
import styles from "../../styles/TemplatePreview.module.scss";

export interface ITemplatePreviewProps {
  title: string;
  preview?: IEmailTemplatePreview;
  focusOnBlockingFindings?: boolean;
}

export const TemplatePreview: React.FC<ITemplatePreviewProps> = ({
  title,
  preview,
  focusOnBlockingFindings,
}) => {
  const previewRef = React.useRef<HTMLElement | null>(null);
  const blockingFindings =
    preview?.findings.filter((finding) => finding.severity === "blocking") || [];
  const warningFindings =
    preview?.findings.filter((finding) => finding.severity === "warning") || [];

  React.useEffect(() => {
    if (focusOnBlockingFindings && blockingFindings.length > 0) {
      previewRef.current?.focus();
    }
  }, [blockingFindings.length, focusOnBlockingFindings, preview]);

  const hasContent = !!preview && (!!preview.subject.trim() || !!preview.body.trim());
  const isValid = hasContent && blockingFindings.length === 0 && warningFindings.length === 0;

  return (
    <section
      ref={previewRef}
      className={styles.previewCard}
      aria-labelledby="frm-email-preview-title"
      aria-live="polite"
      tabIndex={focusOnBlockingFindings && blockingFindings.length > 0 ? -1 : undefined}
    >
      <h2 className={styles.previewHeading} id="frm-email-preview-title">{title}</h2>
      {!preview && (
        <p className={styles.previewEmptyNotice}>
          Chọn dữ liệu mẫu và bấm "Xem trước" để hiển thị nội dung email.
        </p>
      )}
      {preview && (
        <>
          <div className={styles.emailEnvelope}>
            <div className={styles.envelopeHeader}>
              <div className={styles.previewMessagePart}>
                <span className={styles.previewMessageLabel}>Tiêu đề</span>
                <p className={styles.previewSubject}>{preview.subject}</p>
              </div>
            </div>
            <div className={styles.envelopeBody}>
              <div className={styles.previewMessagePart}>
                <span className={styles.previewMessageLabel}>Nội dung</span>
                <p className={styles.previewBody}>{preview.body}</p>
              </div>
            </div>
          </div>

          {isValid && (
            <div className={styles.validationSuccess} role="status">
              <Icon iconName="CheckMark" />
              <span>Nội dung email hợp lệ, tất cả biến đã khớp dữ liệu thực tế.</span>
            </div>
          )}

          {blockingFindings.length > 0 && (
            <div className={styles.blockingFindings} role="alert">
              <h3>Cần xử lý trước khi phát hành</h3>
              <ul>
                {blockingFindings.map((finding, index) => (
                  <li key={`${finding.code}-${index}`}>{finding.message}</li>
                ))}
              </ul>
            </div>
          )}
          {warningFindings.length > 0 && (
            <div className={styles.warningFindings} role="status">
              <h3>Cảnh báo xem trước</h3>
              <ul>
                {warningFindings.map((finding, index) => (
                  <li key={`${finding.code}-${index}`}>{finding.message}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
};
