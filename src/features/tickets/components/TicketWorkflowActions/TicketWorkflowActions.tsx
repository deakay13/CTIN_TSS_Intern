import * as React from "react";

import { ConfirmDialog } from "@core/ui/fields";
import type { TicketStatus } from "@features/supportCore";

import type { ITicket } from "../../models/ITicket";
import type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageOption,
  ITicketTriageSelection,
} from "../../models/ITicketTriage";
import styles from "./TicketWorkflowActions.module.scss";

export interface ITicketWorkflowActionsProps {
  ticket: ITicket;
  availableStatuses: readonly TicketStatus[];
  triageOptions?: readonly ITicketTriageOption[];
  categoryOptions?: readonly ITicketCategoryOption[];
  assetOptions?: readonly ITicketAssetOption[];
  isExecuting?: boolean;
  onTriage?(selection: ITicketTriageSelection): Promise<void> | void;
  onAssign?(assigneeEmail: string): Promise<void> | void;
  onChangeStatus?(status: TicketStatus): Promise<void> | void;
  onResolve?(resolutionSummary: string): Promise<void> | void;
  onClose?(closureEvidence: string): Promise<void> | void;
}

const hasText = (value: string): boolean => value.trim().length > 0;

export const TicketWorkflowActions: React.FC<ITicketWorkflowActionsProps> = ({
  ticket,
  availableStatuses,
  triageOptions = [],
  categoryOptions = [],
  assetOptions = [],
  isExecuting,
  onTriage,
  onAssign,
  onChangeStatus,
  onResolve,
  onClose,
}) => {
  const [assigneeEmail, setAssigneeEmail] = React.useState(ticket.assigneeEmail || "");
  const [nextStatus, setNextStatus] = React.useState<TicketStatus | undefined>(availableStatuses[0]);
  const [triageOptionKey, setTriageOptionKey] = React.useState(triageOptions[0]?.key || "");
  const [categoryId, setCategoryId] = React.useState<number | undefined>();
  const [assetId, setAssetId] = React.useState<number | undefined>();
  const [resolutionSummary, setResolutionSummary] = React.useState(ticket.resolutionSummary || "");
  const [closureEvidence, setClosureEvidence] = React.useState(ticket.closureEvidence || "");
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = React.useState(false);

  React.useEffect(() => {
    setNextStatus(availableStatuses[0]);
  }, [availableStatuses]);

  React.useEffect(() => {
    if (!triageOptions.some((option) => option.key === triageOptionKey)) {
      setTriageOptionKey(triageOptions[0]?.key || "");
    }
  }, [triageOptionKey, triageOptions]);

  React.useEffect(() => {
    if (!categoryOptions.some((category) => category.id === categoryId)) setCategoryId(undefined);
  }, [categoryId, categoryOptions]);

  const selectedTriageOption = triageOptions.find((option) => option.key === triageOptionKey);
  const availableAssets = assetOptions.filter(
    (asset) => asset.supportProjectId === selectedTriageOption?.supportProjectId,
  );

  React.useEffect(() => {
    if (!availableAssets.some((asset) => asset.id === assetId)) setAssetId(undefined);
  }, [assetId, availableAssets]);

  const execute = (callback: () => Promise<void> | void): void => {
    void callback();
  };

  return (
    <section className={styles.actions} aria-label="Thao tác yêu cầu hỗ trợ">
      <h2>Thao tác</h2>
      {onTriage && (
        <fieldset>
          <legend>Phân loại</legend>
          <label>
            Dự án và mức độ xử lý
            <select
              aria-label="Dự án và mức độ xử lý"
              value={triageOptionKey}
              onChange={(event) => setTriageOptionKey(event.target.value)}
              disabled={isExecuting || triageOptions.length === 0}
            >
              {triageOptions.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
            </select>
          </label>
          <label>
            Danh mục hỗ trợ
            <select
              aria-label="Danh mục hỗ trợ"
              value={categoryId === undefined ? "" : String(categoryId)}
              onChange={(event) => setCategoryId(event.target.value ? Number(event.target.value) : undefined)}
              disabled={isExecuting || categoryOptions.length === 0}
            >
              <option value="" disabled>Chọn danh mục hỗ trợ</option>
              {categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
            </select>
          </label>
          {availableAssets.length > 0 && (
            <label>
              Tài sản liên quan
              <select
                aria-label="Tài sản liên quan"
                value={assetId === undefined ? "" : String(assetId)}
                onChange={(event) => setAssetId(event.target.value ? Number(event.target.value) : undefined)}
                disabled={isExecuting}
              >
                <option value="">Không gắn tài sản</option>
                {availableAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.label}</option>)}
              </select>
            </label>
          )}
          <button
            type="button"
            disabled={isExecuting || !selectedTriageOption || categoryId === undefined}
            aria-label="Phân loại yêu cầu"
            onClick={() => selectedTriageOption && categoryId !== undefined && execute(() => onTriage({
              severityId: selectedTriageOption.severityId,
              severity: selectedTriageOption.severity,
              supportProjectId: selectedTriageOption.supportProjectId,
              categoryId,
              assetId,
            }))}
          >
            Phân loại
          </button>
        </fieldset>
      )}
      {onAssign && (
        <fieldset>
          <legend>Phân công</legend>
          <label>
            Email người xử lý
            <input
              aria-label="Email người xử lý"
              type="email"
              value={assigneeEmail}
              onChange={(event) => setAssigneeEmail(event.target.value)}
              disabled={isExecuting}
            />
          </label>
          <button
            type="button"
            aria-label="Gán người xử lý"
            disabled={isExecuting || !hasText(assigneeEmail)}
            onClick={() => execute(() => onAssign(assigneeEmail.trim()))}
          >
            Gán xử lý
          </button>
        </fieldset>
      )}
      {onChangeStatus && availableStatuses.length > 0 && (
        <fieldset>
          <legend>Trạng thái</legend>
          <label>
            Trạng thái tiếp theo
            <select
              aria-label="Trạng thái tiếp theo"
              value={nextStatus || ""}
              onChange={(event) => setNextStatus(event.target.value as TicketStatus)}
              disabled={isExecuting}
            >
              {availableStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          <button
            type="button"
            aria-label="Cập nhật trạng thái"
            disabled={isExecuting || !nextStatus}
            onClick={() => nextStatus && execute(() => onChangeStatus(nextStatus))}
          >
            Cập nhật trạng thái
          </button>
        </fieldset>
      )}
      {onResolve && (
        <fieldset>
          <legend>Hoàn tất xử lý</legend>
          <label>
            Tóm tắt xử lý
            <textarea
              aria-label="Tóm tắt xử lý"
              value={resolutionSummary}
              onChange={(event) => setResolutionSummary(event.target.value)}
              disabled={isExecuting}
            />
          </label>
          <button
            type="button"
            aria-label="Hoàn tất xử lý"
            disabled={isExecuting || !hasText(resolutionSummary)}
            onClick={() => execute(() => onResolve(resolutionSummary.trim()))}
          >
            Hoàn tất xử lý
          </button>
        </fieldset>
      )}
      {onClose && (
        <fieldset>
          <legend>Đóng yêu cầu</legend>
          <label>
            Bằng chứng đóng yêu cầu
            <textarea
              aria-label="Bằng chứng đóng yêu cầu"
              value={closureEvidence}
              onChange={(event) => setClosureEvidence(event.target.value)}
              disabled={isExecuting}
            />
          </label>
          <button
            type="button"
            aria-label="Đóng yêu cầu"
            disabled={isExecuting || !hasText(closureEvidence)}
            onClick={() => setIsCloseConfirmOpen(true)}
          >
            Đóng yêu cầu
          </button>
        </fieldset>
      )}
      {onClose && (
        <ConfirmDialog
          open={isCloseConfirmOpen}
          title={`Đóng Ticket ${ticket.ticketNumber}?`}
          subText="Resolution Summary và Dynamic Closure Form phải được hoàn thành trước khi đóng Ticket."
          confirmLabel="Đóng Ticket"
          cancelLabel="Hủy"
          confirmDisabled={isExecuting || !hasText(closureEvidence)}
          onCancel={() => setIsCloseConfirmOpen(false)}
          onConfirm={() => {
            setIsCloseConfirmOpen(false);
            execute(() => onClose(closureEvidence.trim()));
          }}
        />
      )}
    </section>
  );
};
