import * as React from "react";
import {
  DatePicker,
  DefaultButton,
  Dialog,
  DialogFooter,
  DialogType,
  Dropdown,
  Link,
  MessageBar,
  MessageBarType,
  Panel,
  PanelType,
  PrimaryButton,
  Text,
  TextField,
} from "@fluentui/react";

import type { IRmaActor } from "../domain/RmaCommands";
import type { RmaOutcome } from "../domain/RmaTypes";
import type { RmaCaseService } from "../services/RmaCaseService";
import type { IRmaBackfillCommand, RmaWorkflowService } from "../services/RmaWorkflowService";
import { useRmaCreateVM } from "../viewmodels/useRmaCreateVM";

export interface IRmaCreatePanelProps {
  readonly isOpen: boolean;
  readonly ticketId: number;
  readonly actor: IRmaActor;
  readonly service: Pick<RmaCaseService, "prepareCreate" | "create">;
  readonly workflow?: Pick<RmaWorkflowService, "backfill">;
  readonly canCorrect?: boolean;
  readonly onDismiss: () => void;
  readonly onOpenDetail?: (rmaCaseId: number) => void;
}

const outcomeOptions = [
  { key: "Pending", text: "Chưa xác định" },
  { key: "Repair", text: "Sửa chữa" },
  { key: "Replacement", text: "Thay thế" },
];

const backfillStatusOptions = [
  { key: "Draft", text: "Nháp" },
  { key: "SubmittedToVendor", text: "Đã gửi hãng" },
  { key: "VendorProcessing", text: "Hãng đang xử lý" },
  { key: "GoodDeviceReceived", text: "Đã nhận thiết bị tốt" },
  { key: "InstalledAndVerified", text: "Đã lắp đặt và xác minh" },
  { key: "DefectiveDeviceReceived", text: "Đã nhận thiết bị lỗi" },
  { key: "Closed", text: "Hoàn tất" },
];

const backfillRank = (status: IRmaBackfillCommand["targetStatus"]): number => ({
  Draft: 0, SubmittedToVendor: 1, VendorProcessing: 2, GoodDeviceReceived: 3,
  InstalledAndVerified: 4, DefectiveDeviceReceived: 5, Closed: 6,
})[status];

const disabledMessages: Readonly<Record<string, string>> = {
  RMA_PERMISSION_DENIED: "Bạn không có quyền tạo RMA.",
  RMA_TICKET_TERMINAL: "Ticket đã kết thúc nên không thể tạo RMA.",
  RMA_TICKET_SCOPE_INCOMPLETE: "Ticket chưa đủ Khách hàng/Dự án để tạo RMA.",
  RMA_ACTIVE_CASE_EXISTS: "Thiết bị đã có hồ sơ RMA đang hoạt động.",
};

const dateOnly = (value?: Date | null): string => value && !Number.isNaN(value.getTime())
  ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
  : "";

const parseDateOnly = (value: string): Date | undefined => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
};

