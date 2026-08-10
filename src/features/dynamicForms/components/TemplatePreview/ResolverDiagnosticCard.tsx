import * as React from "react";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "./TemplatePreview.module.scss";

export interface IResolverDiagnostic {
  resolvedTemplateCode?: string;
  resolvedVersion?: number;
  resolvedName?: string;
  resolvedPriority?: number;
  matchedScopeType?: string;
  matchedScopeValueKey?: string;
  isDefaultFallback?: boolean;
  hasConflict?: boolean;
  resolutionError?: string;
  isDifferentFromCurrentDraft?: boolean;
}

export interface IResolverDiagnosticCardProps {
  currentDraftTemplate: IFormTemplateVersion;
  diagnostic: IResolverDiagnostic;
}

export const ResolverDiagnosticCard: React.FC<IResolverDiagnosticCardProps> = ({
  currentDraftTemplate,
  diagnostic,
}) => {
  const {
    resolvedTemplateCode,
    resolvedVersion,
    resolvedName,
    resolvedPriority,
    matchedScopeType = "N/A",
    matchedScopeValueKey,
    isDefaultFallback,
    hasConflict,
    resolutionError,
    isDifferentFromCurrentDraft,
  } = diagnostic;

  const resolverStatusText = hasConflict
    ? "Xung đột (Ambiguous)"
    : resolutionError
    ? "Không tìm thấy biểu mẫu Published phù hợp"
    : isDifferentFromCurrentDraft
    ? "Khớp biểu mẫu Published khác"
    : "Khớp chính xác biểu mẫu này";

  const statusStyleClass = hasConflict
    ? styles.statusError
    : resolutionError
    ? styles.statusWarning
    : isDifferentFromCurrentDraft
    ? styles.statusWarning
    : styles.statusSuccess;

  return (
    <div className={styles.diagnosticCard}>
      <div className={styles.cardHeader}>
        <h3 className={styles.cardTitle}>2. Kết quả Resolver</h3>
        <span className={`${styles.statusBadge} ${statusStyleClass}`}>
          {resolverStatusText}
        </span>
      </div>

      {(resolutionError || hasConflict || isDifferentFromCurrentDraft) && (
        <div className={styles.warningBanner} role="alert">
          <span className={styles.warningIcon}>⚠️</span>
          <div className={styles.warningContent}>
            <strong>Lưu ý về Runtime Resolver:</strong>{" "}
            {hasConflict
              ? `Phát hiện xung đột: Có nhiều biểu mẫu Published cùng mức ưu tiên cho thao tác '${currentDraftTemplate.action}'.`
              : resolutionError
              ? resolutionError
              : `Ticket mẫu khớp với biểu mẫu '${resolvedTemplateCode}' v${resolvedVersion} thay vì biểu mẫu nháp hiện tại.`}
            <br />
            <em>
              (Cấu trúc bên dưới đang render từ biểu mẫu nháp <strong>'{currentDraftTemplate.templateCode}' v{currentDraftTemplate.version}</strong> để bạn kiểm tra giao diện & quy tắc nhập liệu.)
            </em>
          </div>
        </div>
      )}

      <div className={styles.diagnosticSectionsSplit}>
        <div className={styles.diagSectionBox}>
          <span className={styles.boxTitle}>Biểu mẫu đang xem trước (Draft):</span>
          <div className={styles.boxContent}>
            <strong>{currentDraftTemplate.templateCode} v{currentDraftTemplate.version}</strong> ({currentDraftTemplate.name || "Bản nháp"})
            <br />
            <span className={styles.subText}>
              Trạng thái: <strong>{currentDraftTemplate.status}</strong> | Scope: {currentDraftTemplate.scope.type}
              {currentDraftTemplate.scope.valueKey ? ` (${currentDraftTemplate.scope.valueKey})` : ""}
            </span>
          </div>
        </div>

        <div className={styles.diagSectionBox}>
          <span className={styles.boxTitle}>Kết quả Runtime Resolver (Kịch bản thực tế):</span>
          <div className={styles.boxContent}>
            {hasConflict ? (
              <span className={styles.conflictText}>
                <strong>Biểu mẫu được chọn:</strong> Chưa xác định do xung đột (Ambiguous)
              </span>
            ) : resolvedTemplateCode ? (
              <span>
                <strong>Biểu mẫu được chọn:</strong> {resolvedTemplateCode} v{resolvedVersion} ({resolvedName || ""})
              </span>
            ) : (
              <span className={styles.errorText}>
                <strong>Biểu mẫu được chọn:</strong> Không tìm thấy biểu mẫu Published phù hợp
              </span>
            )}
            <br />
            <span className={styles.subText}>
              Scope khớp: <strong>{matchedScopeType}</strong>{matchedScopeValueKey ? ` (${matchedScopeValueKey})` : ""}
              {" | "}Priority: <strong>{resolvedPriority !== undefined ? resolvedPriority : "N/A"}</strong>
              {" | "}Default Fallback: <strong>{isDefaultFallback ? "Có" : "Không"}</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
