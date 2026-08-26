import * as React from "react";
import styles from "../../styles/TemplatePreview.module.scss";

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
        <h3 className={styles.cardTitle}>3. Dữ liệu phản hồi dự kiến (tự động tạo)</h3>
        <p className={styles.cardSubtitle}>
          Dữ liệu JSON và tóm tắt phản hồi sẽ được lưu vào hệ thống khi người dùng gửi biểu mẫu.
        </p>
      </div>

      <div className={styles.responseSections}>
        <div className={styles.responsePart}>
          <span className={styles.partLabel}>Tóm tắt phục vụ báo cáo (ResponseSummary):</span>
          <div className={styles.summaryBox}>
            {responseSummary ? (
              responseSummary
            ) : (
              <em className={styles.emptyText}>Chưa có dữ liệu phản hồi (Vui lòng điền vào các trường bên dưới)...</em>
            )}
          </div>
        </div>

        <div className={styles.responsePart}>
          <span className={styles.partLabel}>Nội dung phản hồi định dạng JSON (ResponseJson):</span>
          <pre className={styles.jsonPre}>
            <code>{responseJson}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
