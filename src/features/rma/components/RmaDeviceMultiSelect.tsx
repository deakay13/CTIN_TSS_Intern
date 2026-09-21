import * as React from "react";
import { Icon } from "@fluentui/react";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import SearchBox from "@core/ui/SearchBox/SearchBox";

import type { IRmaCreateDeviceOption, RmaCreateDeviceBlockReason } from "../services/RmaCaseService";
import styles from "../styles/RmaForms.module.scss";

export interface IRmaDeviceMultiSelectProps {
  readonly deviceOptions: readonly IRmaCreateDeviceOption[];
  readonly filteredOptions: readonly IRmaCreateDeviceOption[];
  readonly selectedDeviceIds: readonly number[];
  readonly search: string;
  readonly includeUnavailable: boolean;
  readonly onSearchChange: (value: string) => void;
  readonly onIncludeUnavailableChange: (value: boolean) => void;
  readonly onToggle: (deviceId: number) => void;
  readonly onSelectAll: () => void;
  readonly onClear: () => void;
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
  React.useEffect(() => setVisibleCount(PAGE_SIZE), [props.search, props.includeUnavailable]);

  const eligibleCount = props.deviceOptions.filter((item) => item.eligible).length;
  const visibleOptions = props.filteredOptions.slice(0, visibleCount);

  return (
    <div className={styles.deviceSelector}>
      <div className={styles.deviceSelectorToolbar}>
        <div aria-label="Tìm thiết bị" className={styles.deviceSearch}>
          <SearchBox
            onChange={props.onSearchChange}
            placeholder="Tìm theo mã, serial hoặc tên thiết bị"
            value={props.search}
          />
        </div>
        <label className={styles.includeUnavailable}>
          <CustomCheckbox
            ariaLabel="Hiển thị thiết bị không đủ điều kiện"
            checked={props.includeUnavailable}
            onChange={(_, checked) => props.onIncludeUnavailableChange(Boolean(checked))}
          />
          <span>Hiển thị thiết bị không đủ điều kiện</span>
        </label>
      </div>

      <div className={styles.deviceSelectionSummary}>
        <strong>{props.selectedDeviceIds.length}/{eligibleCount} thiết bị đã chọn</strong>
        <div className={styles.deviceSelectionActions}>
          <button data-action="select-all" onClick={props.onSelectAll} type="button">
            Chọn tất cả kết quả hợp lệ đang lọc
          </button>
          <button onClick={props.onClear} type="button">Bỏ chọn tất cả</button>
        </div>
      </div>

      <div aria-label="Danh sách thiết bị" className={styles.deviceRows} role="list">
        {visibleOptions.map((option) => {
          const device = option.device;
          const selected = props.selectedDeviceIds.indexOf(device.id) >= 0;
          return (
            <div
              aria-disabled={!option.eligible}
              className={`${styles.deviceRow} ${!option.eligible ? styles.deviceRowDisabled : ""}`}
              data-device-id={device.id}
              key={device.id}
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
                  <span>· {device.serialNumber || "Chưa có serial"}</span>
                  {option.isTicketDevice && <span className={styles.ticketDeviceBadge}>Thiết bị của Ticket</span>}
                </div>
                <div className={styles.deviceRowMeta}>
                  {[device.name, device.vendorName].filter(Boolean).join(" · ") || "Chưa có thông tin mô tả"}
                </div>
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
        {visibleOptions.length === 0 && <div className={styles.deviceEmpty}>Không có thiết bị phù hợp.</div>}
      </div>

      {visibleCount < props.filteredOptions.length && (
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
