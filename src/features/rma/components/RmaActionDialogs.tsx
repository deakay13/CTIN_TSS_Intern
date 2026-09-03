import * as React from "react";
import {
  Checkbox,
  DefaultButton,
  Dialog,
  DialogFooter,
  DialogType,
  Dropdown,
  Link,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  TextField,
} from "@fluentui/react";

import type { IRmaCommunicationEvidenceCandidate } from "../contracts/IRmaIntegrationPorts";
import type { IRmaCase, IRmaCasePatch, RmaOutcome } from "../domain/RmaTypes";
import type { IRmaActionDescriptor, IRmaActionSubmission } from "../viewmodels/useRmaDetailVM";
import styles from "../styles/Rma.module.scss";

export interface IRmaActionDialogsProps {
  readonly action?: IRmaActionDescriptor;
  readonly rmaCase: IRmaCase;
  readonly evidenceCandidates: readonly IRmaCommunicationEvidenceCandidate[];
  readonly selectedEvidenceKeys: readonly string[];
  readonly toggleEvidence: (referenceKey: string) => void;
  readonly loadEvidence: () => Promise<void>;
  readonly submitAction: (submission: IRmaActionSubmission) => Promise<boolean>;
  readonly onDismiss: () => void;
}

const requiresReason = (key: string): boolean => ["reject", "cancel", "reopen", "correct"].indexOf(key) >= 0;
const requiresDate = (key: string): boolean => ["submit", "processing", "receiveGood", "install", "completeRepair", "receiveDefective", "returnDefective"].indexOf(key) >= 0;
const outcomeOptions = [
  { key: "Repair", text: "Sửa chữa" }, { key: "Replacement", text: "Thay thế" },
];

