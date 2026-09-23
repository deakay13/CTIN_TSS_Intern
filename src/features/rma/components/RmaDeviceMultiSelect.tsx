import * as React from "react";
import { Icon } from "@fluentui/react";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import { Spinner } from "@core/ui/Spinner";

import type { IRmaCreateDeviceOption, RmaCreateDeviceBlockReason } from "../services/RmaCaseService";
import styles from "../styles/RmaForms.module.scss";

export interface IRmaDeviceMultiSelectProps {
  readonly deviceOptions: readonly IRmaCreateDeviceOption[];
  readonly filteredOptions: readonly IRmaCreateDeviceOption[];
  readonly selectedDeviceIds: readonly number[];
  readonly bulkItemDrafts: Readonly<Record<number, {
    readonly vendorSrNumber: string;
    readonly vendorRmaNumber: string;
  }>>;
  readonly search: string;
  readonly searchLoading?: boolean;
  readonly onSearchChange: (value: string) => void;
  readonly onToggle: (deviceId: number) => void;
  readonly onBulkItemFieldChange: (
    deviceId: number,
    field: "vendorSrNumber" | "vendorRmaNumber",
    value: string,
  ) => void;
  readonly onOpenExistingRma?: (rmaCaseId: number) => void;
}

const reasonText: Readonly<Record<RmaCreateDeviceBlockReason, string>> = {
  DEVICE_NOT_OPERATING: "Thiết bị không ở trạng thái hoạt động",
  DEVICE_SERIAL_MISSING: "Thiết bị chưa có serial hợp lệ",
  DEVICE_VENDOR_MISSING: "Thiết bị chưa có hãng bảo hành hoạt động",
  ACTIVE_RMA_EXISTS: "Đã có RMA đang hoạt động",
  DEVICE_PROJECT_MISMATCH: "Thiết bị không còn thuộc dự án của Ticket",
};

const PAGE_SIZE = 50;

export const RmaDeviceMultiSelect: React.FC<IRmaDeviceMultiSelectProps> = (props) => {
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);
  React.useEffect(() => setVisibleCount(PAGE_SIZE), [props.search]);

  const eligibleCount = props.deviceOptions.filter((item) => item.eligible).length;
  const selectedIds = new Set(props.selectedDeviceIds);
  const selectedOptions = props.deviceOptions.filter((item) => selectedIds.has(item.device.id));
  const matchingOptions = props.filteredOptions.filter((item) => !selectedIds.has(item.device.id));
  const visibleMatchingOptions = matchingOptions.slice(0, visibleCount);
  const visibleOptions = [...selectedOptions, ...visibleMatchingOptions];

  return (
    <div className={styles.deviceSelector}>
      <div className={styles.deviceSelectorToolbar}>
        <div aria-label="Tìm thiết bị" className={styles.deviceSearch}>
          <SearchBox
            loading={props.searchLoading}
            onChange={props.onSearchChange}
            placeholder="Tìm theo mã, serial hoặc tên thiết bị"
            value={props.search}
          />
        </div>
      </div>

      <div className={styles.deviceSelectionSummary}>
        <strong>{props.selectedDeviceIds.length}/{eligibleCount} thiết bị đã chọn</strong>
      </div>

      <div aria-label="Danh sách thiết bị" className={styles.deviceRows} role="list">
        {selectedOptions.length > 0 && (
          <div className={styles.deviceGroupTitle}>Thiết bị đã chọn</div>
        )}
        {visibleOptions.map((option) => {
          const device = option.device;
          const selected = props.selectedDeviceIds.indexOf(device.id) >= 0;
          return (
            <div
              aria-disabled={!option.eligible}
              className={`${styles.deviceRow} ${!option.eligible ? styles.deviceRowDisabled : ""}`}
              data-device-id={device.id}
              key={device.id}
              onClick={() => { if (option.eligible) props.onToggle(device.id); }}
              role="listitem"
            >
              <CustomCheckbox
                ariaLabel={`Chọn thiết bị ${device.serialNumber || device.code}`}
                checked={selected}
                disabled={!option.eligible}
                onChange={() => props.onToggle(device.id)}
              />
              <div className={styles.deviceRowContent}>
                <div className={styles.deviceRowTitle}>
                  <strong>{device.code}</strong>
                  {option.isTicketDevice && <span className={styles.ticketDeviceBadge}>Thiết bị của Ticket</span>}
                </div>
                <div className={styles.deviceRowMeta}>
                  {[device.name, device.vendorName].filter(Boolean).join(" · ") || "Chưa có thông tin mô tả"}
                </div>
                {selected && (
                  <div className={styles.deviceRowFields} onClick={(event) => event.stopPropagation()}>
                    <label>
                      <span>SR</span>
                      <input
                        aria-label={`Mã SR hãng cho serial ${device.serialNumber || device.code}`}
                        onChange={(event) => props.onBulkItemFieldChange(device.id, "vendorSrNumber", event.target.value)}
                        placeholder="Nhập mã SR hãng"
                        type="text"
                        value={props.bulkItemDrafts[device.id]?.vendorSrNumber || ""}
                      />
                    </label>
                    <label>
                      <span>RMA</span>
                      <input
                        aria-label={`Mã RMA hãng cho serial ${device.serialNumber || device.code}`}
                        onChange={(event) => props.onBulkItemFieldChange(device.id, "vendorRmaNumber", event.target.value)}
                        placeholder="Nhập mã RMA hãng"
                        type="text"
                        value={props.bulkItemDrafts[device.id]?.vendorRmaNumber || ""}
                      />
                    </label>
                  </div>
                )}
                {!option.eligible && option.disabledReason && (
                  <div className={styles.deviceBlockedReason}>
                    <Icon iconName="Blocked" />
                    <span>{reasonText[option.disabledReason]}</span>
                    {option.existingRmaCaseId && props.onOpenExistingRma && (
                      <button onClick={() => props.onOpenExistingRma?.(option.existingRmaCaseId as number)} type="button">
                        Mở RMA hiện có
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {props.search.trim().length < 2 && (
          <div className={styles.deviceEmpty}>
            Nhập ít nhất 2 ký tự để tìm thêm thiết bị trong dự án.
          </div>
        )}
        {props.search.trim().length >= 2 && props.searchLoading && (
          <div aria-live="polite" className={styles.deviceEmpty} role="status">
            <Spinner label="Đang tìm thiết bị..." size="small" />
          </div>
        )}
        {props.search.trim().length >= 2 && !props.searchLoading
          && visibleMatchingOptions.length === 0 && props.filteredOptions.length === 0 && (
          <div className={styles.deviceEmpty}>Không có thiết bị phù hợp.</div>
        )}
      </div>

      {visibleCount < matchingOptions.length && (
        <button
          className={styles.loadMoreDevices}
          onClick={() => setVisibleCount((current) => current + PAGE_SIZE)}
          type="button"
        >
          Hiển thị thêm
        </button>
      )}
    </div>
  );
};

export default RmaDeviceMultiSelect;
