import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { ActivityType } from "../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import type { WorklogScope } from "../../services/WorklogService";
import { SCOPE_OPTIONS } from "../../config/constants";
import styles from "./WorklogFilterModal.module.scss";

const ACTIVITY_TYPES: ActivityType[] = ["Project", "Learning", "Seminar", "Other"];

interface IWorklogFilterModalProps {
  isOpen: boolean;
  onDismiss: () => void;
  filterTypes: ActivityType[];
  filterRiskOnly: boolean;
  viewScope: WorklogScope;
  canViewDepartment: boolean;
  canViewCenter: boolean;
  onApply: (types: ActivityType[], riskOnly: boolean, scope: WorklogScope) => void;
}

const WorklogFilterModal: React.FC<IWorklogFilterModalProps> = ({
  isOpen,
  onDismiss,
  filterTypes,
  filterRiskOnly,
  viewScope,
  canViewDepartment,
  canViewCenter,
  onApply,
}) => {
  const [localTypes, setLocalTypes] = React.useState<ActivityType[]>(filterTypes);
  const [localRiskOnly, setLocalRiskOnly] = React.useState(filterRiskOnly);
  const [localScope, setLocalScope] = React.useState<WorklogScope>(viewScope);

  // Sync khi mở lại
  React.useEffect(() => {
    if (isOpen) {
      setLocalTypes(filterTypes);
      setLocalRiskOnly(filterRiskOnly);
      setLocalScope(viewScope);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleType = (type: ActivityType): void => {
    setLocalTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  };

  const handleReset = (): void => {
    setLocalTypes([]);
    setLocalRiskOnly(false);
    setLocalScope(viewScope);
  };

  const handleApply = (): void => {
    onApply(localTypes, localRiskOnly, localScope);
    onDismiss();
  };

  const activeCount = localTypes.length + (localRiskOnly ? 1 : 0);
  const showScopeSection = canViewDepartment || canViewCenter;

  const availableScopes = SCOPE_OPTIONS.filter((opt) => {
    if (opt.value === "department") return canViewDepartment;
    if (opt.value === "center") return canViewCenter;
    return true;
  });

  return (
    <div className={styles.overlay} onClick={onDismiss}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <Icon iconName="Filter" className={styles.headerIcon} />
            <span>Bộ lọc nâng cao</span>
            {activeCount > 0 && (
              <span className={styles.activeBadge}>{activeCount}</span>
            )}
          </div>
          <button type="button" className={styles.closeBtn} onClick={onDismiss}>
            <Icon iconName="Cancel" />
          </button>
        </div>

        <div className={styles.body}>
          {/* Loại hoạt động */}
          <div className={styles.section}>
            <div className={styles.sectionLabel}>Loại hoạt động</div>
            <div className={styles.chipRow}>
              {ACTIVITY_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  className={`${styles.chip} ${localTypes.includes(type) ? styles.chipActive : ""}`}
                  onClick={() => toggleType(type)}
                >
                  {localTypes.includes(type) && (
                    <Icon iconName="CheckMark" className={styles.chipCheck} />
                  )}
                  {ACTIVITY_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>

          {/* Trạng thái */}
          <div className={styles.section}>
            <div className={styles.sectionLabel}>Trạng thái</div>
            <button
              type="button"
              className={`${styles.toggleRow} ${localRiskOnly ? styles.toggleActive : ""}`}
              onClick={() => setLocalRiskOnly((v) => !v)}
            >
              <div className={styles.toggleInfo}>
                <Icon
                  iconName="Warning"
                  className={`${styles.toggleIcon} ${localRiskOnly ? styles.toggleIconActive : ""}`}
                />
                <span>Chỉ hiển thị có rủi ro</span>
              </div>
              <div className={`${styles.toggle} ${localRiskOnly ? styles.toggleOn : ""}`}>
                <div className={styles.toggleKnob} />
              </div>
            </button>
          </div>

          {/* Phạm vi xem — chỉ Manager */}
          {showScopeSection && (
            <div className={styles.section}>
              <div className={styles.sectionLabel}>Phạm vi xem</div>
              <div className={styles.scopeRow}>
                <button
                  type="button"
                  className={`${styles.scopeBtn} ${localScope === "own" ? styles.scopeActive : ""}`}
                  onClick={() => setLocalScope("own")}
                >
                  Của tôi
                </button>
                {availableScopes.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`${styles.scopeBtn} ${localScope === opt.value ? styles.scopeActive : ""}`}
                    onClick={() => setLocalScope(opt.value as WorklogScope)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={styles.footer}>
          <button type="button" className={styles.resetBtn} onClick={handleReset}>
            Đặt lại
          </button>
          <button type="button" className={styles.applyBtn} onClick={handleApply}>
            Áp dụng
            {activeCount > 0 && ` (${activeCount})`}
          </button>
        </div>
      </div>
    </div>
  );
};

export default WorklogFilterModal;