export const RmaCreatePanel: React.FC<IRmaCreatePanelProps> = (props) => {
  const vm = useRmaCreateVM({
    isOpen: props.isOpen,
    ticketId: props.ticketId,
    actor: props.actor,
    service: props.service,
    workflow: props.workflow,
    canCorrect: props.canCorrect,
  });
  const [showCloseConfirm, setShowCloseConfirm] = React.useState(false);

  const requestDismiss = (): void => {
    if (vm.isSubmitting) return;
    if (vm.isDirty && vm.state !== "success") { setShowCloseConfirm(true); return; }
    props.onDismiss();
  };
  const source = vm.prepared?.source;
  const targetRank = backfillRank(vm.draft.targetStatus);
  const availableBackfillStatusOptions = backfillStatusOptions.filter((option) => {
    if (vm.draft.outcomeType === "Replacement") return true;
    if (vm.draft.outcomeType === "Repair") {
      return ["Draft", "SubmittedToVendor", "VendorProcessing", "GoodDeviceReceived", "Closed"]
        .indexOf(String(option.key)) >= 0;
    }
    return ["Draft", "SubmittedToVendor", "VendorProcessing"].indexOf(String(option.key)) >= 0;
  });
  const disabledMessage = vm.disabledReason ? disabledMessages[vm.disabledReason] || vm.disabledReason : undefined;

  return (
    <>
      <Panel
        isOpen={props.isOpen}
        onDismiss={requestDismiss}
        type={PanelType.medium}
        headerText="Tạo hồ sơ RMA"
        closeButtonAriaLabel="Đóng bảng tạo RMA"
        onRenderFooterContent={() => vm.state === "success" ? null : (
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <DefaultButton text="Hủy" onClick={requestDismiss} disabled={vm.isSubmitting} />
            <PrimaryButton
              text={vm.isSubmitting ? "Đang tạo..." : "Tạo RMA"}
              onClick={() => void vm.submit()}
              disabled={vm.isSubmitting || vm.state !== "ready" || Boolean(vm.disabledReason)}
              aria-busy={vm.isSubmitting}
            />
          </div>
        )}
        isFooterAtBottom
      >
        {vm.state === "loading" && <MessageBar>Đang kiểm tra điều kiện tạo RMA...</MessageBar>}
        {vm.state === "error" && <MessageBar messageBarType={MessageBarType.error} actions={
          <DefaultButton text="Thử lại" onClick={() => void vm.retry()} />
        }>{vm.error}</MessageBar>}
        {disabledMessage && <MessageBar messageBarType={MessageBarType.warning}>{disabledMessage}</MessageBar>}
        {vm.error && vm.state !== "error" && <MessageBar messageBarType={MessageBarType.error}>{vm.error}</MessageBar>}
        {vm.validationSummary.length > 0 && (
          <MessageBar messageBarType={MessageBarType.error} aria-label="Tóm tắt lỗi biểu mẫu">
            <Text block styles={{ root: { fontWeight: 600 } }}>Vui lòng kiểm tra các trường sau:</Text>
            <ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>
              {Object.entries(vm.fieldErrors).map(([field, message]) => (
                <li key={field}>
                  <Link onClick={() => document.getElementById(`rma-${field}`)?.focus()}>{message}</Link>
                </li>
              ))}
            </ul>
          </MessageBar>
        )}
        {vm.state === "success" && vm.successId ? (
          <MessageBar messageBarType={MessageBarType.success}>
            Hồ sơ RMA đã được tạo. {props.onOpenDetail && (
              <Link onClick={() => props.onOpenDetail?.(vm.successId as number)}>Mở chi tiết RMA</Link>
            )}
          </MessageBar>
        ) : (
          <div className="rma-form-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, paddingTop: 16 }}>
            <TextField label="Ticket" value={source?.ticketCode || String(props.ticketId)} readOnly />
            <TextField label="Khách hàng" value={source?.customerCode || (source ? String(source.customerId) : "")} readOnly />
            <TextField label="Dự án" value={source?.projectCode || (source ? String(source.projectId) : "")} readOnly />
            <Dropdown
              id="rma-oldDeviceId"
              label="Thiết bị cũ"
              required
              selectedKey={vm.draft.oldDeviceId}
              options={(vm.prepared?.devices || []).map((item) => ({ key: item.id, text: `${item.code} · ${item.serialNumber}` }))}
              onChange={(_, option) => vm.selectDevice(option ? Number(option.key) : undefined)}
              errorMessage={vm.fieldErrors.oldDeviceId}
            />
            <TextField label="Serial cũ" value={vm.selectedDevice?.serialNumber || ""} readOnly required />
            <Dropdown
              id="rma-ownerId"
              label="Người phụ trách"
              required
              selectedKey={vm.draft.ownerId}
              options={(vm.prepared?.owners || []).map((item) => ({ key: item.id, text: `${item.displayName} · ${item.email}` }))}
              onChange={(_, option) => vm.setField("ownerId", option ? Number(option.key) : undefined)}
              errorMessage={vm.fieldErrors.ownerId}
            />
            <Dropdown
              id="rma-vendorId"
              label="Hãng bảo hành"
              required
              selectedKey={vm.draft.vendorId}
              options={(vm.prepared?.vendors || []).map((item) => ({ key: item.id, text: `${item.code} · ${item.name}` }))}
              onChange={(_, option) => vm.setField("vendorId", option ? Number(option.key) : undefined)}
              errorMessage={vm.fieldErrors.vendorId}
            />
            <DatePicker
              id="rma-rmaCreatedAt"
              label="Ngày tạo RMA"
              isRequired
              value={parseDateOnly(vm.draft.rmaCreatedAt)}
              onSelectDate={(value) => vm.setField("rmaCreatedAt", dateOnly(value))}
              maxDate={new Date()}
              firstDayOfWeek={1}
              ariaLabel="Ngày tạo RMA"
            />
            {vm.fieldErrors.rmaCreatedAt && <Text styles={{ root: { color: "#a4262c", gridColumn: "1 / -1" } }}>{vm.fieldErrors.rmaCreatedAt}</Text>}
            <Dropdown
              label="Kết quả dự kiến"
              selectedKey={vm.draft.outcomeType}
              options={outcomeOptions}
              onChange={(_, option) => vm.setField("outcomeType", (option?.key || "Pending") as RmaOutcome)}
              errorMessage={vm.fieldErrors.outcomeType}
            />
            <TextField label="Mã SR hãng (không bắt buộc khi nháp)" value={vm.draft.vendorSrNumber} onChange={(_, value) => vm.setField("vendorSrNumber", value || "")} errorMessage={vm.fieldErrors.vendorSrNumber} />
            <TextField label="Mã RMA hãng (không bắt buộc khi nháp)" value={vm.draft.vendorRmaNumber} onChange={(_, value) => vm.setField("vendorRmaNumber", value || "")} />
            <TextField label="Ghi chú" multiline rows={3} value={vm.draft.notes} onChange={(_, value) => vm.setField("notes", value || "")} styles={{ root: { gridColumn: "1 / -1" } }} />
            {vm.canBackfill && <>
              <Dropdown
                id="rma-targetStatus"
                label="Nhập bù đến trạng thái"
                selectedKey={vm.draft.targetStatus}
                options={availableBackfillStatusOptions}
                onChange={(_, option) => vm.setField(
                  "targetStatus",
                  (option?.key || "Draft") as IRmaBackfillCommand["targetStatus"],
                )}
                errorMessage={vm.fieldErrors.targetStatus}
              />
              {targetRank > 0 && <TextField
                id="rma-backfillReason"
                label="Lý do nhập bù"
                required
                value={vm.draft.backfillReason}
                onChange={(_, value) => vm.setField("backfillReason", value || "")}
                errorMessage={vm.fieldErrors.backfillReason}
              />}
              {targetRank >= 1 && <TextField label="Ngày gửi hãng" type="date" required value={vm.draft.submittedToVendorAt} onChange={(_, value) => vm.setField("submittedToVendorAt", value || "")} errorMessage={vm.fieldErrors.submittedToVendorAt} />}
              {targetRank >= 2 && <TextField label="Ngày hãng bắt đầu xử lý" type="date" required value={vm.draft.vendorProcessingAt} onChange={(_, value) => vm.setField("vendorProcessingAt", value || "")} errorMessage={vm.fieldErrors.vendorProcessingAt} />}
              {targetRank >= 3 && <TextField label="Ngày nhận thiết bị tốt" type="date" required value={vm.draft.goodDeviceReceivedAt} onChange={(_, value) => vm.setField("goodDeviceReceivedAt", value || "")} errorMessage={vm.fieldErrors.goodDeviceReceivedAt} />}
              {targetRank >= 3 && vm.draft.outcomeType === "Replacement" && <TextField label="Serial thiết bị mới" required value={vm.draft.newSerialCandidate} onChange={(_, value) => vm.setField("newSerialCandidate", value || "")} errorMessage={vm.fieldErrors.newSerialCandidate} />}
              {targetRank >= 4 && <TextField label="Ngày lắp đặt/xác minh" type="date" required value={vm.draft.customerInstalledAt} onChange={(_, value) => vm.setField("customerInstalledAt", value || "")} errorMessage={vm.fieldErrors.customerInstalledAt} />}
              {targetRank >= 5 && vm.draft.outcomeType === "Replacement" && <TextField label="Ngày nhận thiết bị lỗi" type="date" required value={vm.draft.defectiveDeviceReceivedAt} onChange={(_, value) => vm.setField("defectiveDeviceReceivedAt", value || "")} errorMessage={vm.fieldErrors.defectiveDeviceReceivedAt} />}
              {targetRank >= 6 && vm.draft.outcomeType === "Replacement" && <TextField label="Ngày trả thiết bị lỗi" type="date" required value={vm.draft.defectiveDeviceReturnedAt} onChange={(_, value) => vm.setField("defectiveDeviceReturnedAt", value || "")} errorMessage={vm.fieldErrors.defectiveDeviceReturnedAt} />}
              {vm.fieldErrors.backfillDates && <Text styles={{ root: { color: "#a4262c", gridColumn: "1 / -1" } }}>{vm.fieldErrors.backfillDates}</Text>}
            </>}
            {vm.draft.outcomeType === "Replacement" && (
              <MessageBar messageBarType={MessageBarType.info} styles={{ root: { gridColumn: "1 / -1" } }}>
                Serial thiết bị mới sẽ bắt buộc tại mốc “Nhận thiết bị tốt”; các mốc tương lai hiện để trống.
              </MessageBar>
            )}
            <MessageBar messageBarType={MessageBarType.info} styles={{ root: { gridColumn: "1 / -1" } }}>
              Tạo RMA không tự chuyển Ticket sang Waiting và không tự tạm dừng SLA.
            </MessageBar>
          </div>
        )}
      </Panel>
      <Dialog
        hidden={!showCloseConfirm}
        onDismiss={() => setShowCloseConfirm(false)}
        dialogContentProps={{ type: DialogType.normal, title: "Bỏ nội dung đang nhập?", subText: "Các thay đổi chưa lưu trong biểu mẫu RMA sẽ bị mất." }}
      >
        <DialogFooter>
          <PrimaryButton text="Bỏ thay đổi" onClick={() => { setShowCloseConfirm(false); props.onDismiss(); }} />
          <DefaultButton text="Tiếp tục nhập" onClick={() => setShowCloseConfirm(false)} />
        </DialogFooter>
      </Dialog>
    </>
  );
};
