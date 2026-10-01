import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog, CustomTextField, DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { SidePanel } from "@core/ui/SidePanel";
import { Spinner } from "@core/ui/Spinner";
import { formatSupportDataAccessMessage } from "@features/supportCore";

import type { IRmaActor } from "../domain/RmaCommands";
import type { RmaOutcome } from "../domain/RmaTypes";
import type { RmaCaseService } from "../services/RmaCaseService";
import type { RmaBulkCreateService } from "../services/RmaBulkCreateService";
import type { RmaWorkflowService } from "../services/RmaWorkflowService";
import { useRmaCreateVM } from "../viewmodels/useRmaCreateVM";
import { RmaDeviceMultiSelect } from "./RmaDeviceMultiSelect";
import styles from "../styles/RmaForms.module.scss";

export interface IRmaCreatePanelProps {
  readonly isOpen: boolean;
  readonly ticketId: number;
  readonly actor: IRmaActor;
  readonly service: Pick<RmaCaseService, "prepareCreate" | "searchCreateDevices" | "create">;
  readonly bulkService?: Pick<RmaBulkCreateService, "createMany">;
  readonly workflow?: Pick<RmaWorkflowService, "backfill">;
  readonly canCorrect?: boolean;
  readonly onDismiss: () => void;
  readonly onCreated?: (rmaCaseId: number) => void;
  readonly onOpenDetail?: (rmaCaseId: number) => void;
}

const outcomeOptions = [
  { value: "Pending", label: "Chưa xác định" },
  { value: "Repair", label: "Sửa chữa" },
  { value: "Replacement", label: "Thay thế" },
];

const disabledMessages: Readonly<Record<string, string>> = {
  RMA_PERMISSION_DENIED: formatSupportDataAccessMessage("RMA"),
  RMA_TICKET_TYPE_NOT_SUPPORTED: "Phiếu này không hỗ trợ tạo RMA. Chỉ phiếu loại Sự cố (Incident) mới được tạo RMA.",
  RMA_TICKET_TERMINAL: "Ticket đã kết thúc nên không thể tạo RMA.",
  RMA_TICKET_NOT_IN_PROGRESS: "Ticket chưa bắt đầu xử lý nên chưa thể tạo RMA.",
  RMA_TICKET_SCOPE_INCOMPLETE: "Ticket chưa đủ Khách hàng/Dự án để tạo RMA.",
  RMA_ACTIVE_CASE_EXISTS: "Thiết bị đã có hồ sơ RMA đang hoạt động.",
};

