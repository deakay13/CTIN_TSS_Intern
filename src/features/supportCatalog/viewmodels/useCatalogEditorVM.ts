import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";

export interface ICatalogEditor<TRecord, TDraft> {
  list(): Promise<readonly TRecord[]>;
  save(draft: TDraft, id?: number): Promise<TRecord>;
}

export interface ICatalogEditorVM<TRecord, TDraft> {
  records: readonly TRecord[];
  isLoading: boolean;
  isSaving: boolean;
  error?: string;
  save(draft: TDraft, id?: number): Promise<TRecord | undefined>;
  reload(): Promise<void>;
}

export const useCatalogEditorVM = <TRecord extends { id: number }, TDraft>(
  editor: ICatalogEditor<TRecord, TDraft>,
  resourceName?: string,
): ICatalogEditorVM<TRecord, TDraft> => {
  const [records, setRecords] = React.useState<readonly TRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(undefined);
    try { setRecords(await editor.list()); }
    catch (loadError) { setError(toSupportDataAccessMessage(loadError, "Không thể tải dữ liệu danh mục.", resourceName)); }
    finally { setIsLoading(false); }
  }, [editor]);

  React.useEffect(() => { void reload(); }, [reload]);

  const save = React.useCallback(async (draft: TDraft, id?: number): Promise<TRecord | undefined> => {
    setIsSaving(true);
    setError(undefined);
    try {
      const saved = await editor.save(draft, id);
      setRecords((current) => {
        const existingIndex = current.findIndex((item) => item.id === saved.id);
        if (existingIndex < 0) return [...current, saved];
        return current.map((item) => item.id === saved.id ? saved : item);
      });
      return saved;
    } catch (saveError) {
      const msg = toSupportDataAccessMessage(saveError, "Không thể lưu dữ liệu danh mục.", resourceName);
      setError(msg);
      throw new Error(msg);
    } finally { setIsSaving(false); }
  }, [editor]);

  return { records, isLoading, isSaving, error, save, reload };
};
