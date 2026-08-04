import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog, DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { SidePanel } from "@core/ui/SidePanel";
import type { TicketStatus } from "@features/supportCore";
import { getAllowedTicketTransitions } from "@features/tickets";

import type { ITicket } from "../../models/ITicket";
import type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageOption,
  ITicketTriageSelection,
} from "../../models/ITicketTriage";
import styles from "./TicketActionPanel.module.scss";

export type TicketActionType = "menu" | "triage" | "assign" | "status" | "resolve" | "close";

export interface ITicketActionPanelProps {
  isOpen: boolean;
  onClose(): void;
  ticket?: ITicket;
  initialAction?: TicketActionType;
  triageOptions?: readonly ITicketTriageOption[];
  categoryOptions?: readonly ITicketCategoryOption[];
  assetOptions?: readonly ITicketAssetOption[];
  onTriage?(ticketId: number, selection: ITicketTriageSelection): Promise<void> | void;
  onAssign?(ticketId: number, assigneeEmail: string): Promise<void> | void;
  onChangeStatus?(ticketId: number, status: TicketStatus): Promise<void> | void;
  onResolve?(ticketId: number, resolutionSummary: string): Promise<void> | void;
  onCloseTicket?(ticketId: number, closureEvidence: string): Promise<void> | void;
  onNavigateToDetail?(ticketId: number): void;
}

const hasText = (val?: string): boolean => Boolean(val && val.trim().length > 0);

