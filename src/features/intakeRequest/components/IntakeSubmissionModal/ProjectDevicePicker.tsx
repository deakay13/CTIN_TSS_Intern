import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";

import { cx } from "@core/helper/cx";
import { useDebounce } from "@core/hooks";
import {
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from "@features/supportCore";
import styles from "@core/ui/styles/FormControls.module.scss";

export interface IProjectDeviceOption {
  value: string;
  label: string;
  subtitle?: string;
  serial?: string;
}

export interface IProjectDeviceOptionPage {
  options: IProjectDeviceOption[];
  nextLink?: string;
}

interface IProjectDevicePickerProps {
  projectKey: string;
  value: string;
  disabled?: boolean;
  loadOptions: (keyword: string, nextLink?: string) => Promise<IProjectDeviceOptionPage>;
  onChange: (value: string, serial?: string) => void;
}

const LOAD_MORE_THRESHOLD_PX = 24;

const mergeOptions = (
  current: readonly IProjectDeviceOption[],
  incoming: readonly IProjectDeviceOption[],
): IProjectDeviceOption[] => {
  const byId = new Map<string, IProjectDeviceOption>();
  current.forEach((option) => byId.set(option.value, option));
  incoming.forEach((option) => byId.set(option.value, option));
  return Array.from(byId.values());
};

export const ProjectDevicePicker: React.FC<IProjectDevicePickerProps> = ({
  projectKey,
  value,
  disabled = false,
  loadOptions,
  onChange,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [options, setOptions] = React.useState<IProjectDeviceOption[]>([]);
  const [nextLink, setNextLink] = React.useState<string>();
  const [isLoading, setIsLoading] = React.useState(false);
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [selectedOption, setSelectedOption] = React.useState<IProjectDeviceOption>();
  const requestVersionRef = React.useRef(0);
  const controlRef = React.useRef<HTMLButtonElement>(null);
  const inputIdRef = React.useRef(`intake-project-device-${Math.random().toString(36).slice(2)}`);

  // An empty search restores the initial page immediately; only an active
  // keystroke search is throttled before hitting the remote lookup.
  const debouncedSearchTerm = useDebounce(searchTerm, searchTerm ? 300 : 0);

  const loadFirstPage = React.useCallback(async (): Promise<void> => {
    const requestVersion = ++requestVersionRef.current;
    setIsLoading(true);
    setError(undefined);
    try {
      const page = await loadOptions(debouncedSearchTerm);
      if (requestVersion !== requestVersionRef.current) return;
      setOptions(page.options);
      setNextLink(page.nextLink);
    } catch (error) {
      if (requestVersion === requestVersionRef.current) {
        setOptions([]);
        setNextLink(undefined);
        setError(isSupportDataAccessError(error)
          ? toSupportDataAccessMessage(error, "Không thể tải danh sách thiết bị. Vui lòng thử lại.", "Thiết bị")
          : "Không thể tải danh sách thiết bị. Vui lòng thử lại.");
      }
    } finally {
      if (requestVersion === requestVersionRef.current) setIsLoading(false);
    }
  }, [loadOptions, debouncedSearchTerm]);

  React.useEffect(() => {
    requestVersionRef.current += 1;
    setOptions([]);
    setNextLink(undefined);
    setSearchTerm("");
    setError(undefined);
    setSelectedOption(undefined);
  }, [projectKey]);

  React.useEffect(() => {
    if (!value) setSelectedOption(undefined);
  }, [value]);

  React.useEffect(() => {
    if (!isOpen || disabled) return;
    void loadFirstPage();
  }, [disabled, isOpen, loadFirstPage]);

  const loadNextPage = React.useCallback(async (): Promise<void> => {
    if (!nextLink || isLoading || isLoadingMore) return;

    const requestVersion = requestVersionRef.current;
    setIsLoadingMore(true);
    try {
      const page = await loadOptions(debouncedSearchTerm, nextLink);
      if (requestVersion !== requestVersionRef.current) return;
      setOptions((current) => mergeOptions(current, page.options));
      setNextLink(page.nextLink);
    } catch (error) {
      if (requestVersion === requestVersionRef.current) {
        setError(isSupportDataAccessError(error)
          ? toSupportDataAccessMessage(error, "Không thể tải thêm thiết bị. Vui lòng thử lại.", "Thiết bị")
          : "Không thể tải thêm thiết bị. Vui lòng thử lại.");
      }
    } finally {
      if (requestVersion === requestVersionRef.current) setIsLoadingMore(false);
    }
  }, [isLoading, isLoadingMore, loadOptions, nextLink, debouncedSearchTerm]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const container = event.currentTarget;
    const remaining = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (remaining <= LOAD_MORE_THRESHOLD_PX) void loadNextPage();
  };

  const handleSelect = (option: IProjectDeviceOption) => {
    setSelectedOption(option);
    onChange(option.value, option.serial);
    setIsOpen(false);
    setSearchTerm("");
  };

  const displayValue = selectedOption?.label || (value ? "Thiết bị đã chọn" : "Chọn thiết bị...");

  return (
    <div className={styles.fieldGroup}>
      <label className={styles.fieldLabel} htmlFor={inputIdRef.current}>Thiết bị</label>
      <div className={styles.dropdownField}>
        <button
          ref={controlRef}
          id={inputIdRef.current}
          type="button"
          className={cx(styles, "dropdownControl", isOpen && "dropdownControlOpen", disabled && "dropdownControlDisabled")}
          onClick={() => { if (!disabled) setIsOpen(true); }}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label="Chọn thiết bị"
        >
          <span className={cx(styles, "dropdownValue", !value && "dropdownPlaceholder")}>{disabled ? "Chọn dự án trước..." : displayValue}</span>
          <Icon iconName={isOpen ? "ChevronUp" : "ChevronDown"} className={cx(styles, "dropdownArrow", isOpen && "dropdownArrowOpen")} />
        </button>

        {isOpen && (
          <Callout
            target={controlRef.current}
            onDismiss={() => { setIsOpen(false); setSearchTerm(""); }}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed
            calloutWidth={controlRef.current?.clientWidth}
            setInitialFocus={false}
            styles={{ calloutMain: { maxWidth: "calc(100vw - 24px)", borderRadius: 8 } }}
          >
            <div className={styles.memberSuggestions} role="listbox" style={{ position: "static", maxHeight: 260, padding: "8px 0" }} onScroll={handleScroll}>
              <input
                type="search"
                className={styles.inputControl}
                placeholder="Tìm thiết bị theo mã, tên hoặc số Serial..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Escape") return;
                  event.preventDefault();
                  setIsOpen(false);
                  controlRef.current?.focus();
                }}
                aria-label="Tìm thiết bị"
                style={{ border: "none", borderBottom: "1px solid rgba(148, 163, 184, 0.28)", borderRadius: 0 }}
                autoFocus
              />

              {isLoading && <div className={styles.memberSuggestionLoading} aria-live="polite">Đang tải thiết bị...</div>}
              {!isLoading && error && (
                <div className={styles.memberSuggestionLoading} role="alert">
                  {error} <button type="button" onClick={() => void loadFirstPage()}>Tải lại</button>
                </div>
              )}
              {!isLoading && !error && options.length === 0 && (
                <div className={styles.memberSuggestionLoading}>Không có thiết bị phù hợp trong dự án này.</div>
              )}
              {options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={cx(styles, "memberSuggestionItem", option.value === value && "dropdownOptionSelected")}
                  onClick={() => handleSelect(option)}
                  role="option"
                  aria-selected={option.value === value}
                  style={{ display: "block", textAlign: "left" }}
                >
                  <span style={{ display: "block" }}>{option.label}</span>
                  {option.subtitle && <span style={{ display: "block", marginTop: 2, color: "#605e5c", fontSize: 12 }}>{option.subtitle}</span>}
                </button>
              ))}
              {isLoadingMore && <div className={styles.memberSuggestionLoading} aria-live="polite">Đang tải thêm thiết bị...</div>}
            </div>
          </Callout>
        )}
      </div>
    </div>
  );
};
