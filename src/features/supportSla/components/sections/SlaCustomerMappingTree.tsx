import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { formatISODateToVietnamese } from "@core/helper";
import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type {
  ISlaProjectLinkProjection,
  SlaProjectLinkStatus,
} from "../../models/ISlaProjectMappingSynchronization";
import type { ISlaProjectOption } from "../../models/ISlaProjectCatalog";
import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import { slaSeverityLabel } from "../SlaUiLabels";
import { SlaMobileCardList, SlaStatusDotBadge, type SlaStatusDotTone } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

export interface ICustomerMappingGroup {
  key: string;
  customerId?: number;
  customerCode?: string;
  customerName: string;
  mappings: ISlaProjectSlaMapping[];
}

export interface ISlaCustomerMappingTreeProps {
  groups: readonly ICustomerMappingGroup[];
  expandedGroupKeys: ReadonlySet<string>;
  onToggleGroup: (groupKey: string) => void;
  canManageMapping: boolean;
  onEditMapping: (mapping: ISlaProjectSlaMapping) => void;
  policies: readonly ISlaPolicyAdministrationRecord[];
  projectById: Map<number, ISlaProjectOption>;
  projectionByMappingId: Map<number, ISlaProjectLinkProjection>;
  getEffectiveTo: (mapping: ISlaProjectSlaMapping) => string | undefined;
  isCompactViewport: boolean;
  isMobile: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  isFiltered?: boolean;
  scrollMode?: "page" | "contained";
}

const formatProjectName = (value: string): string => {
  const normalized = value.trim().toLocaleLowerCase("vi-VN");
  return normalized
    ? normalized.charAt(0).toLocaleUpperCase("vi-VN") + normalized.slice(1)
    : "";
};

const LINK_STATUS_LABELS: Record<SlaProjectLinkStatus, string> = {
  Active: "Còn hạn",
  Expired: "Hết hạn",
  NotStarted: "Chưa hiệu lực",
  OutsideProjectPeriod: "Ngoài thời hạn dự án",
  ConfigurationError: "Lỗi cấu hình",
};

const getLinkStatusTone = (status: SlaProjectLinkStatus): SlaStatusDotTone => {
  if (status === "Active") return "success";
  if (status === "OutsideProjectPeriod") return "warning";
  if (status === "Expired" || status === "ConfigurationError") return "danger";
  if (status === "NotStarted") return "info";
  return "neutral";
};