export const RmaCreatePanel: React.FC<IRmaCreatePanelProps> = (props) => {
  const vm = useRmaCreateVM({
    isOpen: props.isOpen,
    ticketId: props.ticketId,
    actor: props.actor,
    service: props.service,
    bulkService: props.bulkService,
    workflow: props.workflow,
    canCorrect: props.canCorrect,
    onSuccess: props.onCreated,
  });
  const [showCloseConfirm, setShowCloseConfirm] = React.useState(false);

  const requestDismiss = (): void => {
    if (vm.isSubmitting) return;
    if (vm.isDirty && vm.state !== "success") {
      setShowCloseConfirm(true);
      return;
    }
    props.onDismiss();
  };

  const source = vm.prepared?.source;
  const ticketDeviceOption = vm.prepared?.deviceOptions.find((item) => item.isTicketDevice);

  const disabledMessage = vm.disabledReason
    ? disabledMessages[vm.disabledReason] || vm.disabledReason
    : undefined;

  const ownerOptions = (vm.prepared?.owners || []).map((item) => ({
    value: String(item.id),
    label: item.displayName,
    subtitle: item.email,
  }));

  const vendorOptions = (vm.prepared?.vendors || []).map((item) => ({
    value: String(item.id),
    label: item.name,
  }));

  const footer = vm.state === "loading" || vm.state === "success" ? null : (
    <div className={styles.createFooterActions}>
      <ActionButton
        disabled={vm.isSubmitting}
        iconName="Cancel"
        label="Hủy"
        onClick={requestDismiss}
        variant="ghost"
      />
      <ActionButton
        disabled={vm.isSubmitting || vm.state !== "ready" || Boolean(vm.disabledReason)}
        iconName="Repair"
        label={vm.isSubmitting
          ? "Đang tạo..."
          : vm.mode === "multiple"
            ? `Tạo ${vm.selectedDeviceIds.length} RMA`
            : vm.selectedDevice?.serialNumber ? `Tạo RMA cho ${vm.selectedDevice.serialNumber}` : "Tạo RMA"}
        loading={vm.isSubmitting}
        onClick={() => void vm.submit()}
        variant="full"
      />
    </div>
  );

  return (
    <React.Fragment>
      <SidePanel
        allowFullscreen
        footer={footer}
        headerIcon="Repair"
        isBlocking={vm.isDirty || vm.isSubmitting}
        isOpen={props.isOpen}
        onClose={requestDismiss}
        onCloseAttempt={requestDismiss}
        title="Tạo hồ sơ RMA"
        width="extra-wide"
      >
        {vm.state !== "loading" && <div className={styles.context}>
          <span>BIỂU MẪU MỘT TRANG</span>
          <p>Khai báo đầy đủ hồ sơ bảo hành thiết bị RMA gắn với phiếu yêu cầu kỹ thuật.</p>
        </div>}

        {vm.state === "loading" && (
          <div aria-live="polite" className={styles.loadingState} role="status">
            <Spinner label="Đang tải thông tin tạo RMA..." size="large" />
          </div>
        )}
        {vm.state === "error" && (
          <div style={{ marginBottom: 16, display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
            <InlineAlert message={vm.error || "Đã xảy ra lỗi khi kiểm tra điều kiện tạo RMA."} type="error" />
            <ActionButton
              iconName="Refresh"
              label="Thử lại"
              onClick={() => void vm.retry()}
              size="small"
              variant="ghost"
            />
          </div>
        )}
        {disabledMessage && (
          <div style={{ marginBottom: 16 }}>
            <InlineAlert message={disabledMessage} type="warning" />
          </div>
        )}
        {vm.error && vm.state !== "error" && (
          <div style={{ marginBottom: 16 }}>
            <InlineAlert message={vm.error} type="error" />
          </div>
        )}
        {vm.mode === "multiple" && vm.isSubmitting && vm.progress && vm.bulkResults.length === 0 && (
          <div aria-live="polite" className={styles.infoBox} role="status">
            Đang tạo {vm.progress.completed}/{vm.progress.total} hồ sơ RMA
          </div>
        )}

        {vm.validationSummary.length > 0 && (
          <div aria-label="Tóm tắt lỗi biểu mẫu" className={styles.validationSummary}>
            <InlineAlert message="Vui lòng kiểm tra các trường sau." type="error" />
            <ul>
              {Object.entries(vm.fieldErrors).map(([field, message]) => (
                <li key={field}>{message}</li>
              ))}
            </ul>
          </div>
        )}

        {vm.mode === "multiple" && vm.bulkResults.length > 0 ? (
          <div className={styles.formSections}>
            <section className={styles.formSection}>
              <div className={styles.sectionHeader}>
                <h3>{vm.resultState === "partial-success" ? "Đã tạo một phần" : vm.resultState === "success" ? "Đã tạo thành công" : "Chưa tạo được RMA"}</h3>
                <p>Kết quả được ghi nhận riêng cho từng thiết bị.</p>
              </div>
              {vm.progress && <div aria-live="polite" className={styles.infoBox} role="status">Đã xử lý {vm.progress.completed}/{vm.progress.total} hồ sơ RMA</div>}
              <div className={styles.resultRows}>
                {vm.bulkResults.map((result: any) => {
                  const option = vm.prepared?.deviceOptions.find((item: any) => item.device.id === result.deviceId);
                  return (
                    <div className={styles.resultRow} key={result.deviceId}>
                      <div><strong>{option?.device.serialNumber || result.deviceId}</strong><span>{result.kind === "failed" ? result.message : result.rmaCase.code}</span></div>
                      {result.kind !== "failed" && props.onOpenDetail && <ActionButton iconName="OpenInNewWindow" label="Mở chi tiết" onClick={() => props.onOpenDetail?.(result.rmaCase.id)} size="small" variant="ghost" />}
                    </div>
                  );
                })}
              </div>
              {vm.resultState !== "success" && <ActionButton iconName="Refresh" label="Thử lại các thiết bị lỗi" onClick={() => void vm.retryFailed()} variant="full" />}
            </section>
          </div>
        ) : vm.state !== "loading" && vm.state !== "success" ? (
          <div className={styles.formSections}>
            {/* Section 1: Ngữ cảnh phiếu yêu cầu */}
            <section className={styles.formSection}>
              <div className={styles.sectionHeader}>
                <h3>Ngữ cảnh phiếu yêu cầu</h3>
                <p>Thông tin liên kết từ phiếu yêu cầu kỹ thuật đang xử lý.</p>
              </div>
              <div className={styles.formGrid}>
                <CustomTextField
                  label="Ticket"
                  readOnly
                  value={source?.ticketCode || String(props.ticketId)}
                />
                <CustomTextField
                  label="Khách hàng"
                  readOnly
                  value={source?.customerCode || (source ? String(source.customerId) : "")}
                />
                <div className={styles.fullWidth}>
                  <CustomTextField
                    label="Dự án"
                    readOnly
                    value={source?.projectCode || (source ? String(source.projectId) : "")}
                  />
                </div>
              </div>
            </section>

            <section className={styles.formSection}>
              <div className={styles.sectionHeader}><h3>Cách tạo hồ sơ</h3><p>Chọn tạo một hồ sơ hoặc nhiều hồ sơ RMA độc lập.</p></div>
              <div aria-label="Cách tạo hồ sơ RMA" className={styles.modeSelector} role="radiogroup">
                <label><input checked={vm.mode === "single"} name="rma-create-mode" onChange={() => vm.setMode("single")} type="radio" /> Một thiết bị</label>
                <label><input checked={vm.mode === "multiple"} name="rma-create-mode" onChange={() => vm.setMode("multiple")} type="radio" /> Nhiều thiết bị</label>
              </div>
              {vm.projectDevicesState === "loading" && (
                <div aria-live="polite" className={styles.infoBox} role="status">Đang tìm thiết bị trong dự án...</div>
              )}
              {vm.projectDevicesState === "error" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
                  <InlineAlert message={vm.projectDevicesError || "Không thể tìm thiết bị trong dự án."} type="error" />
                  <span>Thay đổi từ khóa để thử lại.</span>
                </div>
              )}
            </section>

            {vm.prepared?.existingTicketRmas.length > 0 && (
              <section className={styles.formSection}>
                <div className={styles.sectionHeader}><h3>RMA đã có của Ticket</h3><p>Thông tin tham chiếu để tránh tạo nhầm hồ sơ.</p></div>
                <div className={styles.existingRmaRows}>
                  {vm.prepared.existingTicketRmas.map((item: any) => <div className={styles.existingRmaRow} key={item.id}><strong>{item.code}</strong><span>{item.oldSerialSnapshot}</span><span>{item.status}</span></div>)}
                </div>
              </section>
            )}

            {/* Section 2: Thiết bị & Phụ trách kỹ thuật */}
            <section className={styles.formSection}>
              <div className={styles.sectionHeader}>
                <h3>Thiết bị & Đơn vị phụ trách</h3>
                <p>Chọn thiết bị cần bảo hành và nhân sự kỹ thuật tiếp nhận.</p>
              </div>
              {vm.mode === "multiple" ? (
                <React.Fragment>
                  <RmaDeviceMultiSelect
                    deviceOptions={vm.prepared?.deviceOptions || []}
                    filteredOptions={vm.filteredDeviceOptions}
                    onOpenExistingRma={props.onOpenDetail}
                    onSearchChange={vm.setDeviceSearch}
                    onToggle={vm.toggleDevice}
                    search={vm.deviceSearch}
                    searchLoading={vm.projectDevicesState === "loading"}
                    selectedDeviceIds={vm.selectedDeviceIds}
                    bulkItemDrafts={vm.bulkItemDrafts}
                    onBulkItemFieldChange={vm.setBulkItemField}
                  />
                  <div className={styles.formGrid} style={{ marginTop: 16 }}>
                    <DropdownField error={vm.fieldErrors.ownerId} label="Người phụ trách" onChange={(value) => vm.setField("ownerId", value ? Number(value) : undefined)} options={ownerOptions} placeholder="Chọn người phụ trách" required searchable value={vm.draft.ownerId ? String(vm.draft.ownerId) : ""} />
                  </div>
                </React.Fragment>
              ) : <div className={styles.formGrid}>
                <div className={styles.ticketDeviceLabel}>Thiết bị của Ticket</div>
                <CustomTextField
                  label="Tên thiết bị cũ"
                  readOnly
                  required
                  value={vm.selectedDevice?.name || ticketDeviceOption?.device.name || vm.selectedDevice?.code || ticketDeviceOption?.device.code || ""}
                />
                <CustomTextField
                  label="Serial cũ"
                  readOnly
                  required
                  value={vm.selectedDevice?.serialNumber || ticketDeviceOption?.device.serialNumber || ""}
                />
                <CustomTextField
                  label="Tên thiết bị mới"
                  readOnly
                  value={vm.selectedDevice?.name || ticketDeviceOption?.device.name || vm.selectedDevice?.code || ticketDeviceOption?.device.code || ""}
                />
                <CustomTextField
                  error={vm.fieldErrors.newSerialCandidate}
                  label="SN mới"
                  onChange={(value) => vm.setField("newSerialCandidate", value)}
                  placeholder="Nhập SN mới nếu đã nhận được từ hãng"
                  value={vm.draft.newSerialCandidate}
                />
                <CustomTextField
                  error={vm.fieldErrors.vendorRmaNumber}
                  label="Mã RMA"
                  onChange={(value) => vm.setField("vendorRmaNumber", value)}
                  required
                  value={vm.draft.vendorRmaNumber}
                />
                <CustomTextField
                  error={vm.fieldErrors.vendorSrNumber}
                  label="Mã SR"
                  onChange={(value) => vm.setField("vendorSrNumber", value)}
                  required
                  value={vm.draft.vendorSrNumber}
                />
                <DropdownField
                  error={vm.fieldErrors.ownerId}
                  label="Người phụ trách"
                  onChange={(value) => vm.setField("ownerId", value ? Number(value) : undefined)}
                  options={ownerOptions}
                  placeholder="Chọn người phụ trách"
                  required
                  searchable
                  value={vm.draft.ownerId ? String(vm.draft.ownerId) : ""}
                />
                <DropdownField
                  error={vm.fieldErrors.vendorId}
                  label="Hãng bảo hành"
                  onChange={(value) => vm.setField("vendorId", value ? Number(value) : undefined)}
                  options={vendorOptions}
                  placeholder="Chọn hãng bảo hành"
                  required
                  searchable
                  value={vm.draft.vendorId ? String(vm.draft.vendorId) : ""}
                />
              </div>}
            </section>

            {/* Section 3: Kế hoạch bảo hành & Thông tin hãng */}
            <section className={styles.formSection}>
              <div className={styles.sectionHeader}>
                <h3>Kế hoạch bảo hành & Thông tin hãng</h3>
                <p>Thời gian tiếp nhận, định hướng xử lý và mã số theo dõi từ hãng.</p>
              </div>
              <div className={styles.formGrid}>
                <CustomTextField
                  error={vm.fieldErrors.rmaCreatedAt}
                  label="Ngày tạo RMA"
                  onChange={(value) => vm.setField("rmaCreatedAt", value)}
                  required
                  type="date"
                  value={vm.draft.rmaCreatedAt}
                />
                <DropdownField
                  error={vm.fieldErrors.outcomeType}
                  label="Kết quả dự kiến"
                  onChange={(value) => vm.setField("outcomeType", (value || "Pending") as RmaOutcome)}
                  options={outcomeOptions}
                  value={vm.draft.outcomeType || "Pending"}
                />
                <div className={styles.fullWidth}>
                  <CustomTextField
                    label="Ghi chú"
                    multiline
                    onChange={(value) => vm.setField("notes", value)}
                    rows={3}
                    value={vm.draft.notes}
                  />
                </div>
              </div>
            </section>

            {/* Lưu ý nghiệp vụ */}
            {vm.draft.outcomeType === "Replacement" && (
              <div className={styles.infoBox}>
                Serial thiết bị mới bắt buộc tại mốc “Nhận thiết bị tốt”. Device mới được hệ thống tạo khi xác nhận “Lắp đặt &amp; xác minh”.
              </div>
            )}
            <div className={styles.infoBox}>
              Tạo RMA không tự chuyển Ticket sang Waiting và không tự tạm dừng SLA.
            </div>
          </div>
        ) : null}
      </SidePanel>

      <ConfirmDialog
        cancelDisabled={vm.isSubmitting}
        confirmDisabled={vm.isSubmitting}
        confirmLabel="Bỏ thay đổi"
        open={showCloseConfirm}
        subText="Các thay đổi chưa lưu trong biểu mẫu RMA sẽ bị mất."
        title="Bỏ nội dung đang nhập?"
        onCancel={() => setShowCloseConfirm(false)}
        onConfirm={() => {
          setShowCloseConfirm(false);
          props.onDismiss();
        }}
      />
      <ConfirmDialog
        cancelDisabled={vm.isSubmitting}
        confirmDisabled={vm.isSubmitting}
        confirmLabel={vm.confirmation ? `Tạo ${vm.confirmation.caseCount} RMA` : "Tạo RMA"}
        open={Boolean(vm.confirmation)}
        subText={vm.confirmation ? `Ticket ${vm.confirmation.ticketCode}. Các serial: ${vm.confirmation.serials.join(", ")}. Mỗi thiết bị nhận một mã RMA riêng.` : ""}
        title={vm.confirmation?.mode === "single" ? "Xác nhận chọn thiết bị khác" : "Xác nhận tạo nhiều hồ sơ RMA"}
        onCancel={vm.cancelConfirmation}
        onConfirm={() => void vm.confirmSubmit()}
      />
      <ConfirmDialog
        confirmLabel="Chuyển sang một thiết bị"
        open={vm.discardSelectionConfirmation}
        subText="Các thiết bị ngoài lựa chọn đầu tiên sẽ được bỏ khỏi biểu mẫu."
        title="Bỏ các thiết bị đã chọn thêm?"
        onCancel={vm.cancelDiscardSelections}
        onConfirm={vm.confirmDiscardSelections}
      />
    </React.Fragment>
  );
};
