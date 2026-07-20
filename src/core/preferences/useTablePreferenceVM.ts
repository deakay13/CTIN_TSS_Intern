import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import UserPreferenceRepository from "./UserPreferenceRepository";
import TablePreferenceService, {
  createDefaultTablePreferenceSettings,
  normalizeColumnOrder,
  normalizeHiddenColumnIds,
} from "./TablePreferenceService";
import type { ITablePreferenceSettings } from "./models";

export interface IUseTablePreferenceVMOptions {
  context: WebPartContext;
  userEmail: string;
  screenKey: string;
  defaultColumnOrder: string[];
  enabled?: boolean;
}

export function useTablePreferenceVM({
  context,
  userEmail,
  screenKey,
  defaultColumnOrder,
  enabled = true,
}: IUseTablePreferenceVMOptions) {
  const repositoryRef = React.useRef(new UserPreferenceRepository(context));
  const serviceRef = React.useRef(
    new TablePreferenceService(repositoryRef.current),
  );
  const defaultOrderKey = defaultColumnOrder.join("|");
  const stableDefaultOrder = React.useMemo(
    () => [...defaultColumnOrder],
    // The joined key makes equivalent arrays stable for hook dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defaultOrderKey],
  );

  const [recordId, setRecordId] = React.useState<number | undefined>();
  const [settings, setSettings] = React.useState<ITablePreferenceSettings>(() =>
    createDefaultTablePreferenceSettings(defaultColumnOrder),
  );
  const [loading, setLoading] = React.useState(enabled);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async (signal?: AbortSignal) => {
    if (!enabled || !userEmail.trim()) {
      setRecordId(undefined);
      setSettings(createDefaultTablePreferenceSettings(stableDefaultOrder));
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await serviceRef.current.load(
        userEmail,
        screenKey,
        stableDefaultOrder,
        signal,
      );
      if (signal?.aborted) return;
      setRecordId(result.record?.id);
      setSettings(result.settings);
    } catch (loadError) {
      if ((loadError as { name?: string })?.name === "AbortError") return;
      setRecordId(undefined);
      setSettings(createDefaultTablePreferenceSettings(stableDefaultOrder));
      setError("Không thể tải cấu hình cột. Bảng đang dùng thứ tự mặc định.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [enabled, screenKey, stableDefaultOrder, userEmail]);

  React.useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const savePreferences = React.useCallback(async (
    nextOrder: string[],
    nextHiddenColumnIds: string[],
  ) => {
    const normalizedOrder = normalizeColumnOrder(nextOrder, stableDefaultOrder);
    const normalizedHiddenColumnIds = normalizeHiddenColumnIds(
      nextHiddenColumnIds,
      stableDefaultOrder,
    );
    const previousSettings = settings;
    const nextSettings: ITablePreferenceSettings = {
      ...settings,
      columnOrder: normalizedOrder,
      hiddenColumnIds: normalizedHiddenColumnIds,
    };

    setSettings(nextSettings);
    setSaving(true);
    setError(null);
    try {
      const saved = await serviceRef.current.save(
        recordId,
        userEmail,
        screenKey,
        nextSettings,
      );
      setRecordId(saved.id);
    } catch (saveError) {
      setSettings(previousSettings);
      setError("Không thể lưu cấu hình cột lên SharePoint.");
      throw saveError;
    } finally {
      setSaving(false);
    }
  }, [recordId, screenKey, settings, stableDefaultOrder, userEmail]);

  const resetToDefault = React.useCallback(
    () => savePreferences(stableDefaultOrder, []),
    [savePreferences, stableDefaultOrder],
  );

  return {
    columnOrder: settings.columnOrder,
    hiddenColumnIds: settings.hiddenColumnIds,
    loading,
    saving,
    error,
    savePreferences,
    resetToDefault,
    reload: load,
  };
}

export type UseTablePreferenceVMReturn = ReturnType<typeof useTablePreferenceVM>;
