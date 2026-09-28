import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";

import { cx } from "@core/helper/cx";
import { useDebounce } from "@core/hooks";
import {
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from "@features/supportCore";
import controlStyles from "@core/ui/styles/FormControls.module.scss";
import type { ITicketDeviceOption } from "./TicketScopeFields";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketSerialPickerProps {
  value: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  status?: "idle" | "checking" | "found" | "notFound" | "error";
  loadOptions(keyword: string): Promise<readonly ITicketDeviceOption[]>;
  onInputChange(value: string): void;
  onCommit(serialNumber: string): void;
}

const MIN_SEARCH_LENGTH = 3;
const MAX_RESULT_COUNT = 20;
const MAX_RECENT_SERIAL_COUNT = 5;
const RECENT_SERIAL_STORAGE_KEY = "ctin-tss.ticket.recent-serials";

interface IRecentSerial {
  serial: string;
  label?: string;
}

const readRecentSerials = (): IRecentSerial[] => {
  try {
    const raw = window.sessionStorage.getItem(RECENT_SERIAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const recentSerials = parsed.reduce<IRecentSerial[]>((items, entry) => {
      if (!entry || typeof entry !== "object") return items;
      const candidate = entry as { serial?: unknown; label?: unknown };
      const serial = typeof candidate.serial === "string" ? candidate.serial.trim() : "";
      if (!serial || items.some((item) => item.serial.toLocaleLowerCase() === serial.toLocaleLowerCase())) return items;
      const label = typeof candidate.label === "string" ? candidate.label.trim() : "";
      items.push(label ? { serial, label } : { serial });
      return items;
    }, []);
    return recentSerials.slice(0, MAX_RECENT_SERIAL_COUNT);
  } catch {
    return [];
  }
};

const rememberRecentSerial = (serial: string, label?: string): IRecentSerial[] => {
  const normalizedLabel = label?.trim();
  const recentSerials = [
    normalizedLabel ? { serial, label: normalizedLabel } : { serial },
    ...readRecentSerials().filter((item) => item.serial.toLocaleLowerCase() !== serial.toLocaleLowerCase()),
  ].slice(0, MAX_RECENT_SERIAL_COUNT);

  try {
    window.sessionStorage.setItem(RECENT_SERIAL_STORAGE_KEY, JSON.stringify(recentSerials));
  } catch {
    // The picker still works when browser storage is unavailable.
  }
  return recentSerials;
};

const getSearchHelperText = (searchLength: number): string => {
  if (searchLength === 0) return "Nhập ít nhất 3 ký tự để lọc số sê-ri.";
  const remaining = MIN_SEARCH_LENGTH - searchLength;
  return `Cần nhập thêm ${remaining} ký tự để tìm số sê-ri.`;
};

export const TicketSerialPicker: React.FC<ITicketSerialPickerProps> = ({
  value,
  disabled = false,
  required = false,
  error,
  status = "idle",
  loadOptions,
  onInputChange,
  onCommit,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [options, setOptions] = React.useState<readonly ITicketDeviceOption[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const [reloadToken, setReloadToken] = React.useState(0);
  const [recentSerials, setRecentSerials] = React.useState<IRecentSerial[]>(readRecentSerials);
  const requestRef = React.useRef(0);
  const loadOptionsRef = React.useRef(loadOptions);
  const controlRef = React.useRef<HTMLButtonElement>(null);
  loadOptionsRef.current = loadOptions;
  const inputIdRef = React.useRef(`ticket-serial-${Math.random().toString(36).slice(2)}`);
  // Below the minimum length the result list clears instantly (no network call to
  // wait on); only a search long enough to actually query SharePoint is debounced.
  const debouncedSearchTerm = useDebounce(searchTerm, searchTerm.trim().length >= MIN_SEARCH_LENGTH ? 300 : 0);

  React.useEffect(() => {
    const requestId = ++requestRef.current;
    const keyword = debouncedSearchTerm.trim();
    if (!isOpen || disabled || keyword.length < MIN_SEARCH_LENGTH) {
      setOptions([]);
      setIsLoading(false);
      setLoadError(undefined);
      return;
    }
    setIsLoading(true);
    setLoadError(undefined);
    void loadOptionsRef.current(keyword).then((loaded) => {
      if (requestRef.current === requestId) setOptions(loaded.slice(0, MAX_RESULT_COUNT));
    }).catch((error) => {
      if (requestRef.current === requestId) {
        setOptions([]);
        setLoadError(isSupportDataAccessError(error)
          ? toSupportDataAccessMessage(error, "Không thể tải danh sách số sê-ri. Vui lòng thử lại.", "Thiết bị")
          : "Không thể tải danh sách số sê-ri. Vui lòng thử lại.");
      }
    }).finally(() => {
      if (requestRef.current === requestId) setIsLoading(false);
    });
  }, [disabled, isOpen, reloadToken, debouncedSearchTerm]);

  const commit = (serialNumber: string, label?: string): void => {
    const normalized = serialNumber.trim();
    if (!normalized) return;
    onInputChange(normalized);
    setRecentSerials(rememberRecentSerial(normalized, label));
    requestRef.current += 1;
    setIsOpen(false);
    setSearchTerm("");
    setOptions([]);
    setLoadError(undefined);
    onCommit(normalized);
  };

  const close = (): void => {
    requestRef.current += 1;
    setIsOpen(false);
    setSearchTerm("");
    setOptions([]);
    setLoadError(undefined);
  };

  /**
   * Clear only the current form selection.  Recent serials are suggestions,
   * not persisted ticket data, so they remain available after clearing while
   * the parent ViewModel invalidates the old lookup and scope mapping.
   */
  const clearSelection = (): void => {
    if (disabled || !value) return;
    requestRef.current += 1;
    setIsOpen(false);
    setSearchTerm("");
    setOptions([]);
    setLoadError(undefined);
    onInputChange("");
  };

  const toggle = (): void => {
    if (disabled || status === "checking") return;
    if (isOpen) {
      close();
      return;
    }
    requestRef.current += 1;
    setSearchTerm("");
    setOptions([]);
    setLoadError(undefined);
    setRecentSerials(readRecentSerials());
    setIsOpen(true);
  };

  return (
    <div className={controlStyles.fieldGroup}>
      <label className={controlStyles.fieldLabel} htmlFor={inputIdRef.current}>Số sê-ri {required ? <span aria-hidden="true" style={{ color: "#a4262c" }}> *</span> : null}</label>
      <div className={`${controlStyles.dropdownField} ${styles.serialPickerControl}`}>
        <button
          ref={controlRef}
          id={inputIdRef.current}
          type="button"
          className={`${cx(
            controlStyles,
            "dropdownControl",
            isOpen && "dropdownControlOpen",
            (disabled || status === "checking") && "dropdownControlDisabled",
            error && "inputControlError",
          )}${value && !disabled ? ` ${styles.serialPickerHasClear}` : ""}`}
          disabled={disabled || status === "checking"}
          onClick={toggle}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={`${inputIdRef.current}-listbox`}
          aria-label="Chọn số sê-ri"
          onKeyDown={(event) => {
            if ((event.key === "Backspace" || event.key === "Delete") && value && !disabled) {
              event.preventDefault();
              clearSelection();
            }
          }}
        >
          <span className={cx(controlStyles, "dropdownValue", !value && "dropdownPlaceholder")}>
            {value || "Nhập ít nhất 3 ký tự để lọc..."}
          </span>
          {status === "checking" ? (
            <span className={`${styles.serialPickerIcon} ${styles.serialPickerSpin}`} aria-hidden="true" />
          ) : (
            <Icon
              iconName={isOpen ? "ChevronUp" : "ChevronDown"}
              className={`${controlStyles.dropdownArrow} ${styles.serialPickerIcon}`}
            />
          )}
        </button>
        {value && !disabled && (
          <button
            type="button"
            className={styles.serialPickerClear}
            aria-label="Xóa số sê-ri"
            title="Xóa số sê-ri"
            onClick={(event) => {
              event.stopPropagation();
              clearSelection();
            }}
          >
            <Icon iconName="Cancel" aria-hidden="true" />
          </button>
        )}

        {isOpen && (
          <Callout
            target={controlRef.current}
            onDismiss={close}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed
            calloutWidth={controlRef.current?.clientWidth}
            setInitialFocus={false}
            isBeakVisible={false}
            styles={{ calloutMain: { maxWidth: "calc(100vw - 24px)", borderRadius: 8 } }}
          >
            <div
              id={`${inputIdRef.current}-listbox`}
              className={controlStyles.memberSuggestions}
              role="listbox"
              style={{ position: "static", maxHeight: 260, padding: "8px 0" }}
            >
              <input
                type="search"
                className={controlStyles.inputControl}
                placeholder="Tìm theo số sê-ri..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commit(searchTerm);
                    return;
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    close();
                    controlRef.current?.focus();
                  }
                }}
                aria-label="Tìm số sê-ri"
                style={{ border: "none", borderBottom: "1px solid rgba(148, 163, 184, 0.28)", borderRadius: 0 }}
                autoFocus
              />

              {isLoading && <div className={controlStyles.memberSuggestionLoading}>Đang tải số sê-ri...</div>}
              {!isLoading && loadError && (
                <div className={controlStyles.memberSuggestionLoading} role="alert">
                  {loadError} <button type="button" onClick={() => setReloadToken((current) => current + 1)}>Tải lại</button>
                </div>
              )}
              {!isLoading && !loadError && searchTerm.trim().length < MIN_SEARCH_LENGTH && (
                <div className={controlStyles.memberSuggestionLoading}>{getSearchHelperText(searchTerm.trim().length)}</div>
              )}
              {!isLoading && !loadError && searchTerm.trim().length === 0 && recentSerials.length > 0 && (
                <div role="group" aria-label="Số sê-ri đã chọn gần đây">
                  <div className={controlStyles.memberSuggestionLoading} style={{ textAlign: "left", fontWeight: 600 }}>
                    Số sê-ri đã chọn gần đây
                  </div>
                  {recentSerials.map((item) => (
                    <button
                      key={item.serial}
                      type="button"
                      role="option"
                      aria-selected={item.serial === value}
                      className={cx(controlStyles, "memberSuggestionItem", item.serial === value && "dropdownOptionSelected")}
                      onClick={() => commit(item.serial, item.label)}
                      style={{ display: "block", textAlign: "left" }}
                    >
                      <strong style={{ display: "block" }}>{item.serial}</strong>
                      {item.label ? <span style={{ display: "block", marginTop: 2, color: "#605e5c", fontSize: 12 }}>{item.label}</span> : null}
                    </button>
                  ))}
                </div>
              )}
              {!isLoading && !loadError && searchTerm.trim().length >= MIN_SEARCH_LENGTH && options.length === 0 && (
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  className={cx(controlStyles, "memberSuggestionItem")}
                  onClick={() => commit(searchTerm)}
                  style={{ display: "block", textAlign: "left" }}
                >
                  Dùng số sê-ri “{searchTerm.trim()}”
                </button>
              )}
              {options.map((option) => {
                const serial = option.serial || option.serialNumber || "";
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={serial === value}
                    className={cx(controlStyles, "memberSuggestionItem", serial === value && "dropdownOptionSelected")}
                    onClick={() => commit(serial, option.label)}
                    style={{ display: "block", textAlign: "left" }}
                  >
                    <strong style={{ display: "block" }}>{serial}</strong>
                    <span style={{ display: "block", marginTop: 2, color: "#605e5c", fontSize: 12 }}>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </Callout>
        )}
      </div>
      {error && <span className={controlStyles.fieldError}>{error}</span>}
    </div>
  );
};
