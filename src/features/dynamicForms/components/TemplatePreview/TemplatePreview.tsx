import * as React from "react";
import type { IEmailTemplatePreview } from "../../services/TemplatePreviewService";
import styles from "../DynamicForms.module.scss";

export interface ITemplatePreviewProps {
  title: string;
  preview?: IEmailTemplatePreview;
}

export const TemplatePreview: React.FC<ITemplatePreviewProps> = ({
  title,
  preview,
}) => (
  <section className={styles.preview} aria-live="polite">
    <h2>{title}</h2>
    {!preview && <p>Chọn Xem trước để hiển thị dữ liệu yêu cầu mẫu.</p>}
    {preview && (
      <>
        <h3>{preview.subject}</h3>
        <p>{preview.body}</p>
        {preview.findings.length > 0 && (
          <ul className={styles.findings}>
            {preview.findings.map((finding, index) => (
              <li key={`${finding}-${index}`}>{finding}</li>
            ))}
          </ul>
        )}
      </>
    )}
  </section>
);
