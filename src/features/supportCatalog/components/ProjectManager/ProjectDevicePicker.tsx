import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";
import styles from "@core/ui/styles/FormControls.module.scss";
import { cx } from "@core/helper/cx";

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
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const valueRef = React.useRef(value);
  const controlRef = React.useRef<HTMLDivElement>(null);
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

  React.useEffect(() => {
    if (!loadOptions) return;
    const timer = window.setTimeout(() => {
      if (searchTerm.trim().length > 0 && searchTerm.trim().length < 2) return;
      loadOptions(searchTerm, valueRef.current)
        .then((page) => {
          const mapped: IProjectDeviceOption[] = page.options.map((option) => ({ key: String(option.value), text: option.label }));
          setLoadedOptions((current) => {
            const merged = new Map<string, IProjectDeviceOption>();
            mapped.forEach((option) => merged.set(String(option.key), option));
            return Array.from(merged.values()).concat(current.filter((option) => !merged.has(String(option.key))));
          });
          setNextLink(page.nextLink);
        })
        .catch(() => {});
    }, searchTerm ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [loadOptions, searchTerm]);

  const loadNextPage = React.useCallback(() => {
    if (!loadOptions || !nextLink || isLoadingMore) return;
    setIsLoadingMore(true);
    loadOptions(searchTerm, valueRef.current, nextLink)
      .then((page) => {
        const mapped: IProjectDeviceOption[] = page.options.map((option) => ({ key: String(option.value), text: option.label }));
        setLoadedOptions((current) => {
          const merged = new Map(current.map((option) => [String(option.key), option]));
          mapped.forEach((option) => merged.set(String(option.key), option));
          return Array.from(merged.values());
        });
        setNextLink(page.nextLink);
      })
      .catch(() => {})
      .finally(() => setIsLoadingMore(false));
  }, [isLoadingMore, loadOptions, nextLink, searchTerm]);

  return <div style={{ minWidth: 0 }}>
    <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 600, color: "#374151" }}>
      Thiết bị <span aria-hidden="true" style={{ color: "#a80000" }}>*</span>
    </label>
    <div style={{ position: "relative" }} ref={controlRef}>
      <input
        type="text"
        className={cx(styles, "inputControl", isOpen && "inputControlFocused")}
        placeholder={value.length === 0 ? "Chọn thiết bị..." : ""}
        value={isOpen ? searchTerm : (value.length > 0 ? `Đã chọn ${value.length} thiết bị` : "")}
        aria-invalid={Boolean(error)}
        aria-describedby={[
          helperText ? "project-device-helper" : undefined,
          error ? "project-device-error" : undefined,
        ].filter(Boolean).join(" ") || undefined}
        onChange={(e) => {
          setSearchTerm(e.target.value);
          if (!isOpen) setIsOpen(true);
        }}
        onFocus={(e) => {
          if (!isOpen) setIsOpen(true);
          e.currentTarget.select();
        }}
        onClick={() => {
          if (!isOpen) setIsOpen(true);
        }}
        style={{ width: "100%", paddingRight: "32px" }}
      />
      <Icon 
        iconName={isOpen ? "ChevronUp" : "ChevronDown"} 
        className={cx(styles, "dropdownArrow", isOpen && "dropdownArrowOpen")} 
        style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", cursor: "pointer" }}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
          if (isOpen) setSearchTerm("");
        }}
      />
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
        <div className={styles.memberSuggestions} role="listbox" style={{ position: "static", maxHeight: 260, padding: "8px 0" }}>
          {loadedOptions.map((option) => {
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
            {nextLink && <DeviceLoadMoreSentinel onVisible={loadNextPage} />}
            {isLoadingMore && <div className={styles.memberSuggestionLoading}>Đang tải thêm thiết bị...</div>}
          </div>
        </Callout>
      )}
    </div>
    {helperText && <div id="project-device-helper" style={{ color: "#605e5c", fontSize: "12px", marginTop: "4px" }}>{helperText}</div>}
    {error && <div id="project-device-error" role="alert" style={{ color: "#a80000", fontSize: "12px", marginTop: "4px" }}>{error}</div>}
  </div>;
};
