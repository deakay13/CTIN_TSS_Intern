import * as React from 'react';
import {
  ActionButton,
  IBasePickerSuggestionsProps,
  Icon,
  IPickerItemProps,
  ITag,
  MessageBar,
  MessageBarType,
  TagPicker,
  Text,
} from '@fluentui/react';

import type {
  IDataScopeCatalogOption,
  IDataScopeCatalogSearchProvider,
  KeyedDataScopeType,
} from '../../services/IDataScopeCatalogSearchProvider';
import {
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from '@features/supportCore';

export interface IDataScopeCatalogPickerProps {
  scopeType: KeyedDataScopeType;
  label: string;
  helperText: string;
  selectedOptions: IDataScopeCatalogOption[];
  provider: IDataScopeCatalogSearchProvider;
  disabled?: boolean;
  onSelectedOptionsChange: (options: IDataScopeCatalogOption[]) => void;
}

export const DataScopeCatalogPicker: React.FC<IDataScopeCatalogPickerProps> = ({
  scopeType,
  label,
  helperText,
  selectedOptions,
  provider,
  disabled,
  onSelectedOptionsChange,
}) => {
  const optionsByKeyRef = React.useRef<Map<string, IDataScopeCatalogOption>>(new Map());
  const continuationTokenRef = React.useRef<string | undefined>();
  const requestIdRef = React.useRef(0);
  const controllerRef = React.useRef<AbortController | undefined>();
  const lastKeywordRef = React.useRef('');
  const [hint, setHint] = React.useState(helperText);
  const [errorMessage, setErrorMessage] = React.useState<string | undefined>();

  React.useEffect(() => {
    optionsByKeyRef.current = new Map(
      selectedOptions.map((option) => [normalize(option.key), option]),
    );
    continuationTokenRef.current = undefined;
    setHint(helperText);
    setErrorMessage(undefined);
  }, [scopeType, helperText, selectedOptions]);

  React.useEffect(() => () => controllerRef.current?.abort(), []);

  const selectedTags = React.useMemo<ITag[]>(() => selectedOptions.map(toTag), [selectedOptions]);

  const search = React.useCallback(async (
    keyword: string,
    continuationToken?: string,
  ): Promise<ITag[]> => {
    const trimmedKeyword = keyword.trim();

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    lastKeywordRef.current = trimmedKeyword;
    setHint(helperText);
    setErrorMessage(undefined);

    try {
      const page = await provider.search(scopeType, trimmedKeyword, continuationToken, controller.signal);
      if (requestId !== requestIdRef.current) return [];

      console.log(`[DataScopeCatalogPicker] Fetched items JSON (scopeType="${scopeType}", keyword="${trimmedKeyword}"):`, JSON.stringify(page.items, null, 2));

      continuationTokenRef.current = page.continuationToken;
      page.items.forEach((option) => optionsByKeyRef.current.set(normalize(option.key), option));
      const selectedKeys = new Set(selectedOptions.map((option) => normalize(option.key)));
      return page.items
        .filter((option) => !selectedKeys.has(normalize(option.key)))
        .map(toTag);
    } catch (error) {
      if (requestId === requestIdRef.current && !controller.signal.aborted) {
        setErrorMessage(
          isSupportDataAccessError(error)
            ? toSupportDataAccessMessage(error, 'Không thể tải dữ liệu. Vui lòng thử lại.', 'Phạm vi dữ liệu')
            : 'Không thể tải dữ liệu. Vui lòng thử lại.',
        );
      }
      return [];
    }
  }, [helperText, provider, scopeType, selectedOptions]);

  const handleResolveSuggestions = React.useCallback((keyword: string): Promise<ITag[]> => {
    if (keyword.trim().length < 2) {
      controllerRef.current?.abort();
      continuationTokenRef.current = undefined;
      setErrorMessage(undefined);
      setHint('Nhập ít nhất 2 ký tự để tìm theo tên hoặc mã đội.');
      return Promise.resolve([]);
    }
    return search(keyword);
  }, [search]);

  const handleEmptyResolveSuggestions = React.useCallback((): Promise<ITag[]> => {
    return search('');
  }, [search]);

  const handleGetMoreResults = React.useCallback((): Promise<ITag[]> => {
    if (!continuationTokenRef.current) return Promise.resolve([]);
    return search(lastKeywordRef.current, continuationTokenRef.current);
  }, [search]);

  const handleChange = React.useCallback((tags?: ITag[]): void => {
    const seen = new Set<string>();
    const options = (tags || []).reduce<IDataScopeCatalogOption[]>((result, tag) => {
      const normalizedKey = normalize(String(tag.key));
      if (!normalizedKey || seen.has(normalizedKey)) return result;
      seen.add(normalizedKey);
      result.push(optionsByKeyRef.current.get(normalizedKey) || {
        key: String(tag.key),
        label: tag.name,
      });
      return result;
    }, []);
    onSelectedOptionsChange(options);
  }, [onSelectedOptionsChange]);

  const renderItem = React.useCallback((props: IPickerItemProps<ITag>): JSX.Element => {
    const { item, onRemoveItem, disabled: itemDisabled } = props;
    const keyStr = String(item.key);
    const option = optionsByKeyRef.current.get(normalize(keyStr));
    const labelText = option?.label || item.name;
    const isCodeNumeric = /^\d+$/.test(keyStr);
    const displayLabel = labelText && labelText !== keyStr ? labelText : (isCodeNumeric ? `Đội HTKT #${keyStr}` : keyStr);

    return (
      <span
        key={keyStr}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          backgroundColor: "#eff6ff",
          color: "#1d4ed8",
          border: "1px solid #bfdbfe",
          borderRadius: "6px",
          padding: "4px 8px 4px 10px",
          fontSize: "12px",
          fontWeight: 600,
          margin: "2px 4px",
          boxShadow: "0 1px 2px rgba(0, 120, 212, 0.08)",
        }}
      >
        <span>{displayLabel}</span>
        {labelText !== keyStr && (
          <span
            style={{
              fontFamily: "Consolas, monospace",
              fontSize: "10px",
              color: "#2563eb",
              backgroundColor: "#dbeafe",
              padding: "1px 5px",
              borderRadius: "4px",
              fontWeight: 700,
            }}
          >
            {keyStr}
          </span>
        )}
        {!itemDisabled && onRemoveItem && (
          <button
            type="button"
            onClick={onRemoveItem}
            title="Xóa"
            style={{
              border: "none",
              background: "transparent",
              color: "#3b82f6",
              cursor: "pointer",
              padding: 0,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "16px",
              height: "16px",
              borderRadius: "50%",
              fontSize: "12px",
              lineHeight: 1,
              marginLeft: "2px",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "#dbeafe";
              e.currentTarget.style.color = "#1d4ed8";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
              e.currentTarget.style.color = "#3b82f6";
            }}
          >
            ✕
          </button>
        )}
      </span>
    );
  }, []);

  const renderSuggestionsItem = React.useCallback((item: ITag): JSX.Element => {
    const keyStr = String(item.key);
    const option = optionsByKeyRef.current.get(normalize(keyStr));
    const labelText = option?.label || item.name;
    const description = option?.description;
    const isCodeNumeric = /^\d+$/.test(keyStr);
    const displayLabel = labelText && labelText !== keyStr ? labelText : (isCodeNumeric ? `Đội HTKT #${keyStr}` : keyStr);

    return (
      <div
        style={{
          padding: "8px 12px",
          display: "flex",
          flexDirection: "column",
          gap: "3px",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>
            {displayLabel}
          </span>
          <span
            style={{
              fontFamily: "Consolas, monospace",
              fontSize: "11px",
              fontWeight: 700,
              color: "#0078d4",
              backgroundColor: "#eff6ff",
              border: "1px solid #bfdbfe",
              padding: "1px 6px",
              borderRadius: "4px",
            }}
          >
            {keyStr}
          </span>
        </div>
        {description && (
          <span style={{ fontSize: "11px", color: "#64748b" }}>
            {description}
          </span>
        )}
      </div>
    );
  }, []);

  const suggestionsProps: IBasePickerSuggestionsProps = {
    suggestionsHeaderText: 'Danh sách gợi ý (Click để chọn)',
    noResultsFoundText: 'Không tìm thấy dữ liệu phù hợp.',
    loadingText: 'Đang tải danh sách...',
    searchForMoreText: 'Tải thêm',
  };

  return (
    <div className="adm-data-scope-catalog-picker">
      <style>{`
        .adm-data-scope-catalog-picker .ms-BasePicker-text {
          min-height: 40px;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          padding: 5px 34px 5px 10px !important;
          background-color: #f8fafc;
          transition: all 0.15s ease-in-out;
          cursor: pointer;
          align-items: center;
        }
        .adm-data-scope-catalog-picker .ms-BasePicker-items {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 4px;
        }
        .adm-data-scope-catalog-picker .ms-BasePicker-input {
          height: 28px !important;
          padding: 0 4px !important;
        }
        .adm-data-scope-catalog-picker .ms-BasePicker-text:hover {
          background-color: #ffffff;
          border-color: #94a3b8;
        }
        .adm-data-scope-catalog-picker .ms-BasePicker-text:focus-within {
          border-color: #0078d4;
          background-color: #ffffff;
          box-shadow: 0 0 0 3px rgba(0, 120, 212, 0.15);
        }
        .adm-data-scope-catalog-picker__tokens {
          flex-wrap: wrap;
        }
        .adm-data-scope-catalog-picker-callout .ms-Callout-main {
          border-radius: 8px !important;
          box-shadow: 0 10px 30px rgba(15, 23, 42, 0.18) !important;
          border: 1px solid #cbd5e1 !important;
          min-width: 380px !important;
        }
        .adm-data-scope-catalog-picker-callout,
        .adm-data-scope-catalog-picker-callout *,
        .adm-data-scope-catalog-picker-callout [data-is-scrollable="true"],
        .adm-data-scope-catalog-picker-callout .ms-Suggestions-container {
          scrollbar-width: thin !important;
          scrollbar-color: #cbd5e1 transparent !important;
        }
        .adm-data-scope-catalog-picker-callout::-webkit-scrollbar,
        .adm-data-scope-catalog-picker-callout *::-webkit-scrollbar {
          width: 6px !important;
          height: 6px !important;
        }
        .adm-data-scope-catalog-picker-callout::-webkit-scrollbar-button,
        .adm-data-scope-catalog-picker-callout *::-webkit-scrollbar-button {
          display: none !important;
          height: 0 !important;
          width: 0 !important;
        }
        .adm-data-scope-catalog-picker-callout::-webkit-scrollbar-track,
        .adm-data-scope-catalog-picker-callout *::-webkit-scrollbar-track {
          background: transparent !important;
          border-radius: 4px !important;
        }
        .adm-data-scope-catalog-picker-callout::-webkit-scrollbar-thumb,
        .adm-data-scope-catalog-picker-callout *::-webkit-scrollbar-thumb {
          background: #cbd5e1 !important;
          border-radius: 4px !important;
          transition: background 0.2s ease !important;
        }
        .adm-data-scope-catalog-picker-callout::-webkit-scrollbar-thumb:hover,
        .adm-data-scope-catalog-picker-callout *::-webkit-scrollbar-thumb:hover {
          background: #0078d4 !important;
        }
        .adm-data-scope-catalog-picker-callout .ms-Suggestions-item {
          border-bottom: 1px solid #f1f5f9;
        }
        .adm-data-scope-catalog-picker-callout .ms-Suggestions-item:hover {
          background-color: #f0f7ff !important;
        }
        @media (max-width: 768px) {
          .adm-data-scope-catalog-picker { width: 100%; }
          .adm-data-scope-catalog-picker-callout .ms-Callout-main { min-width: 280px !important; }
        }
      `}</style>
      <div style={{ position: 'relative' }}>
        <TagPicker
          aria-label={label}
          className="adm-data-scope-catalog-picker__tokens"
          disabled={disabled}
          label={label}
          selectedItems={selectedTags}
          selectionAriaLabel={`Giá trị đã chọn cho ${label}`}
          resolveDelay={150}
          onRenderItem={renderItem}
          onRenderSuggestionsItem={renderSuggestionsItem}
          onResolveSuggestions={handleResolveSuggestions}
          onEmptyResolveSuggestions={handleEmptyResolveSuggestions}
          onGetMoreResults={handleGetMoreResults}
          pickerCalloutProps={{ className: "adm-data-scope-catalog-picker-callout" }}
          inputProps={{
            placeholder: selectedTags.length === 0 ? `-- ${label} --` : undefined,
          }}
          onItemSelected={(tag) => {
            if (!tag) return null;
            return selectedOptions.some((option) => normalize(option.key) === normalize(String(tag.key)))
              ? null
              : tag;
          }}
          onChange={handleChange}
          pickerSuggestionsProps={suggestionsProps}
        />
        <Icon
          iconName="ChevronDown"
          style={{
            position: 'absolute',
            right: 12,
            bottom: 12,
            color: '#0078d4',
            pointerEvents: 'none',
            fontSize: 12,
          }}
        />
      </div>
      <Text role="note" style={{ display: 'block', marginTop: 4, color: '#64748b', fontSize: 12 }}>
        {hint}
      </Text>
      {errorMessage && (
        <MessageBar messageBarType={MessageBarType.error} isMultiline={false}>
          {errorMessage}{' '}
          <ActionButton
            aria-label="Thử lại tải dữ liệu"
            onClick={() => { void search(lastKeywordRef.current); }}
            styles={{ root: { color: '#0078d4', fontWeight: 600 } }}
          >
            Thử lại
          </ActionButton>
        </MessageBar>
      )}
    </div>
  );
};

function toTag(option: IDataScopeCatalogOption): ITag {
  return { key: option.key, name: option.label || option.key };
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

