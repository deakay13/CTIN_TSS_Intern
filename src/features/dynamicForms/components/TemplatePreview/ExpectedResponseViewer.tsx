import * as React from "react";
import styles from "./TemplatePreview.module.scss";

export interface IExpectedResponseViewerProps {
  responseJson: string;
  responseSummary: string;
}

export const ExpectedResponseViewer: React.FC<IExpectedResponseViewerProps> = ({
  responseJson,
  responseSummary,
}) => {
  return (
    <div className={styles.expectedResponseCard}>
      <div className={styles.cardHeader}>
        <h3 className={styles.cardTitle}>3. Dữ liệu Response dự kiến (Tự động tạo)</h3>
        <p className={styles.cardSubtitle}>
          Dữ liệu JSON payload và tóm tắt phản hồi sẽ được lưu vào hệ thống khi người dùng gửi form.
        </p>
      </div>

      <div className={styles.responseSections}>
        <div className={styles.responsePart}>
          <span className={styles.partLabel}>ResponseSummary (Tóm tắt phục vụ báo cáo):</span>
          <div className={styles.summaryBox}>
            {responseSummary ? (
              responseSummary
            ) : (
              <em className={styles.emptyText}>Chưa có dữ liệu phản hồi (Vui lòng điền vào các trường bên dưới)...</em>
            )}
          </div>
        </div>

        <div className={styles.responsePart}>
          <span className={styles.partLabel}>ResponseJson (Payload định dạng JSON):</span>
          <pre className={styles.jsonPre}>
            <code>{responseJson}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
