import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog, DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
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

  React.useEffect(() => setNextStatus(availableStatuses[0]), [availableStatuses]);
  React.useEffect(() => {
    if (!triageOptions.some((option) => option.key === triageOptionKey)) {
      setTriageOptionKey(triageOptions[0]?.key || "");
    }
  }, [triageOptionKey, triageOptions]);
  React.useEffect(() => {
    if (!categoryOptions.some((category) => category.id === categoryId)) setCategoryId(undefined);
  }, [categoryId, categoryOptions]);

  const selectedTriageOption = triageOptions.find((option) => option.key === triageOptionKey);
  const availableAssets = assetOptions.filter((asset) => asset.supportProjectId === selectedTriageOption?.supportProjectId);

  React.useEffect(() => {
    if (!availableAssets.some((asset) => asset.id === assetId)) setAssetId(undefined);
  }, [assetId, availableAssets]);

  const execute = (callback: () => Promise<void> | void): void => { void callback(); };

  return (
    <section className={styles.actions} aria-label="Thao tác phiếu yêu cầu">
      <h2>Thao tác</h2>

      {onTriage && (
        <fieldset>
          <legend>Phân loại</legend>
          {triageOptions.length === 0 ? (
            <InlineAlert type="warning" message="Chưa có SLA policy đang hiệu lực có SeverityId để phân loại Ticket. Không thể hiển thị dự án và mức độ xử lý hợp lệ." />
          ) : (
            <>
              <DropdownField
                disabled={isExecuting}
                label="Dự án và mức độ xử lý"
                onChange={setTriageOptionKey}
                options={triageOptions.map((option) => ({ key: option.key, value: option.key, label: option.label }))}
                required
                value={triageOptionKey}
              />
              <DropdownField
                disabled={isExecuting || categoryOptions.length === 0}
                label="Danh mục hỗ trợ"
                onChange={(value) => setCategoryId(value ? Number(value) : undefined)}
                options={categoryOptions.map((category) => ({ value: String(category.id), label: category.label }))}
                placeholder={categoryOptions.length > 0 ? "Chọn danh mục hỗ trợ" : "Chưa có danh mục khả dụng"}
                required
                value={categoryId === undefined ? "" : String(categoryId)}
              />
              {availableAssets.length > 0 && (
                <DropdownField
                  disabled={isExecuting}
                  label="Tài sản liên quan"
                  onChange={(value) => setAssetId(value ? Number(value) : undefined)}
                  options={[{ value: "", label: "Không gắn tài sản" }, ...availableAssets.map((asset) => ({ value: String(asset.id), label: asset.label }))]}
                  value={assetId === undefined ? "" : String(assetId)}
                />
              )}
              <ActionButton
                disabled={isExecuting || !selectedTriageOption || categoryId === undefined}
                iconName="Tag"
                label="Phân loại"
                onClick={() => selectedTriageOption && categoryId !== undefined && execute(() => onTriage({
                  severityId: selectedTriageOption.severityId,
                  severity: selectedTriageOption.severity,
                  supportProjectId: selectedTriageOption.supportProjectId,
                  categoryId,
                  assetId,
                }))}
                variant="full"
              />
            </>
          )}
        </fieldset>
      )}

      {onAssign && (
        <fieldset>
          <legend>Phân công</legend>
          <label className={styles.field}>
            <span>Email người xử lý</span>
            <input aria-label="Email người xử lý" disabled={isExecuting} onChange={(event) => setAssigneeEmail(event.target.value)} type="email" value={assigneeEmail} />
          </label>
          <ActionButton disabled={isExecuting || !hasText(assigneeEmail)} iconName="Contact" label="Gán xử lý" onClick={() => execute(() => onAssign(assigneeEmail.trim()))} variant="full" />
        </fieldset>
      )}

      {onChangeStatus && availableStatuses.length > 0 && (
        <fieldset>
          <legend>Trạng thái</legend>
          <DropdownField
            disabled={isExecuting}
            label="Trạng thái tiếp theo"
            onChange={(value) => setNextStatus(value as TicketStatus)}
            options={availableStatuses.map((status) => ({ value: status, label: status }))}
            value={nextStatus || ""}
          />
          <ActionButton disabled={isExecuting || !nextStatus} iconName="Sync" label="Cập nhật trạng thái" onClick={() => nextStatus && execute(() => onChangeStatus(nextStatus))} variant="full" />
        </fieldset>
      )}

      {onResolve && (
        <fieldset>
          <legend>Hoàn tất xử lý</legend>
          <label className={styles.field}>
            <span>Tóm tắt xử lý</span>
            <textarea aria-label="Tóm tắt xử lý" disabled={isExecuting} onChange={(event) => setResolutionSummary(event.target.value)} value={resolutionSummary} />
          </label>
          <ActionButton disabled={isExecuting || !hasText(resolutionSummary)} iconName="Completed" label="Hoàn tất xử lý" onClick={() => execute(() => onResolve(resolutionSummary.trim()))} variant="full" />
        </fieldset>
      )}

      {onClose && (
        <fieldset>
          <legend>Đóng yêu cầu</legend>
          <label className={styles.field}>
            <span>Bằng chứng đóng yêu cầu</span>
            <textarea aria-label="Bằng chứng đóng yêu cầu" disabled={isExecuting} onChange={(event) => setClosureEvidence(event.target.value)} value={closureEvidence} />
          </label>
          <ActionButton disabled={isExecuting || !hasText(closureEvidence)} iconName="Lock" label="Đóng yêu cầu" onClick={() => setIsCloseConfirmOpen(true)} variant="full" />
        </fieldset>
      )}

      {onClose && (
        <ConfirmDialog
          cancelLabel="Hủy"
          confirmDisabled={isExecuting || !hasText(closureEvidence)}
          confirmLabel="Đóng Ticket"
          onCancel={() => setIsCloseConfirmOpen(false)}
          onConfirm={() => {
            setIsCloseConfirmOpen(false);
            execute(() => onClose(closureEvidence.trim()));
          }}
          open={isCloseConfirmOpen}
          subText="Resolution Summary và Dynamic Closure Form phải được hoàn thành trước khi đóng Ticket."
          title={`Đóng Ticket ${ticket.ticketNumber}?`}
        />
      )}
    </section>
  );
};
