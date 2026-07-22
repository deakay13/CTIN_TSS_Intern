import * as React from "react";

import { getAvailableRmaTransitions } from "../services/RmaWorkflowService";
import type { AssetRmaStatus, IAssetRmaCase, IAssetRmaEvent } from "../models/IAssetRmaCase";

export interface IRmaCasePanelProps {
  rmaCase: IAssetRmaCase;
  events: readonly IAssetRmaEvent[];
  isSubmitting?: boolean;
  onTransition?(rmaCaseId: number, status: AssetRmaStatus, replacementSerialNumber?: string): Promise<void> | void;
}

export const RmaCasePanel: React.FC<IRmaCasePanelProps> = ({ rmaCase, events, isSubmitting, onTransition }) => {
  const transitions = getAvailableRmaTransitions(rmaCase.status);
  const [nextStatus, setNextStatus] = React.useState<AssetRmaStatus | undefined>(transitions[0]);
  const [replacementSerialNumber, setReplacementSerialNumber] = React.useState("");

  React.useEffect(() => setNextStatus(transitions[0]), [rmaCase.status]);
  const requiresReplacementSerial = nextStatus === "ReplacementReceived";
  const canSubmit = Boolean(nextStatus && (!requiresReplacementSerial || replacementSerialNumber.trim()));
  const submit = (): void => {
    if (!nextStatus || !onTransition || !canSubmit) return;
    void onTransition(rmaCase.id, nextStatus, replacementSerialNumber.trim() || undefined);
  };

  return (
    <article aria-label={`Hồ sơ RMA #${rmaCase.id}`}>
      <h3>RMA #{rmaCase.id} · {rmaCase.status}</h3>
      <p>Serial gốc: {rmaCase.originalSerialNumber}</p>
      {rmaCase.replacementSerialNumber && <p>Serial thay thế: {rmaCase.replacementSerialNumber}</p>}
      {onTransition && transitions.length > 0 && (
        <fieldset disabled={isSubmitting}>
          <legend>Cập nhật RMA</legend>
          <label>
            Trạng thái tiếp theo
            <select aria-label="Trạng thái RMA tiếp theo" value={nextStatus || ""} onChange={(event) => setNextStatus(event.target.value as AssetRmaStatus)}>
              {transitions.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          {requiresReplacementSerial && <label>Serial thay thế<input aria-label="Serial thay thế" value={replacementSerialNumber} onChange={(event) => setReplacementSerialNumber(event.target.value)} /></label>}
          <button type="button" aria-label={`Cập nhật RMA #${rmaCase.id}`} disabled={!canSubmit || isSubmitting} onClick={submit}>Cập nhật RMA</button>
        </fieldset>
      )}
      <ol aria-label={`Lịch sử RMA #${rmaCase.id}`}>
        {events.map((event) => <li key={event.id}>{event.fromStatus ? `${event.fromStatus} → ` : ""}{event.toStatus} · {event.actor.displayName}</li>)}
      </ol>
    </article>
  );
};
