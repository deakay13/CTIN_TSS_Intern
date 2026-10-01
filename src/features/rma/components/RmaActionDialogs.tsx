import * as React from "react";
import { EMAIL_PHASE_2_UI } from "../../../config/emailPhase2Ui";
import {
  Checkbox,
  Link,
  MessageBar,
  MessageBarType,
} from "@fluentui/react";

import { ActionButton } from "@core/ui/buttons";
import { CustomTextField, DropdownField } from "@core/ui/fields";
import { SidePanel } from "@core/ui/SidePanel";
import { toSupportDataAccessMessage } from "@features/supportCore";

import type { IRmaCommunicationEvidenceCandidate } from "../contracts/IRmaIntegrationPorts";
import type { IRmaCase, IRmaCasePatch, RmaOutcome, RmaStatus } from "../domain/RmaTypes";
import type { IRmaActionDescriptor, IRmaActionSubmission } from "../viewmodels/useRmaDetailVM";
import styles from "../styles/RmaForms.module.scss";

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
const showsReason = (key: string): boolean => requiresReason(key) || key === "processing";
const requiresDate = (key: string): boolean => ["submit", "processing", "receiveGood", "install", "completeRepair", "receiveDefective", "returnDefective"].indexOf(key) >= 0;
const outcomeOptions = [
  { value: "Repair", label: "Sửa chữa" },
  { value: "Replacement", label: "Thay thế" },
];
const reopenStatusLabels: Readonly<Record<RmaStatus, string>> = {
  Draft: "Nháp",
  SubmittedToVendor: "Đã gửi hãng",
  VendorProcessing: "Hãng đang xử lý",
  GoodDeviceReceived: "Đã nhận thiết bị tốt",
  InstalledAndVerified: "Đã lắp đặt và xác minh",
  DefectiveDeviceReceived: "Đã nhận thiết bị lỗi",
  Closed: "Hoàn tất",
  VendorRejected: "Hãng từ chối",
  Cancelled: "CTIN hủy",
};