export const RmaActionDialogs: React.FC<IRmaActionDialogsProps> = (props) => {
  const [reason, setReason] = React.useState("");
  const [date, setDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [outcome, setOutcome] = React.useState<RmaOutcome>(props.rmaCase.outcomeType === "Pending" ? "Repair" : props.rmaCase.outcomeType);
  const [newSerial, setNewSerial] = React.useState(props.rmaCase.newSerialCandidate || "");
  const [correctedVendorSr, setCorrectedVendorSr] = React.useState(props.rmaCase.vendorSrNumber || "");
  const [correctedVendorRma, setCorrectedVendorRma] = React.useState(props.rmaCase.vendorRmaNumber || "");
  const [correctedNotes, setCorrectedNotes] = React.useState(props.rmaCase.notes || "");
  const [error, setError] = React.useState<string>();
  const [submitting, setSubmitting] = React.useState(false);
  const operationKeyRef = React.useRef(`rma-ui-${props.rmaCase.id}-${props.action?.key || "none"}-${Date.now()}`);

  React.useEffect(() => {
    if (!props.action) return;
    operationKeyRef.current = `rma-ui-${props.rmaCase.id}-${props.action.key}-${Date.now()}`;
    setReason(""); setDate(new Date().toISOString().slice(0, 10)); setError(undefined);
    setCorrectedVendorSr(props.rmaCase.vendorSrNumber || "");
    setCorrectedVendorRma(props.rmaCase.vendorRmaNumber || "");
    setCorrectedNotes(props.rmaCase.notes || "");
    void props.loadEvidence().catch(() => undefined);
  }, [props.action?.key]);

  if (!props.action) return null;
  const occurredAt = `${date}T12:00:00.000Z`;

  const validate = (): boolean => {
    if (requiresReason(props.action!.key) && reason.trim().length < 5) {
      setError("Vui lòng nhập lý do có ít nhất 5 ký tự."); return false;
    }
    if (requiresDate(props.action!.key)) {
      if (!date) { setError("Vui lòng chọn ngày thực hiện."); return false; }
      if (date < props.rmaCase.rmaCreatedAt.slice(0, 10)) {
        setError("Ngày thực hiện không được trước ngày tạo RMA."); return false;
      }
      if (date > new Date().toISOString().slice(0, 10)) {
        setError("Ngày thực hiện không được ở tương lai."); return false;
      }
    }
    if (props.action!.key === "receiveGood" && outcome === "Replacement" && !newSerial.trim()) {
      setError("Cần nhập serial thiết bị mới cho kết quả thay thế."); return false;
    }
    if (props.action!.key === "correct" && Object.keys(buildCorrectionPatch()).length === 0) {
      setError("Vui lòng thay đổi ít nhất một trường trước khi hiệu chỉnh."); return false;
    }
    return true;
  };

  const buildCorrectionPatch = (): IRmaCasePatch => {
    const vendorSrNumber = correctedVendorSr.trim() || undefined;
    const vendorRmaNumber = correctedVendorRma.trim() || undefined;
    const notes = correctedNotes.trim() || undefined;
    return {
      ...(vendorSrNumber !== props.rmaCase.vendorSrNumber ? { vendorSrNumber } : {}),
      ...(vendorRmaNumber !== props.rmaCase.vendorRmaNumber ? { vendorRmaNumber } : {}),
      ...(notes !== props.rmaCase.notes ? { notes } : {}),
    };
  };

  const submit = async (): Promise<void> => {
    if (!validate() || submitting) return;
    setSubmitting(true); setError(undefined);
    const submission: IRmaActionSubmission = {
      key: props.action.key,
      operationKey: operationKeyRef.current,
      occurredAt,
      reason: reason.trim() || undefined,
      outcomeType: outcome === "Pending" ? undefined : outcome,
      newSerialCandidate: newSerial.trim() || undefined,
      communicationReferenceKeys: props.selectedEvidenceKeys,
      patch: props.action.key === "correct" ? buildCorrectionPatch() : undefined,
    };
    const ok = await props.submitAction(submission);
    setSubmitting(false);
    if (ok) props.onDismiss();
  };

  return (
    <Dialog
      hidden={false}
      onDismiss={submitting ? undefined : props.onDismiss}
      minWidth={480}
      dialogContentProps={{
        type: DialogType.normal,
        title: props.action.label,
        subText: props.action.requiresConfirmation ? "Xác nhận thao tác này trên hồ sơ RMA." : undefined,
      }}
    >
      {error && <MessageBar messageBarType={MessageBarType.error}>{error}</MessageBar>}
      <div style={{ display: "grid", gap: 12 }}>
        {requiresDate(props.action.key) && <TextField
          label="Ngày thực hiện" type="date" required value={date}
          onChange={(_, value) => setDate(value || "")}
        />}
        {props.action.key === "receiveGood" && <Dropdown
          label="Kết quả sửa/đổi" required selectedKey={outcome} options={outcomeOptions}
          onChange={(_, option) => setOutcome((option?.key || "Repair") as RmaOutcome)}
        />}
        {props.action.key === "receiveGood" && outcome === "Replacement" && <TextField
          label="Serial thiết bị mới" required value={newSerial}
          onChange={(_, value) => setNewSerial(value || "")}
        />}
        {requiresReason(props.action.key) && <TextField
          label="Lý do" required multiline rows={3} value={reason}
          onChange={(_, value) => setReason(value || "")}
        />}
        {props.action.key === "correct" && <>
          <TextField
            label="Mã SR hãng"
            value={correctedVendorSr}
            onChange={(_, value) => setCorrectedVendorSr(value || "")}
          />
          <TextField
            label="Mã RMA hãng"
            value={correctedVendorRma}
            onChange={(_, value) => setCorrectedVendorRma(value || "")}
          />
          <TextField
            label="Ghi chú"
            multiline
            rows={3}
            value={correctedNotes}
            onChange={(_, value) => setCorrectedNotes(value || "")}
          />
        </>}
        {props.evidenceCandidates.length > 0 && <div className={styles.evidenceList}>
          <strong>Bằng chứng từ Trao đổi với hãng</strong>
          {props.evidenceCandidates.map((candidate) => (
            <Checkbox
              key={candidate.referenceKey}
              checked={props.selectedEvidenceKeys.indexOf(candidate.referenceKey) >= 0}
              onChange={() => props.toggleEvidence(candidate.referenceKey)}
              label={candidate.label}
              ariaLabel={`Chọn bằng chứng ${candidate.label}`}
              onRenderLabel={() => <span className={styles.wrapLink}>{candidate.label} · <Link href={candidate.url} target="_blank" rel="noopener noreferrer">Xem</Link></span>}
            />
          ))}
        </div>}
      </div>
      <DialogFooter>
        <PrimaryButton text={submitting ? "Đang xử lý..." : "Xác nhận"} onClick={() => void submit()} disabled={submitting} aria-busy={submitting} />
        <DefaultButton text="Đóng" onClick={props.onDismiss} disabled={submitting} />
      </DialogFooter>
    </Dialog>
  );
};
