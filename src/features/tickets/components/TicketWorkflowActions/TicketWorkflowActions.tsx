import * as React from "react";

import type { TicketStatus } from "@features/supportCore";

import type { ITicket } from "../../models/ITicket";
import styles from "./TicketWorkflowActions.module.scss";

export interface ITicketWorkflowActionsProps {
  ticket: ITicket;
  availableStatuses: readonly TicketStatus[];
  isExecuting?: boolean;
  onTriage?(): Promise<void> | void;
  onAssign?(assigneeEmail: string): Promise<void> | void;
  onChangeStatus?(status: TicketStatus): Promise<void> | void;
  onResolve?(resolutionSummary: string): Promise<void> | void;
  onClose?(closureEvidence: string): Promise<void> | void;
}

const hasText = (value: string): boolean => value.trim().length > 0;

export const TicketWorkflowActions: React.FC<ITicketWorkflowActionsProps> = ({
  ticket,
  availableStatuses,
  isExecuting,
  onTriage,
  onAssign,
  onChangeStatus,
  onResolve,
  onClose,
}) => {
  const [assigneeEmail, setAssigneeEmail] = React.useState(ticket.assigneeEmail || "");
  const [nextStatus, setNextStatus] = React.useState<TicketStatus | undefined>(availableStatuses[0]);
  const [resolutionSummary, setResolutionSummary] = React.useState(ticket.resolutionSummary || "");
  const [closureEvidence, setClosureEvidence] = React.useState(ticket.closureEvidence || "");

  React.useEffect(() => {
    setNextStatus(availableStatuses[0]);
  }, [availableStatuses]);

  const execute = (callback: () => Promise<void> | void): void => {
    void callback();
  };

  return (
    <section className={styles.actions} aria-label="Thao tác yêu cầu hỗ trợ">
      <h2>Thao tác</h2>
      {onTriage && (
        <button type="button" disabled={isExecuting} aria-label="Phân loại yêu cầu" onClick={() => execute(onTriage)}>
          Phân loại
        </button>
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
            onClick={() => execute(() => onClose(closureEvidence.trim()))}
          >
            Đóng yêu cầu
          </button>
        </fieldset>
      )}
    </section>
  );
};
