import * as React from "react";
import { Icon } from "@fluentui/react";
import { ActionButton } from "@core/ui/buttons";
import type {
  ITicketRoutingPresentation,
  ITicketRoutingCandidateViewModel,
} from "../../viewmodels/ticketRoutingRecommendationPresentation";
import styles from "../../styles/TicketRoutingRecommendation.module.scss";

export interface ITicketRoutingRecommendationProps {
  presentation: ITicketRoutingPresentation;
  onRetryRouting?(): void;
}

export const TicketRoutingRecommendation: React.FC<ITicketRoutingRecommendationProps> = ({
  presentation,
  onRetryRouting,
}) => {
  const formatCandidateTitle = (candidate: ITicketRoutingCandidateViewModel): string => {
    if (candidate.teamName && candidate.teamCode) {
      return `${candidate.teamName} (${candidate.teamCode})`;
    }
    return candidate.teamName || candidate.teamCode || "";
  };

  const renderStatusBadge = (): React.ReactNode => {
    switch (presentation.state) {
      case "loading":
        return (
          <div className={styles.statusLoading} role="status">
            <Icon iconName="Sync" className={styles.statusLoadingIcon} aria-hidden="true" />
            <span>{presentation.statusBadgeText}</span>
          </div>
        );
      case "suggested":
        return (
          <div className={styles.teamBadge}>
            <Icon iconName="People" aria-hidden="true" />
            <span>{presentation.statusBadgeText}</span>
          </div>
        );
      case "manual":
      case "conflict":
      case "no-match":
      case "missing-connection":
        return (
          <div className={styles.statusWarningBadge}>
            <Icon iconName="Warning" aria-hidden="true" />
            <span>{presentation.statusBadgeText}</span>
          </div>
        );
      case "error":
        return (
          <div className={styles.statusErrorBadge} role="alert">
            <Icon iconName="ErrorBadge" aria-hidden="true" />
            <span>{presentation.statusBadgeText}</span>
          </div>
        );
      case "out-of-scope":
      case "missing-input":
      default:
        return (
          <div className={styles.statusNeutralBadge}>
            <Icon iconName="Info" aria-hidden="true" />
            <span>{presentation.statusBadgeText}</span>
          </div>
        );
    }
  };

  return (
    <div className={styles.container} aria-label={presentation.title}>
      <span className={styles.itemLabel}>{presentation.title}</span>

      {renderStatusBadge()}

      <p className={styles.explanationText}>{presentation.explanation}</p>

      {presentation.canRetry && onRetryRouting && (
        <div className={styles.retryRow}>
          <ActionButton
            iconName="Refresh"
            label="Thử lại gợi ý"
            onClick={onRetryRouting}
            variant="ghost"
          />
        </div>
      )}

      {presentation.preliminaryNotice && (
        <div className={styles.preliminaryNotice}>
          <Icon iconName="Info" className={styles.preliminaryNoticeIcon} aria-hidden="true" />
          <span>{presentation.preliminaryNotice}</span>
        </div>
      )}

      {presentation.hasDisclosure && presentation.candidates.length > 0 && (
        <details className={styles.disclosure}>
          <summary className={styles.disclosureSummary}>
            <Icon iconName="ChevronRight" className={styles.disclosureChevron} aria-hidden="true" />
            <span>Xem cách hệ thống chọn nhóm</span>
          </summary>
          <div className={styles.disclosureBody}>
            <div className={styles.priorityNote}>
              <Icon iconName="Info" className={styles.priorityNoteIcon} aria-hidden="true" />
              <span>
                Số ưu tiên nhỏ hơn được xét trước; điểm là tham khảo và không quyết định thứ hạng độc lập.
              </span>
            </div>
            <div className={styles.candidateList}>
              {presentation.candidates.map((candidate) => {
                const itemKey = candidate.teamCode
                  ? `${candidate.teamCode}-${candidate.teamId}`
                  : `team-${candidate.teamId}`;
                const cardClass = candidate.isRecommended
                  ? styles.candidateCardRecommended
                  : styles.candidateCard;

                return (
                  <div key={itemKey} className={cardClass}>
                    <div className={styles.candidateTitleRow}>
                      <div className={styles.candidateNameGroup}>
                        <strong className={styles.candidateName}>
                          {formatCandidateTitle(candidate)}
                        </strong>
                        {candidate.isRecommended && (
                          <span className={styles.recommendedBadge} data-testid="recommended-marker">
                            Đề xuất
                          </span>
                        )}
                      </div>
                      <div className={styles.candidateMeta}>
                        <span className={styles.priorityTag}>
                          Ưu tiên: <strong>{candidate.highestPriority}</strong>
                        </span>
                        <span className={styles.scoreTag}>
                          Điểm tham khảo: <strong>{candidate.totalScore}</strong>
                        </span>
                      </div>
                    </div>
                    {candidate.matchReasons.length > 0 && (
                      <div className={styles.matchReasonContainer}>
                        {candidate.matchReasons.map((reason) => (
                          <span key={reason} className={styles.matchReasonTag}>
                            <Icon iconName="CheckMark" className={styles.matchReasonIcon} aria-hidden="true" />
                            <span>{reason}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </details>
      )}
    </div>
  );
};
