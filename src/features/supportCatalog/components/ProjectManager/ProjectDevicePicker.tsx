import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";
import styles from "@core/ui/styles/FormControls.module.scss";
import { cx } from "@core/helper/cx";
import { useDebounce } from "@core/hooks";
import {
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from "@features/supportCore";
import { removeVietnameseTones } from "../useFeatureDropdown";
import { DropdownMenuSearchInput } from "../DropdownMenuSearchInput";

export interface IProjectDeviceOption {
  key: string;
  text: string;
}

export interface IProjectDevicePickerProps {
  options: IProjectDeviceOption[];
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
  lockedValues?: readonly string[];
  helperText?: string;
  loadOptions?: (keyword: string, selectedIds: readonly string[], nextLink?: string) => Promise<{ options: any[]; nextLink?: string }>;
}

const DeviceLoadMoreSentinel: React.FC<{ onVisible: () => void }> = ({ onVisible }) => {
  const sentinelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!sentinelRef.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onVisible();
    });
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [onVisible]);

  return <div ref={sentinelRef} style={{ height: "1px" }} aria-hidden="true" />;
};

export const ProjectDevicePicker: React.FC<IProjectDevicePickerProps> = ({
  options,
  value,
  onChange,
  error,
  lockedValues = [],
  helperText,
  loadOptions,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [loadedOptions, setLoadedOptions] = React.useState<IProjectDeviceOption[]>(options);
  const [nextLink, setNextLink] = React.useState<string>();
  const [isLoading, setIsLoading] = React.useState(false);
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const [retryKey, setRetryKey] = React.useState(0);
  const valueRef = React.useRef(value);
  const controlRef = React.useRef<HTMLDivElement>(null);
  const searchRequestRef = React.useRef(0);
  const lockedValueSet = React.useMemo(
    () => new Set(lockedValues.map(String)),
    [lockedValues],
  );

  React.useEffect(() => {
    valueRef.current = value;
  }, [value]);

  React.useEffect(() => {
    setLoadedOptions((current) => {
      const merged = new Map<string, IProjectDeviceOption>();
      current.concat(options).forEach((option) => merged.set(String(option.key), option));
      return Array.from(merged.values());
    });
  }, [options]);

  // An empty search restores the initial page immediately; only an active
  // keystroke search is throttled before hitting the remote lookup.
  const debouncedSearchTerm = useDebounce(searchTerm, searchTerm ? 300 : 0);

  React.useEffect(() => {
    const keyword = debouncedSearchTerm.trim();
    const requestId = ++searchRequestRef.current;
    if (!loadOptions) {
      setLoadError(undefined);
      return;
    }
    if (keyword.length > 0 && keyword.length < 2) {
      setNextLink(undefined);
      setLoadError(undefined);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(undefined);
    setNextLink(undefined);
    loadOptions(keyword, valueRef.current)
      .then((page) => {
        if (requestId !== searchRequestRef.current) return;
        const mapped: IProjectDeviceOption[] = page.options.map((option) => ({ key: String(option.value), text: option.label }));
        setLoadedOptions(mapped);
        setNextLink(page.nextLink);
      })
      .catch((error) => {
        if (requestId === searchRequestRef.current) {
          setLoadError(isSupportDataAccessError(error)
            ? toSupportDataAccessMessage(error, "Không thể tải danh sách thiết bị.", "Thiết bị")
            : "Không thể tải danh sách thiết bị.");
        }
      })
      .finally(() => {
        if (requestId === searchRequestRef.current) setIsLoading(false);
      });
  }, [loadOptions, retryKey, debouncedSearchTerm]);

  const loadNextPage = React.useCallback(() => {
    if (!loadOptions || !nextLink || isLoadingMore) return;
    setIsLoadingMore(true);
    const requestId = searchRequestRef.current;
    loadOptions(debouncedSearchTerm.trim(), valueRef.current, nextLink)
      .then((page) => {
        if (requestId !== searchRequestRef.current) return;
        const mapped: IProjectDeviceOption[] = page.options.map((option) => ({ key: String(option.value), text: option.label }));
        setLoadedOptions((current) => {
          const merged = new Map(current.map((option) => [String(option.key), option]));
          mapped.forEach((option) => merged.set(String(option.key), option));
          return Array.from(merged.values());
        });
        setNextLink(page.nextLink);
      })
      .catch((error) => {
        if (requestId === searchRequestRef.current) {
          setLoadError(isSupportDataAccessError(error)
            ? toSupportDataAccessMessage(error, "Không thể tải thêm thiết bị.", "Thiết bị")
            : "Không thể tải thêm thiết bị.");
        }
      })
      .finally(() => setIsLoadingMore(false));
  }, [isLoadingMore, loadOptions, nextLink, debouncedSearchTerm]);

  const normalizedSearchTerm = searchTerm.trim();
  const requiresMoreCharacters = normalizedSearchTerm.length > 0 && normalizedSearchTerm.length < 2;
  const visibleOptions = React.useMemo(() => {
    if (loadOptions || !normalizedSearchTerm) return loadedOptions;
    const normalizedKeyword = removeVietnameseTones(normalizedSearchTerm.toLowerCase());
    return loadedOptions.filter((option) => removeVietnameseTones(option.text.toLowerCase()).includes(normalizedKeyword));
  }, [loadOptions, loadedOptions, normalizedSearchTerm]);

  const closeMenu = () => {
    setIsOpen(false);
    setSearchTerm("");
    setLoadError(undefined);
  };

  const handleControlKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") {
      closeMenu();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setIsOpen((current) => !current);
    }
  };

  return <div style={{ minWidth: 0 }}>
    <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 600, color: "#374151" }}>
      Thiết bị
    </label>
    <div style={{ position: "relative" }} ref={controlRef}>
      <button
        type="button"
        className={cx(styles, "dropdownControl", isOpen && "dropdownControlOpen", error && "inputControlError")}
        aria-label="Chọn thiết bị"
        aria-invalid={Boolean(error)}
        aria-describedby={[
          helperText ? "project-device-helper" : undefined,
          error ? "project-device-error" : undefined,
        ].filter(Boolean).join(" ") || undefined}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((current) => !current)}
        onKeyDown={handleControlKeyDown}
      >
        <span className={cx(styles, "dropdownValue", value.length === 0 && "dropdownPlaceholder")}>
          {value.length > 0 ? `Đã chọn ${value.length} thiết bị` : "Chọn thiết bị..."}
        </span>
        <Icon iconName="ChevronDown" className={cx(styles, "dropdownArrow", isOpen && "dropdownArrowOpen")} />
      </button>
    {isOpen && (
      <Callout
        target={controlRef.current}
        onDismiss={closeMenu}
        directionalHint={DirectionalHint.bottomLeftEdge}
        directionalHintFixed
        calloutWidth={controlRef.current?.clientWidth}
        setInitialFocus={false}
        styles={{ calloutMain: { maxWidth: "calc(100vw - 24px)", maxHeight: 316, overflow: "hidden", borderRadius: 8 } }}
      >
        <DropdownMenuSearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          onEscape={closeMenu}
          placeholder="Tìm theo mã, tên hoặc số sê-ri..."
          autoFocus
        />
        <div className={styles.memberSuggestions} role="listbox" style={{ position: "static", maxHeight: 260, padding: "8px 0" }}>
          {requiresMoreCharacters ? (
            <div className={styles.memberSuggestionEmpty}>Nhập ít nhất 2 ký tự để tìm thiết bị.</div>
          ) : isLoading ? (
            <div className={styles.memberSuggestionLoading}>Đang tìm thiết bị...</div>
          ) : visibleOptions.length === 0 ? (
            <div className={styles.memberSuggestionEmpty}>Không tìm thấy thiết bị phù hợp.</div>
          ) : visibleOptions.map((option) => {
              const isSelected = value.includes(option.key);
              const isLocked = lockedValueSet.has(String(option.key));
              return <button
                key={option.key}
                type="button"
                className={cx(styles, "memberSuggestionItem", isSelected && "dropdownOptionSelected")}
                aria-disabled={isLocked}
                title={isLocked ? "Thiết bị được tạo ở bước trước phải thuộc Dự án." : undefined}
                onClick={() => {
                  if (isSelected && isLocked) return;
                  onChange(isSelected ? value.filter((id) => id !== option.key) : value.concat(option.key));
                }}
                role="option"
                aria-selected={isSelected}
              >
                <input type="checkbox" checked={isSelected} readOnly style={{ margin: "0 8px 0 0" }} />
                <span>{option.text}</span>
              </button>;
            })}
            {loadError && !isLoading && (
              <div className={styles.memberSuggestionEmpty} role="alert">
                <div>{loadError}</div>
                <button
                  type="button"
                  className={styles.memberSuggestionItem}
                  onClick={() => setRetryKey((current) => current + 1)}
                  style={{ alignSelf: "center", width: "auto", marginTop: "4px", padding: "6px 12px" }}
                >
                  Thử lại
                </button>
              </div>
            )}
            {!requiresMoreCharacters && nextLink && <DeviceLoadMoreSentinel onVisible={loadNextPage} />}
            {isLoadingMore && <div className={styles.memberSuggestionLoading}>Đang tải thêm thiết bị...</div>}
          </div>
        </Callout>
      )}
    </div>
    {helperText && <div id="project-device-helper" style={{ color: "#605e5c", fontSize: "12px", marginTop: "4px" }}>{helperText}</div>}
    {error && <div id="project-device-error" role="alert" style={{ color: "#a80000", fontSize: "12px", marginTop: "4px" }}>{error}</div>}
  </div>;
};