export const SlaCustomerMappingTree: React.FC<ISlaCustomerMappingTreeProps> = ({
  groups,
  expandedGroupKeys,
  onToggleGroup,
  canManageMapping,
  onEditMapping,
  policies,
  projectById,
  projectionByMappingId,
  getEffectiveTo,
  isCompactViewport,
  isMobile,
  emptyTitle = "Chưa có liên kết dự án",
  emptyDescription = "Tạo liên kết dự án và mức độ nghiêm trọng để hệ thống chọn SLA.",
  isFiltered = false,
  scrollMode = "page",
}) => {
  const statusTitle = React.useCallback(
    (projection: ISlaProjectLinkProjection | undefined): string => {
      if (!projection) return "Chưa xác định trạng thái liên kết";
      if (projection.issue && projection.status !== "OutsideProjectPeriod") {
        return `${LINK_STATUS_LABELS[projection.status]}: ${projection.issue}`;
      }
      const date = projection.effectiveTo
        ? ` đến ${formatISODateToVietnamese(projection.effectiveTo)}`
        : "";
      const timeZone = projection.timeZone ? ` · ${projection.timeZone}` : "";
      return `${LINK_STATUS_LABELS[projection.status]}${date}${timeZone}`;
    },
    [],
  );

  const policyById = React.useMemo(() => {
    const map = new Map<number, ISlaPolicyAdministrationRecord>();
    policies.forEach((policy) => map.set(policy.id, policy));
    return map;
  }, [policies]);

  if (groups.length === 0) {
    return (
      <div className={styles.treeEmptyWrap} data-scroll-mode={scrollMode}>
        <div style={{ color: "#0f172a", fontSize: "16px", fontWeight: 600, marginBottom: "4px" }}>
          {isFiltered ? "Không tìm thấy liên kết dự án" : emptyTitle}
        </div>
        <div style={{ color: "#64748b", fontSize: "13px" }}>
          {isFiltered
            ? "Không có liên kết dự án nào phù hợp với bộ lọc hoặc từ khóa tìm kiếm."
            : emptyDescription}
        </div>
      </div>
    );
  }

  if (isMobile) {
    return (
      <div className={styles.treeMobileAccordion} data-scroll-mode={scrollMode}>
        {groups.map((group) => {
          const isExpanded = expandedGroupKeys.has(group.key);
          return (
            <div className={styles.treeMobileGroup} key={group.key}>
              <button
                type="button"
                className={styles.treeMobileCustomerHeader}
                aria-expanded={isExpanded}
                aria-label={`Khách hàng ${group.customerName}, ${group.mappings.length} dự án liên kết`}
                onClick={() => onToggleGroup(group.key)}
              >
                <div className={styles.treeMobileCustomerHeaderLeft}>
                  <span className={styles.treeChevronBtn} aria-hidden="true" tabIndex={-1}>
                    <Icon iconName={isExpanded ? "ChevronDown" : "ChevronRight"} />
                  </span>
                  <Icon iconName="FolderHorizontal" className={styles.customerFolderIcon} />
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                    <span className={styles.customerName}>{group.customerName}</span>
                    <span className={styles.customerSub}>
                      {group.mappings.length} dự án liên kết
                    </span>
                  </div>
                </div>
              </button>

              {isExpanded && (
                <div className={styles.treeMobileCardsWrap}>
                  <SlaMobileCardList
                    cards={group.mappings.map((mapping) => {
                      const project = projectById.get(mapping.projectId);
                      const projection = projectionByMappingId.get(mapping.id);
                      const status = projection?.status || "ConfigurationError";
                      const title = statusTitle(projection);
                      const policy = policyById.get(mapping.slaDefinitionId);

                      return {
                        key: String(mapping.id),
                        title: formatProjectName(project?.name || "Chưa xác định tên dự án"),
                        status: (
                          <div aria-label={title} className={styles.cellStack} title={title}>
                            <SlaStatusDotBadge
                              label={LINK_STATUS_LABELS[status]}
                              tone={getLinkStatusTone(status)}
                            />
                            {projection?.issue && status !== "OutsideProjectPeriod" && (
                              <small>{projection.issue}</small>
                            )}
                          </div>
                        ),
                        footerActions: canManageMapping
                          ? [
                              {
                                key: "edit",
                                label: "Chỉnh sửa",
                                iconName: "Edit",
                                isPrimary: true,
                                onClick: () => onEditMapping(mapping),
                              },
                            ]
                          : undefined,
                        fields: [
                          { label: "Mức độ", value: slaSeverityLabel(mapping.severity) },
                          { label: "Áp dụng SLA", value: policy?.code || "Không tìm thấy SLA" },
                          { label: "Mức độ ưu tiên dự án", value: String(mapping.priority) },
                          { label: "Hiệu lực từ", value: formatISODateToVietnamese(mapping.effectiveFrom) },
                          { label: "Hiệu lực đến", value: formatISODateToVietnamese(getEffectiveTo(mapping)) || "Không giới hạn" },
                        ],
                        item: mapping,
                      };
                    })}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Desktop (>= 1025px) & Tablet (769px - 1024px compact)
  return (
    <div className={styles.treeTableWrapper} data-scroll-mode={scrollMode}>
      <table className={styles.treeTable} role="treegrid">
        <thead className={styles.treeTableHead}>
          <tr>
            <th style={{ width: isCompactViewport ? "38%" : "30%", minWidth: "240px" }}>
              Khách hàng / Dự án
            </th>
            <th style={{ width: isCompactViewport ? "100px" : "110px" }}>Mức độ sự cố</th>
            <th style={{ width: isCompactViewport ? "140px" : "160px" }}>Áp dụng SLA</th>
            {!isCompactViewport && <th style={{ width: "140px" }}>Mức độ ưu tiên</th>}
            {!isCompactViewport && <th style={{ width: "110px" }}>Hiệu lực từ</th>}
            {!isCompactViewport && <th style={{ width: "120px" }}>Hiệu lực đến</th>}
            <th style={{ width: isCompactViewport ? "110px" : "120px" }}>Trạng thái</th>
            <th className={styles.treeThActions} style={{ width: "64px" }}>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => {
            const isExpanded = expandedGroupKeys.has(group.key);
            return (
              <React.Fragment key={group.key}>
                <tr className={styles.treeCustomerRow} role="row" aria-expanded={isExpanded}>
                  <td className={styles.treeCustomerCell}>
                    <div className={styles.customerCellContent}>
                      <button
                        type="button"
                        className={styles.treeChevronBtn}
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? "Thu gọn" : "Mở rộng"} khách hàng ${group.customerName}`}
                        onClick={() => onToggleGroup(group.key)}
                      >
                        <Icon iconName={isExpanded ? "ChevronDown" : "ChevronRight"} />
                      </button>
                      <Icon iconName="FolderHorizontal" className={styles.customerFolderIcon} />
                      <button
                        type="button"
                        className={styles.customerTitleBtn}
                        onClick={() => onToggleGroup(group.key)}
                        tabIndex={-1}
                        aria-hidden="true"
                      >
                        <span className={styles.customerName}>{group.customerName}</span>
                        <span className={styles.customerSub}>
                          {group.mappings.length} dự án liên kết
                        </span>
                      </button>
                    </div>
                  </td>
                  <td className={styles.treeCell} />
                  <td className={styles.treeCell} />
                  {!isCompactViewport && (
                    <td className={styles.treeCell} />
                  )}
                  {!isCompactViewport && (
                    <td className={styles.treeCell} />
                  )}
                  {!isCompactViewport && (
                    <td className={styles.treeCell} />
                  )}
                  <td className={styles.treeCell} />
                  <td className={styles.treeCellActions} />
                </tr>

                {isExpanded &&
                  group.mappings.map((mapping, index) => {
                    const project = projectById.get(mapping.projectId);
                    const projection = projectionByMappingId.get(mapping.id);
                    const status = projection?.status || "ConfigurationError";
                    const title = statusTitle(projection);
                    const policy = policyById.get(mapping.slaDefinitionId);
                    const isLastChild = index === group.mappings.length - 1;

                    return (
                      <tr className={styles.treeProjectRow} key={mapping.id} role="row">
                        <td className={styles.treeCell}>
                          <div className={styles.projectTreeGuide}>
                            <span
                              className={styles.treeGuideLine}
                              data-last-child={isLastChild}
                              aria-hidden="true"
                            />
                            <Icon iconName="Page" className={styles.projectFileIcon} />
                            <div className={styles.projectTitleBox}>
                              <span className={styles.projectName}>
                                {formatProjectName(project?.name || "Chưa xác định tên dự án")}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className={styles.treeCell}>{slaSeverityLabel(mapping.severity)}</td>
                        <td className={styles.treeCell}>
                          {policy ? policy.code : "Không tìm thấy SLA"}
                        </td>
                        {!isCompactViewport && (
                          <td className={styles.treeCell}>{String(mapping.priority)}</td>
                        )}
                        {!isCompactViewport && (
                          <td className={styles.treeCell}>{formatISODateToVietnamese(mapping.effectiveFrom)}</td>
                        )}
                        {!isCompactViewport && (
                          <td className={styles.treeCell}>
                            {formatISODateToVietnamese(getEffectiveTo(mapping)) || "Không giới hạn"}
                          </td>
                        )}
                        <td className={styles.treeCell} style={{ textAlign: "center" }}>
                          <div className={styles.cellStack} style={{ justifyItems: "center", textAlign: "center" }}>
                            <span
                              aria-label={title}
                              className={styles.statusBadge}
                              data-status={status}
                              title={title}
                              style={{
                                width: "fit-content",
                                justifySelf: "center",
                                minHeight: "20px",
                                padding: "1px 8px",
                                fontSize: "10px",
                              }}
                            >
                              {LINK_STATUS_LABELS[status]}
                            </span>
                            {projection?.issue && status !== "OutsideProjectPeriod" && (
                              <small>{projection.issue}</small>
                            )}
                          </div>
                        </td>
                        <td className={styles.treeCellActions}>
                          {canManageMapping ? (
                            <SlaOverflowActions
                              ariaLabel={`Thao tác với liên kết ${mapping.projectId}`}
                              actions={[
                                {
                                  key: "edit",
                                  text: "Chỉnh sửa",
                                  iconName: "Edit",
                                  onClick: () => onEditMapping(mapping),
                                },
                              ]}
                            />
                          ) : (
                            <span title="Bạn chỉ có quyền xem" className={styles.emptyDash}>
                              Chỉ xem
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default SlaCustomerMappingTree;