export const RmaActionDialogs: React.FC<IRmaActionDialogsProps> = (props) => {
  const action = props.action;
  const selectedEvidenceKeys = EMAIL_PHASE_2_UI.ticketConversations ? props.selectedEvidenceKeys : [];
  const [reason, setReason] = React.useState("");
  const [date, setDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [outcome, setOutcome] = React.useState<RmaOutcome>(props.rmaCase.outcomeType === "Pending" ? "Repair" : props.rmaCase.outcomeType);
  const [newSerial, setNewSerial] = React.useState(props.rmaCase.newSerialCandidate || "");
  const [correctedVendorSr, setCorrectedVendorSr] = React.useState(props.rmaCase.vendorSrNumber || "");
  const [correctedVendorRma, setCorrectedVendorRma] = React.useState(props.rmaCase.vendorRmaNumber || "");
  const [correctedNotes, setCorrectedNotes] = React.useState(props.rmaCase.notes || "");
  const [reopenTarget, setReopenTarget] = React.useState<RmaStatus | undefined>(action?.reopenTargets?.[0]);
  const [error, setError] = React.useState<string>();
  const [submitting, setSubmitting] = React.useState(false);
  const operationKeyRef = React.useRef(`rma-ui-${props.rmaCase.id}-${action?.key || "none"}-${Date.now()}`);

  React.useEffect(() => {
    if (!props.action) return;
    operationKeyRef.current = `rma-ui-${props.rmaCase.id}-${props.action.key}-${Date.now()}`;
    setReason("");
    setDate(new Date().toISOString().slice(0, 10));
    setError(undefined);
    setReopenTarget(props.action.reopenTargets?.[0]);
    setCorrectedVendorSr(props.rmaCase.vendorSrNumber || "");
    setCorrectedVendorRma(props.rmaCase.vendorRmaNumber || "");
    setCorrectedNotes(props.rmaCase.notes || "");
    setOutcome(props.rmaCase.outcomeType === "Pending" ? "Repair" : props.rmaCase.outcomeType);
    setNewSerial(props.rmaCase.newSerialCandidate || "");
    if (EMAIL_PHASE_2_UI.ticketConversations) void props.loadEvidence().catch((): void => undefined);
  }, [props.action?.key, props.action?.reopenTargets, props.rmaCase.id]);

  const buildCorrectionPatch = (): IRmaCasePatch => {
    const vendorSrNumber = correctedVendorSr.trim() || undefined;
    const vendorRmaNumber = correctedVendorRma.trim() || undefined;
    const newSerialCandidate = newSerial.trim().toUpperCase() || undefined;
    const notes = correctedNotes.trim() || undefined;
    return {
      ...(vendorSrNumber !== props.rmaCase.vendorSrNumber ? { vendorSrNumber } : {}),
      ...(vendorRmaNumber !== props.rmaCase.vendorRmaNumber ? { vendorRmaNumber } : {}),
      ...(!props.rmaCase.newDeviceId && newSerialCandidate !== props.rmaCase.newSerialCandidate
        ? { newSerialCandidate }
        : {}),
      ...(notes !== props.rmaCase.notes ? { notes } : {}),
    };
  };

  const validate = (): boolean => {
    if (!action) return false;
    if (requiresReason(action.key) && reason.trim().length < 5) {
      setError("Vui lòng nhập lý do có ít nhất 5 ký tự.");
      return false;
    }
    if (action.key === "processing" && reason.trim().length < 5 && selectedEvidenceKeys.length === 0) {
      setError(EMAIL_PHASE_2_UI.ticketConversations
        ? "Nhập ghi chú phản hồi hãng ít nhất 5 ký tự hoặc chọn một bằng chứng."
        : "Nhập ghi chú phản hồi hãng có ít nhất 5 ký tự.");
      return false;
    }
    if (action.key === "reopen" && !reopenTarget) {
      setError("Vui lòng chọn trạng thái sau khi mở lại RMA.");
      return false;
    }
    if (requiresDate(action.key)) {
      if (!date) {
        setError("Vui lòng chọn ngày thực hiện.");
        return false;
      }
      if (date < props.rmaCase.rmaCreatedAt.slice(0, 10)) {
        setError("Ngày thực hiện không được trước ngày tạo RMA.");
        return false;
      }
      if (date > new Date().toISOString().slice(0, 10)) {
        setError("Ngày thực hiện không được ở tương lai.");
        return false;
      }
    }
    if (action.key === "receiveGood" && outcome === "Replacement" && !newSerial.trim()) {
      setError("Cần nhập serial thiết bị mới cho kết quả thay thế.");
      return false;
    }
    if (action.key === "correct" && Object.keys(buildCorrectionPatch()).length === 0) {
      setError("Vui lòng thay đổi ít nhất một trường trước khi hiệu chỉnh.");
      return false;
    }
    return true;
  };

  const submit = async (): Promise<void> => {
    if (!action || !validate() || submitting) return;
    setSubmitting(true);
    setError(undefined);
    const submission: IRmaActionSubmission = {
      key: action.key,
      operationKey: operationKeyRef.current,
      occurredAt: `${date}T12:00:00.000Z`,
      reason: reason.trim() || undefined,
      outcomeType: outcome === "Pending" ? undefined : outcome,
      newSerialCandidate: newSerial.trim() || undefined,
      communicationReferenceKeys: selectedEvidenceKeys,
      targetStatus: action.key === "reopen" ? reopenTarget : undefined,
      patch: action.key === "correct" ? buildCorrectionPatch() : undefined,
    };
    try {
      const ok = await props.submitAction(submission);
      if (ok) props.onDismiss();
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể cập nhật hồ sơ RMA.", "RMA"));
    } finally {
      setSubmitting(false);
    }
  };

  const description = action?.key === "reopen"
    ? "Chọn trạng thái tiếp tục xử lý và cung cấp lý do mở lại hồ sơ RMA."
    : action?.key === "correct"
      ? "Cập nhật mã SR, mã RMA hãng, serial thiết bị mới hoặc ghi chú trước khi lưu hồ sơ."
      : "Khai báo đầy đủ các thông tin cần thiết trước khi xác nhận cập nhật RMA.";

  const submitLabel = action?.key === "reopen"
    ? "Mở lại RMA"
    : action?.key === "correct"
      ? "Lưu hiệu chỉnh"
      : "Xác nhận";

  return (
    <SidePanel
      isOpen={Boolean(action)}
      onClose={props.onDismiss}
      onCloseAttempt={submitting ? () => undefined : undefined}
      isBlocking={submitting}
      title={action?.label}
      headerIcon={action?.iconName || "Edit"}
      width="extra-wide"
      footer={action ? (
        <div className={styles.footer}>
          <ActionButton
            iconName="Cancel"
            label="Hủy"
            onClick={props.onDismiss}
            disabled={submitting}
            variant="ghost"
          />
          <div className={styles.footerActions}>
            <ActionButton
              iconName={action.key === "correct" ? "Save" : "CheckMark"}
              label={submitLabel}
              loading={submitting}
              onClick={() => { void submit(); }}
              disabled={submitting}
              variant="full"
            />
          </div>
        </div>
      ) : undefined}
    >
      {action && (
        <>
          <div className={styles.context}>
            <span>BIỂU MẪU MỘT TRANG</span>
            <p>{description}</p>
          </div>

          {action.requiresConfirmation && (
            <MessageBar messageBarType={MessageBarType.info} style={{ marginBottom: 16 }}>
              Xác nhận thao tác này trên hồ sơ RMA.
            </MessageBar>
          )}
          {error && <MessageBar messageBarType={MessageBarType.error} style={{ marginBottom: 16 }}>{error}</MessageBar>}

          <div className={styles.formSections}>
            {action.key === "correct" && (
              <section className={styles.formSection} aria-labelledby="rma-correction-form-heading">
                <div className={styles.sectionHeader}>
                  <h3 id="rma-correction-form-heading">Thông tin hiệu chỉnh</h3>
                  <p>Mã SR hãng, mã RMA hãng, lý do và ghi chú cập nhật từ hãng.</p>
                </div>
                <div className={styles.formGrid}>
                  <CustomTextField
                    label="Tên thiết bị mới"
                    readOnly
                    value={props.rmaCase.newDeviceName || props.rmaCase.newDeviceCode || props.rmaCase.oldDeviceName || props.rmaCase.oldDeviceCode || ""}
                  />
                  <CustomTextField
                    label="SN mới"
                    readOnly={Boolean(props.rmaCase.newDeviceId)}
                    value={newSerial}
                    placeholder="Nhập SN mới nếu đã nhận được từ hãng"
                    onChange={setNewSerial}
                  />
                  <CustomTextField
                    label="Mã RMA"
                    value={correctedVendorRma}
                    placeholder="Nhập mã RMA hãng (VD: DEV-RMA-...)"
                    onChange={setCorrectedVendorRma}
                  />
                  <CustomTextField
                    label="Mã SR"
                    value={correctedVendorSr}
                    placeholder="Nhập mã SR hãng (VD: DEV-SR-...)"
                    onChange={setCorrectedVendorSr}
                  />
                  <div className={styles.fullWidth}>
                    <CustomTextField
                      label="Lý do hiệu chỉnh"
                      required
                      multiline
                      rows={4}
                      value={reason}
                      placeholder="Nhập lý do hiệu chỉnh hồ sơ RMA (tối thiểu 5 ký tự)..."
                      onChange={setReason}
                    />
                  </div>
                  <div className={styles.fullWidth}>
                    <CustomTextField
                      label="Ghi chú"
                      multiline
                      rows={4}
                      value={correctedNotes}
                      placeholder="Nhập ghi chú phản hồi hoặc nội dung điều chỉnh..."
                      onChange={setCorrectedNotes}
                    />
                  </div>
                </div>
              </section>
            )}

            {action.key === "reopen" && (
              <section className={styles.formSection} aria-labelledby="rma-reopen-form-heading">
                <div className={styles.sectionHeader}>
                  <h3 id="rma-reopen-form-heading">Thông tin mở lại</h3>
                  <p>Trạng thái tiếp nhận sau khi mở lại và lý do giải trình.</p>
                </div>
                <div className={styles.formGrid}>
                  {(action.reopenTargets || []).length > 0 && (
                    <div className={styles.fullWidth}>
                      <DropdownField
                        label="Trạng thái sau khi mở lại"
                        required
                        value={reopenTarget}
                        options={(action.reopenTargets || []).map((status) => ({
                          value: status,
                          label: reopenStatusLabels[status],
                        }))}
                        onChange={(value) => setReopenTarget(value as RmaStatus)}
                      />
                    </div>
                  )}
                  <div className={styles.fullWidth}>
                    <CustomTextField
                      label="Lý do"
                      required
                      multiline
                      rows={4}
                      value={reason}
                      placeholder="Nhập lý do mở lại hồ sơ RMA (tối thiểu 5 ký tự)..."
                      onChange={setReason}
                    />
                  </div>
                </div>
              </section>
            )}

            {action.key !== "correct" && action.key !== "reopen" && (
              <section className={styles.formSection} aria-labelledby="rma-action-form-heading">
                <div className={styles.sectionHeader}>
                  <h3 id="rma-action-form-heading">Thông tin thao tác</h3>
                  <p>Thời gian thực hiện và nội dung xác nhận nghiệp vụ RMA.</p>
                </div>
                <div className={styles.formGrid}>
                  <CustomTextField
                    label="Tên thiết bị cũ"
                    readOnly
                    value={props.rmaCase.oldDeviceName || props.rmaCase.oldDeviceCode || ""}
                  />
                  {props.rmaCase.newDeviceId && (
                    <CustomTextField
                      label="Tên thiết bị mới"
                      readOnly
                      value={props.rmaCase.newDeviceName || props.rmaCase.newDeviceCode || ""}
                    />
                  )}
                  {requiresDate(action.key) && (
                    <CustomTextField
                      label="Ngày thực hiện"
                      type="date"
                      required
                      value={date}
                      onChange={setDate}
                    />
                  )}
                  {action.key === "receiveGood" && (
                    <DropdownField
                      label="Kết quả sửa/đổi"
                      required
                      value={outcome}
                      options={outcomeOptions}
                      onChange={(value) => setOutcome((value || "Repair") as RmaOutcome)}
                    />
                  )}
                  {action.key === "receiveGood" && outcome === "Replacement" && (
                    <CustomTextField
                      label="Serial thiết bị mới"
                      required
                      value={newSerial}
                      onChange={setNewSerial}
                    />
                  )}
                  {showsReason(action.key) && (
                    <div className={styles.fullWidth}>
                      <CustomTextField
                        label={action.key === "processing" ? "Lý do/Ghi chú phản hồi hãng" : "Lý do"}
                        required={requiresReason(action.key) || (!EMAIL_PHASE_2_UI.ticketConversations && action.key === "processing")}
                        multiline
                        rows={3}
                        value={reason}
                        onChange={setReason}
                      />
                      {action.key === "processing" && (
                        <p className={styles.fieldHint}>
                          {EMAIL_PHASE_2_UI.ticketConversations
                            ? "Nhập ít nhất 5 ký tự hoặc chọn bằng chứng từ Trao đổi với hãng."
                            : "Nhập ghi chú phản hồi hãng có ít nhất 5 ký tự."}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {EMAIL_PHASE_2_UI.ticketConversations && props.evidenceCandidates.length > 0 && (
              <section className={styles.formSection} aria-labelledby="rma-evidence-form-heading">
                <div className={styles.sectionHeader}>
                  <h3 id="rma-evidence-form-heading">Bằng chứng từ Trao đổi với hãng</h3>
                  <p>Chọn các trao đổi hoặc tài liệu làm căn cứ phản hồi.</p>
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  {props.evidenceCandidates.map((candidate) => (
                    <Checkbox
                      key={candidate.referenceKey}
                      checked={props.selectedEvidenceKeys.indexOf(candidate.referenceKey) >= 0}
                      onChange={() => props.toggleEvidence(candidate.referenceKey)}
                      label={candidate.label}
                      ariaLabel={`Chọn bằng chứng ${candidate.label}`}
                      onRenderLabel={() => (
                        <span style={{ overflowWrap: "anywhere" }}>
                          {candidate.label} · <Link href={candidate.url} target="_blank" rel="noopener noreferrer">Xem</Link>
                        </span>
                      )}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </SidePanel>
  );
};
