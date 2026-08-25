import * as React from "react";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import {
  getFormActionLabel,
  getFormScopeLabel,
  getFormTemplateVersionLabel,
  getFormVersionLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";
import styles from "../../styles/TemplatePreview.module.scss";

export interface IResolverDiagnostic {
  resolvedTemplateCode?: string;
  resolvedVersion?: number;
  resolvedName?: string;
  resolvedPriority?: number;
  matchedScopeType?: IFormTemplateVersion["scope"]["type"];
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
    matchedScopeType,
    matchedScopeValueKey,
    isDefaultFallback,
    hasConflict,
    resolutionError,
    isDifferentFromCurrentDraft,
  } = diagnostic;

  const resolverStatusText = hasConflict
    ? "Xung đột lựa chọn"
    : resolutionError
    ? "Không tìm thấy biểu mẫu đã phát hành phù hợp"
    : isDifferentFromCurrentDraft
    ? "Khớp với biểu mẫu đã phát hành khác"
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
        <h3 className={styles.cardTitle}>2. Kết quả xác định biểu mẫu</h3>
        <span className={`${styles.statusBadge} ${statusStyleClass}`}>
          {resolverStatusText}
        </span>
      </div>

      {(resolutionError || hasConflict || isDifferentFromCurrentDraft) && (
        <div className={styles.warningBanner} role="alert">
          <div className={styles.warningContent}>
            <strong>Lưu ý về kết quả xác định biểu mẫu:</strong>{" "}
            {hasConflict
              ? `Phát hiện xung đột: Có nhiều biểu mẫu đã phát hành cùng mức ưu tiên cho giai đoạn '${getFormActionLabel(currentDraftTemplate.action)}'.`
              : resolutionError
              ? resolutionError
              : `Phiếu yêu cầu mẫu khớp với biểu mẫu '${resolvedTemplateCode}' ${getFormVersionLabel(resolvedVersion || 0)} thay vì biểu mẫu nháp hiện tại.`}
            <br />
            <em>
              (Cấu trúc bên dưới được hiển thị từ biểu mẫu nháp <strong>'{currentDraftTemplate.templateCode}' {getFormTemplateVersionLabel(currentDraftTemplate)}</strong> để kiểm tra giao diện và quy tắc nhập liệu.)
            </em>
          </div>
        </div>
      )}

      <div className={styles.diagnosticSectionsSplit}>
        <div className={styles.diagSectionBox}>
          <span className={styles.boxTitle}>Biểu mẫu đang xem trước:</span>
          <div className={styles.boxContent}>
            <strong>{currentDraftTemplate.templateCode} {getFormTemplateVersionLabel(currentDraftTemplate)}</strong> ({currentDraftTemplate.name || "Bản nháp"})
            <br />
            <span className={styles.subText}>
              Trạng thái: <strong>{getTemplateStatusLabel(currentDraftTemplate.status)}</strong> | Phạm vi: {getFormScopeLabel(currentDraftTemplate.scope.type)}
              {currentDraftTemplate.scope.valueKey ? ` (${currentDraftTemplate.scope.valueKey})` : ""}
            </span>
          </div>
        </div>

        <div className={styles.diagSectionBox}>
          <span className={styles.boxTitle}>Kết quả xác định biểu mẫu trong kịch bản thực tế:</span>
          <div className={styles.boxContent}>
            {hasConflict ? (
              <span className={styles.conflictText}>
                <strong>Biểu mẫu được chọn:</strong> Chưa xác định do xung đột
              </span>
            ) : resolvedTemplateCode ? (
              <span>
                <strong>Biểu mẫu được chọn:</strong> {resolvedTemplateCode} v{resolvedVersion} ({resolvedName || ""})
              </span>
            ) : (
              <span className={styles.errorText}>
                <strong>Biểu mẫu được chọn:</strong> Không tìm thấy biểu mẫu đã phát hành phù hợp
              </span>
            )}
            <br />
            <span className={styles.subText}>
              Phạm vi khớp: <strong>{matchedScopeType ? getFormScopeLabel(matchedScopeType) : "Không xác định"}</strong>{matchedScopeValueKey ? ` (${matchedScopeValueKey})` : ""}
              {" | "}Độ ưu tiên: <strong>{resolvedPriority !== undefined ? resolvedPriority : "Không xác định"}</strong>
              {" | "}Dùng biểu mẫu Mặc định: <strong>{isDefaultFallback ? "Có" : "Không"}</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
