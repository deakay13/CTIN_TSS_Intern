import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { toSupportDataAccessMessage } from "@features/supportCore";

import type { IAsset } from "../models/IAsset";
import type {
  IAssetDraft,
  IAssetListPage,
  IAssetListPageRequest,
} from "../models/ISupportCatalogManagement";

export interface IAssetPagedEditor {
  list(): Promise<readonly IAsset[]>;
  listPage?(request: IAssetListPageRequest): Promise<IAssetListPage>;
  save(draft: IAssetDraft, id?: number): Promise<IAsset>;
}

export interface IAssetPagedEditorVM {
  readonly records: readonly IAsset[];
  readonly isLoading: boolean;
  readonly isSaving: boolean;
  readonly isCursorPaging: boolean;
  readonly currentPage: number;
  readonly pageSize: number;
  readonly canPreviousPage: boolean;
  readonly canNextPage: boolean;
  readonly error?: string;
  save(draft: IAssetDraft, id?: number): Promise<IAsset | undefined>;
  reload(): Promise<void>;
  loadAll(): Promise<void>;
  loadFirstPage(): Promise<void>;
  loadPreviousPage(): Promise<void>;
  loadNextPage(): Promise<void>;
  setPageSize(pageSize: number): Promise<void>;
}

const normalizePageSize = (pageSize: number): number =>
  Math.min(Math.max(Math.floor(pageSize) || 10, 1), 100);

export const useAssetPagedEditorVM = (
  editor: IAssetPagedEditor,
  options: { initialPageSize?: number; loadAllInitially?: boolean } = {},
): IAssetPagedEditorVM => {
  const isMobile = useIsMobile(768);
  const initialPageSize = options.initialPageSize || 10;
  const [records, setRecords] = React.useState<readonly IAsset[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [isCursorPaging, setIsCursorPaging] = React.useState(Boolean(editor.listPage));
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSizeState] = React.useState(
    normalizePageSize(initialPageSize === 10 && isMobile ? 5 : initialPageSize),
  );
  const [currentPageLink, setCurrentPageLink] = React.useState<string>();
  const [nextLink, setNextLink] = React.useState<string>();
  const [previousPageLinks, setPreviousPageLinks] = React.useState<(string | undefined)[]>([]);
  const requestId = React.useRef(0);
  const initialLoadAll = React.useRef(Boolean(options.loadAllInitially));

  const loadAll = React.useCallback(async (): Promise<void> => {
    const activeRequestId = ++requestId.current;
    setIsLoading(true);
    setError(undefined);
    try {
      const items = await editor.list();
      if (requestId.current !== activeRequestId) return;
      setRecords(items);
      setIsCursorPaging(false);
      setCurrentPage(1);
      setCurrentPageLink(undefined);
      setNextLink(undefined);
      setPreviousPageLinks([]);
    } catch (loadError) {
      if (requestId.current === activeRequestId) {
        setError(toSupportDataAccessMessage(loadError, "Không thể tải danh sách thiết bị.", "Thiết bị"));
      }
    } finally {
      if (requestId.current === activeRequestId) setIsLoading(false);
    }
  }, [editor]);

  const loadCursorPage = React.useCallback(async (
    cursor: string | undefined,
    targetPage: number,
    pageHistory: (string | undefined)[],
    targetPageSize: number,
  ): Promise<void> => {
    if (!editor.listPage) {
      await loadAll();
      return;
    }

    const activeRequestId = ++requestId.current;
    setIsLoading(true);
    setError(undefined);
    try {
      const page = await editor.listPage({ nextLink: cursor, pageSize: targetPageSize });
      if (requestId.current !== activeRequestId) return;
      setRecords(page.items);
      setIsCursorPaging(true);
      setCurrentPage(targetPage);
      setCurrentPageLink(cursor);
      setNextLink(page.nextLink);
      setPreviousPageLinks(pageHistory);
    } catch (loadError) {
      if (requestId.current === activeRequestId) {
        setError(toSupportDataAccessMessage(loadError, "Không thể tải danh sách thiết bị.", "Thiết bị"));
      }
    } finally {
      if (requestId.current === activeRequestId) setIsLoading(false);
    }
  }, [editor, loadAll]);

  const loadFirstPage = React.useCallback(async (): Promise<void> => {
    await loadCursorPage(undefined, 1, [], pageSize);
  }, [loadCursorPage, pageSize]);

  React.useEffect(() => {
    if (initialLoadAll.current) {
      void loadAll();
      return;
    }
    void loadFirstPage();
  }, [loadAll, loadFirstPage]);

  const loadPreviousPage = React.useCallback(async (): Promise<void> => {
    if (!isCursorPaging || previousPageLinks.length === 0) return;
    const cursor = previousPageLinks[previousPageLinks.length - 1];
    await loadCursorPage(
      cursor,
      Math.max(1, currentPage - 1),
      previousPageLinks.slice(0, -1),
      pageSize,
    );
  }, [currentPage, isCursorPaging, loadCursorPage, pageSize, previousPageLinks]);

  const loadNextPage = React.useCallback(async (): Promise<void> => {
    if (!isCursorPaging || !nextLink) return;
    await loadCursorPage(
      nextLink,
      currentPage + 1,
      [...previousPageLinks, currentPageLink],
      pageSize,
    );
  }, [currentPage, currentPageLink, isCursorPaging, loadCursorPage, nextLink, pageSize, previousPageLinks]);

  const setPageSize = React.useCallback(async (nextPageSize: number): Promise<void> => {
    const normalized = normalizePageSize(nextPageSize);
    setPageSizeState(normalized);
    if (isCursorPaging) {
      await loadCursorPage(undefined, 1, [], normalized);
    }
  }, [isCursorPaging, loadCursorPage]);

  const reload = React.useCallback(async (): Promise<void> => {
    if (isCursorPaging) {
      await loadFirstPage();
      return;
    }
    await loadAll();
  }, [isCursorPaging, loadAll, loadFirstPage]);

  const save = React.useCallback(async (
    draft: IAssetDraft,
    id?: number,
  ): Promise<IAsset | undefined> => {
    setIsSaving(true);
    setError(undefined);
    try {
      const saved = await editor.save(draft, id);
      if (isCursorPaging) {
        await loadFirstPage();
      } else {
        setRecords((current) => {
          const existingIndex = current.findIndex((item) => item.id === saved.id);
          if (existingIndex < 0) return [...current, saved];
          return current.map((item) => item.id === saved.id ? saved : item);
        });
      }
      return saved;
    } catch (saveError) {
      const message = toSupportDataAccessMessage(saveError, "Không thể lưu dữ liệu thiết bị.", "Thiết bị");
      setError(message);
      throw new Error(message);
    } finally {
      setIsSaving(false);
    }
  }, [editor, isCursorPaging, loadFirstPage]);

  return {
    records,
    isLoading,
    isSaving,
    isCursorPaging,
    currentPage,
    pageSize,
    canPreviousPage: isCursorPaging && previousPageLinks.length > 0,
    canNextPage: isCursorPaging && Boolean(nextLink),
    error,
    save,
    reload,
    loadAll,
    loadFirstPage,
    loadPreviousPage,
    loadNextPage,
    setPageSize,
  };
};
