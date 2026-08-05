import * as React from "react";
import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketAdmRoutingCardProps {
  recommendedTeamCode: string;
  recommendedTeamName: string;
  selectedTeamCode: string;
  availableTeams: readonly { value: string; label: string }[];
  routingOverrideReason?: string;
  disabled?: boolean;
  error?: string;
  onChange(field: "selectedTeamCode" | "routingOverrideReason", value: string): void;
}

export const TicketAdmRoutingCard: React.FC<ITicketAdmRoutingCardProps> = ({
  recommendedTeamCode,
  recommendedTeamName,
  selectedTeamCode,
  availableTeams,
  routingOverrideReason = "",
  disabled = false,
  error,
  onChange,
}) => {
  const isDifferentFromAdm = Boolean(
    selectedTeamCode &&
    recommendedTeamCode &&
    selectedTeamCode.toLowerCase() !== recommendedTeamCode.toLowerCase(),
  );

  return (
    <div className={styles.triageStepCard}>
      <h5>4. Đề xuất định tuyến</h5>

      {recommendedTeamCode && (
        <div className={styles.admRecommendationBox}>
          <div className={styles.recommendHeader}>
            <span>Nhóm ADM đề xuất:</span>
            <strong>{recommendedTeamName || recommendedTeamCode}</strong>
          </div>
          <ul className={styles.recommendCriteria}>
            <li>Phù hợp Lĩnh vực Công nghệ</li>
            <li>Phù hợp Phạm vi Dự án</li>
            <li>Phù hợp Khu vực Hỗ trợ</li>
          </ul>
        </div>
      )}

      <DropdownField
        disabled={disabled}
        error={error}
        label="Nhóm dự kiến"
        onChange={(val) => onChange("selectedTeamCode", val || "")}
        options={[...availableTeams]}
        placeholder={availableTeams.length > 0 ? "Chọn nhóm hỗ trợ dự kiến..." : "Đang nạp nhóm hỗ trợ từ SharePoint/ADM..."}
        required
        searchable
        value={selectedTeamCode}
      />

      {isDifferentFromAdm && (
        <div className={styles.overrideNoticeBox}>
          <InlineAlert
            type="warning"
            message="Bạn đang chọn nhóm xử lý khác với đề xuất định tuyến tự động của ADM."
          />
          <div className={styles.fieldBlock}>
            <label className={styles.fieldLabel}>Lý do thay đổi nhóm <b aria-hidden="true">*</b></label>
            <input
              className={`${styles.textInput} ${!routingOverrideReason.trim() ? styles.hasError : ""}`}
              disabled={disabled}
              onChange={(e) => onChange("routingOverrideReason", e.target.value)}
              placeholder="Nhập chi tiết lý do không chọn nhóm đề xuất của ADM..."
              type="text"
              value={routingOverrideReason}
            />
          </div>
        </div>
      )}
    </div>
  );
};