export const TicketActionPanel: React.FC<ITicketActionPanelProps> = ({
  isOpen,
  onClose,
  ticket,
  initialAction = "menu",
  triageOptions = [],
  categoryOptions = [],
  assetOptions = [],
  onTriage,
  onAssign,
  onChangeStatus,
  onResolve,
  onCloseTicket,
  onNavigateToDetail,
}) => {
  const [activeAction, setActiveAction] = React.useState<TicketActionType>(initialAction);
  const [isExecuting, setIsExecuting] = React.useState(false);
  const [errorAlert, setErrorAlert] = React.useState<string | undefined>();
  const [successAlert, setSuccessAlert] = React.useState<string | undefined>();

  // Form states
  const [triageOptionKey, setTriageOptionKey] = React.useState(triageOptions[0]?.key || "");
  const [categoryId, setCategoryId] = React.useState<number | undefined>();
  const [assetId, setAssetId] = React.useState<number | undefined>();

  const [assigneeEmail, setAssigneeEmail] = React.useState(ticket?.assigneeEmail || "");
  const availableStatuses = React.useMemo(() => ticket ? getAllowedTicketTransitions(ticket.status) : [], [ticket?.status]);
  const [nextStatus, setNextStatus] = React.useState<TicketStatus | undefined>(availableStatuses[0]);
  const [resolutionSummary, setResolutionSummary] = React.useState(ticket?.resolutionSummary || "");
  const [closureEvidence, setClosureEvidence] = React.useState(ticket?.closureEvidence || "");
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = React.useState(false);

  React.useEffect(() => {
    if (isOpen && ticket) {
      setActiveAction(initialAction || "menu");
      setErrorAlert(undefined);
      setSuccessAlert(undefined);
      setAssigneeEmail(ticket.assigneeEmail || "");
      setResolutionSummary(ticket.resolutionSummary || "");
      setClosureEvidence(ticket.closureEvidence || "");
      setNextStatus(availableStatuses[0]);
    }
  }, [isOpen, ticket, availableStatuses, initialAction]);

  if (!ticket) return null;

  const selectedTriageOption = triageOptions.find((option) => option.key === triageOptionKey);
  const availableAssets = assetOptions.filter((asset) => asset.supportProjectId === selectedTriageOption?.supportProjectId);

  const runAction = async (task: () => Promise<void> | void, actionName: string) => {
    setIsExecuting(true);
    setErrorAlert(undefined);
    setSuccessAlert(undefined);
    try {
      await task();
      setSuccessAlert(`Đã thực hiện thành công thao tác ${actionName}!`);
      setTimeout(() => {
        setIsExecuting(false);
        onClose();
      }, 800);
    } catch (err) {
      setIsExecuting(false);
      setErrorAlert(err instanceof Error ? err.message : "Thao tác không thành công.");
    }
  };

  const getRequesterText = () => {
    if (ticket.requesterName && ticket.requesterEmail) return `${ticket.requesterName} (${ticket.requesterEmail})`;
    return ticket.requesterEmail || ticket.requesterName || "Chưa xác định";
  };

  const getProjectText = () => {
    if (ticket.projectSnapshot?.name) return ticket.projectSnapshot.name;
    if (ticket.supportProjectId) return `Dự án #${ticket.supportProjectId}`;
    return "Chưa xác định";
  };

  const getActionTitle = () => {
    switch (activeAction) {
      case "triage": return `Phân loại ${ticket.ticketNumber}`;
      case "assign": return `Phân công ${ticket.ticketNumber}`;
      case "status": return `Đổi trạng thái ${ticket.ticketNumber}`;
      case "resolve": return `Hoàn tất ${ticket.ticketNumber}`;
      case "close": return `Đóng phiếu ${ticket.ticketNumber}`;
      default: return `Thao tác ${ticket.ticketNumber}`;
    }
  };

  return (
    <SidePanel
      headerIcon="EditStyle"
      isOpen={isOpen}
      onClose={onClose}
      title={getActionTitle()}
      width="narrow"
      footer={(
        <div className={styles.footerActions}>
          {onNavigateToDetail && (
            <ActionButton
              iconName="NavigateExternalInline"
              label="Mở trang chi tiết đầy đủ"
              onClick={() => {
                onClose();
                onNavigateToDetail(ticket.id);
              }}
              variant="full"
            />
          )}
          <ActionButton iconName="Cancel" label="Đóng" onClick={onClose} variant="ghost" />
        </div>
      )}
    >
      <div className={styles.headerInfo}>
        <div className={styles.ticketMeta}>
          <h3>{ticket.ticketNumber}</h3>
          <span>Trạng thái: <strong>{ticket.status}</strong></span>
        </div>
        {ticket.summary && <p className={styles.ticketSubject}>{ticket.summary}</p>}
        <dl className={styles.gridInfo}>
          <div><dt>Người yêu cầu:</dt><dd>{getRequesterText()}</dd></div>
          <div><dt>Dự án:</dt><dd>{getProjectText()}</dd></div>
          <div><dt>Người xử lý:</dt><dd>{ticket.assigneeEmail || "Chưa gán"}</dd></div>
          <div><dt>Severity:</dt><dd>{ticket.severity || (ticket.severityId ? `Mức ${ticket.severityId}` : "Chưa phân loại")}</dd></div>
        </dl>
      </div>

      {errorAlert && <InlineAlert type="error" message={errorAlert} />}
      {successAlert && <InlineAlert type="success" message={successAlert} />}

      {activeAction === "menu" ? (
        <>
          <h4 className={styles.sectionTitle}>
            <Icon iconName="ViewAll" /> Chọn thao tác muốn thực hiện:
          </h4>
          <div className={styles.actionGrid}>
            <button className={styles.actionCard} type="button" onClick={() => setActiveAction("triage")}>
              <div className={styles.actionIcon}><Icon iconName="Tag" /></div>
              <div className={styles.actionContent}>
                <strong>Phân loại Ticket (Triage)</strong>
                <span>Xác định Mức độ sự cố (Severity), Danh mục & Tài sản</span>
              </div>
              <Icon iconName="ChevronRight" className={styles.arrowIcon} />
            </button>

            <button className={styles.actionCard} type="button" onClick={() => setActiveAction("assign")}>
              <div className={styles.actionIcon}><Icon iconName="Contact" /></div>
              <div className={styles.actionContent}>
                <strong>Phân công chuyên viên</strong>
                <span>Gán email chuyên viên chịu trách nhiệm chính</span>
              </div>
              <Icon iconName="ChevronRight" className={styles.arrowIcon} />
            </button>

            {availableStatuses.length > 0 && (
              <button className={styles.actionCard} type="button" onClick={() => setActiveAction("status")}>
                <div className={styles.actionIcon}><Icon iconName="Sync" /></div>
                <div className={styles.actionContent}>
                  <strong>Chuyển trạng thái</strong>
                  <span>Chuyển quy trình xử lý sang trạng thái tiếp theo</span>
                </div>
                <Icon iconName="ChevronRight" className={styles.arrowIcon} />
              </button>
            )}

            <button className={styles.actionCard} type="button" onClick={() => setActiveAction("resolve")}>
              <div className={styles.actionIcon}><Icon iconName="Completed" /></div>
              <div className={styles.actionContent}>
                <strong>Hoàn tất xử lý</strong>
                <span>Nhập tóm tắt kết quả xử lý kỹ thuật</span>
              </div>
              <Icon iconName="ChevronRight" className={styles.arrowIcon} />
            </button>

            <button className={styles.actionCard} type="button" onClick={() => setActiveAction("close")}>
              <div className={styles.actionIcon}><Icon iconName="Lock" /></div>
              <div className={styles.actionContent}>
                <strong>Đóng phiếu yêu cầu</strong>
                <span>Nhập bằng chứng nghiệm thu và hoàn tất đóng phiếu</span>
              </div>
              <Icon iconName="ChevronRight" className={styles.arrowIcon} />
            </button>

            {onNavigateToDetail && (
              <button
                className={styles.actionCard}
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToDetail(ticket.id);
                }}
              >
                <div className={styles.actionIcon}><Icon iconName="NavigateExternalInline" /></div>
                <div className={styles.actionContent}>
                  <strong>Xem toàn bộ chi tiết Ticket</strong>
                  <span>Mở trang chi tiết tổng quát, lịch sử Timeline và SLA</span>
                </div>
                <Icon iconName="ChevronRight" className={styles.arrowIcon} />
              </button>
            )}
          </div>
        </>
      ) : (
        <div>
          <button className={styles.backButton} type="button" onClick={() => setActiveAction("menu")}>
            <Icon iconName="Back" /> Quay lại danh sách thao tác
          </button>

          {activeAction === "triage" && (
            <div className={styles.formBox}>
              <h4>🏷️ Phân loại Ticket</h4>
              {triageOptions.length === 0 ? (
                <InlineAlert type="warning" message="Chưa có SLA policy đang hiệu lực để phân loại Ticket." />
              ) : (
                <>
                  <DropdownField
                    disabled={isExecuting}
                    label="Dự án và mức độ xử lý"
                    onChange={setTriageOptionKey}
                    options={triageOptions.map((opt) => ({ key: opt.key, value: opt.key, label: opt.label }))}
                    required
                    value={triageOptionKey}
                  />
                  <DropdownField
                    disabled={isExecuting || categoryOptions.length === 0}
                    label="Danh mục hỗ trợ"
                    onChange={(val) => setCategoryId(val ? Number(val) : undefined)}
                    options={categoryOptions.map((cat) => ({ value: String(cat.id), label: cat.label }))}
                    placeholder="Chọn danh mục hỗ trợ"
                    required
                    value={categoryId === undefined ? "" : String(categoryId)}
                  />
                  {availableAssets.length > 0 && (
                    <DropdownField
                      disabled={isExecuting}
                      label="Tài sản liên quan"
                      onChange={(val) => setAssetId(val ? Number(val) : undefined)}
                      options={[{ value: "", label: "Không gắn tài sản" }, ...availableAssets.map((ast) => ({ value: String(ast.id), label: ast.label }))]}
                      value={assetId === undefined ? "" : String(assetId)}
                    />
                  )}
                  <ActionButton
                    disabled={isExecuting || !selectedTriageOption || categoryId === undefined}
                    iconName="Tag"
                    label={isExecuting ? "Đang xử lý..." : "Xác nhận Phân loại"}
                    onClick={() => {
                      if (onTriage && selectedTriageOption && categoryId !== undefined) {
                        void runAction(() => onTriage(ticket.id, {
                          severityId: selectedTriageOption.severityId,
                          severity: selectedTriageOption.severity,
                          supportProjectId: selectedTriageOption.supportProjectId,
                          categoryId,
                          assetId,
                        }), "Phân loại");
                      }
                    }}
                    variant="full"
                  />
                </>
              )}
            </div>
          )}

          {activeAction === "assign" && (
            <div className={styles.formBox}>
              <h4>👤 Phân công chuyên viên</h4>
              <label className={styles.field}>
                <span>Email người xử lý</span>
                <input
                  aria-label="Email người xử lý"
                  disabled={isExecuting}
                  onChange={(e) => setAssigneeEmail(e.target.value)}
                  type="email"
                  value={assigneeEmail}
                />
              </label>
              <ActionButton
                disabled={isExecuting || !hasText(assigneeEmail)}
                iconName="Contact"
                label={isExecuting ? "Đang xử lý..." : "Xác nhận Gán người xử lý"}
                onClick={() => {
                  if (onAssign) {
                    void runAction(() => onAssign(ticket.id, assigneeEmail.trim()), "Phân công");
                  }
                }}
                variant="full"
              />
            </div>
          )}

          {activeAction === "status" && (
            <div className={styles.formBox}>
              <h4>🔄 Cập nhật trạng thái</h4>
              <DropdownField
                disabled={isExecuting}
                label="Trạng thái tiếp theo"
                onChange={(val) => setNextStatus(val as TicketStatus)}
                options={availableStatuses.map((st) => ({ value: st, label: st }))}
                value={nextStatus || ""}
              />
              <ActionButton
                disabled={isExecuting || !nextStatus}
                iconName="Sync"
                label={isExecuting ? "Đang xử lý..." : "Xác nhận Đổi trạng thái"}
                onClick={() => {
                  if (onChangeStatus && nextStatus) {
                    void runAction(() => onChangeStatus(ticket.id, nextStatus), "Cập nhật trạng thái");
                  }
                }}
                variant="full"
              />
            </div>
          )}

          {activeAction === "resolve" && (
            <div className={styles.formBox}>
              <h4>✅ Hoàn tất xử lý</h4>
              <label className={styles.field}>
                <span>Tóm tắt xử lý</span>
                <textarea
                  aria-label="Tóm tắt xử lý"
                  disabled={isExecuting}
                  onChange={(e) => setResolutionSummary(e.target.value)}
                  value={resolutionSummary}
                />
              </label>
              <ActionButton
                disabled={isExecuting || !hasText(resolutionSummary)}
                iconName="Completed"
                label={isExecuting ? "Đang xử lý..." : "Hoàn tất xử lý"}
                onClick={() => {
                  if (onResolve) {
                    void runAction(() => onResolve(ticket.id, resolutionSummary.trim()), "Hoàn tất xử lý");
                  }
                }}
                variant="full"
              />
            </div>
          )}

          {activeAction === "close" && (
            <div className={styles.formBox}>
              <h4>🔒 Đóng phiếu yêu cầu</h4>
              <label className={styles.field}>
                <span>Bằng chứng đóng yêu cầu</span>
                <textarea
                  aria-label="Bằng chứng đóng yêu cầu"
                  disabled={isExecuting}
                  onChange={(e) => setClosureEvidence(e.target.value)}
                  value={closureEvidence}
                />
              </label>
              <ActionButton
                disabled={isExecuting || !hasText(closureEvidence)}
                iconName="Lock"
                label={isExecuting ? "Đang xử lý..." : "Đóng Ticket"}
                onClick={() => setIsCloseConfirmOpen(true)}
                variant="full"
              />
            </div>
          )}
        </div>
      )}

      {isCloseConfirmOpen && (
        <ConfirmDialog
          cancelLabel="Hủy"
          confirmDisabled={isExecuting || !hasText(closureEvidence)}
          confirmLabel="Xác nhận Đóng Ticket"
          onCancel={() => setIsCloseConfirmOpen(false)}
          onConfirm={() => {
            setIsCloseConfirmOpen(false);
            if (onCloseTicket) {
              void runAction(() => onCloseTicket(ticket.id, closureEvidence.trim()), "Đóng phiếu");
            }
          }}
          open={isCloseConfirmOpen}
          subText="Resolution Summary và Bằng chứng phải hoàn thành trước khi đóng Ticket."
          title={`Đóng Ticket ${ticket.ticketNumber}?`}
        />
      )}
    </SidePanel>
  );
};
