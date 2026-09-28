import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { toSupportDataAccessMessage } from "@features/supportCore";

export interface ICatalogCursorPage<TRecord> {
  readonly items: readonly TRecord[];
  readonly nextLink?: string;
}

export interface ICatalogCursorPagedEditor<TRecord, TDraft> {
  list(): Promise<readonly TRecord[]>;
  listPage?(request: { pageSize: number; nextLink?: string }): Promise<ICatalogCursorPage<TRecord>>;
  save(draft: TDraft, id?: number): Promise<TRecord>;
}

export interface ICatalogCursorPagedEditorVM<TRecord, TDraft> {
  readonly records: readonly TRecord[];
  readonly isLoading: boolean;
  readonly isSaving: boolean;
  readonly isCursorPaging: boolean;
  readonly currentPage: number;
  readonly pageSize: number;
  readonly canPreviousPage: boolean;
  readonly canNextPage: boolean;
  readonly error?: string;
  save(draft: TDraft, id?: number): Promise<TRecord | undefined>;
  reload(): Promise<void>;
  loadPreviousPage(): Promise<void>;
  loadNextPage(): Promise<void>;
  setPageSize(pageSize: number): Promise<void>;
  loadFirstPage(): Promise<void>;
  loadAll(): Promise<void>;
}

const normalizePageSize = (pageSize: number): number =>
  Math.min(Math.max(Math.floor(pageSize) || 10, 1), 100);

export const useCatalogCursorPagedEditorVM = <TRecord extends { id: number }, TDraft>(
  editor: ICatalogCursorPagedEditor<TRecord, TDraft>,
  fallbackErrorMessage: string,
  resourceName?: string,
  initialPageSize = 10,
): ICatalogCursorPagedEditorVM<TRecord, TDraft> => {
  const isMobile = useIsMobile(768);
  const [records, setRecords] = React.useState<readonly TRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSizeState] = React.useState(
    normalizePageSize(initialPageSize === 10 && isMobile ? 5 : initialPageSize),
  );
  const [currentPageLink, setCurrentPageLink] = React.useState<string>();
  const [nextLink, setNextLink] = React.useState<string>();
  const [previousPageLinks, setPreviousPageLinks] = React.useState<(string | undefined)[]>([]);
  const requestId = React.useRef(0);
  const isCursorPaging = Boolean(editor.listPage);

  const loadAll = React.useCallback(async (): Promise<void> => {
    const activeRequestId = ++requestId.current;
    setIsLoading(true);
    setError(undefined);
    try {
      const items = await editor.list();
      if (requestId.current !== activeRequestId) return;
      setRecords(items);
      setCurrentPage(1);
      setCurrentPageLink(undefined);
      setNextLink(undefined);
      setPreviousPageLinks([]);
    } catch (loadError) {
      if (requestId.current === activeRequestId) {
        setError(toSupportDataAccessMessage(loadError, fallbackErrorMessage, resourceName));
      }
    } finally {
      if (requestId.current === activeRequestId) setIsLoading(false);
    }
  }, [editor, fallbackErrorMessage, resourceName]);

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
      setCurrentPage(targetPage);
      setCurrentPageLink(cursor);
      setNextLink(page.nextLink);
      setPreviousPageLinks(pageHistory);
    } catch (loadError) {
      if (requestId.current === activeRequestId) {
        setError(toSupportDataAccessMessage(loadError, fallbackErrorMessage, resourceName));
      }
    } finally {
      if (requestId.current === activeRequestId) setIsLoading(false);
    }
  }, [editor, fallbackErrorMessage, loadAll, resourceName]);

  const loadFirstPage = React.useCallback(async (): Promise<void> => {
    await loadCursorPage(undefined, 1, [], pageSize);
  }, [loadCursorPage, pageSize]);

  React.useEffect(() => {
    if (editor.listPage) {
      void loadFirstPage();
      return;
    }
    void loadAll();
  }, [editor, loadAll, loadFirstPage]);

  const loadPreviousPage = React.useCallback(async (): Promise<void> => {
    if (!editor.listPage || previousPageLinks.length === 0) return;
    const cursor = previousPageLinks[previousPageLinks.length - 1];
    await loadCursorPage(
      cursor,
      Math.max(1, currentPage - 1),
      previousPageLinks.slice(0, -1),
      pageSize,
    );
  }, [currentPage, editor.listPage, loadCursorPage, pageSize, previousPageLinks]);

  const loadNextPage = React.useCallback(async (): Promise<void> => {
    if (!editor.listPage || !nextLink) return;
    await loadCursorPage(
      nextLink,
      currentPage + 1,
      [...previousPageLinks, currentPageLink],
      pageSize,
    );
  }, [currentPage, currentPageLink, editor.listPage, loadCursorPage, nextLink, pageSize, previousPageLinks]);

  const setPageSize = React.useCallback(async (nextPageSize: number): Promise<void> => {
    const normalized = normalizePageSize(nextPageSize);
    setPageSizeState(normalized);
    if (editor.listPage) {
      await loadCursorPage(undefined, 1, [], normalized);
    }
  }, [editor.listPage, loadCursorPage]);

  const reload = React.useCallback(async (): Promise<void> => {
    if (editor.listPage) {
      await loadFirstPage();
      return;
    }
    await loadAll();
  }, [editor.listPage, loadAll, loadFirstPage]);

  const save = React.useCallback(async (
    draft: TDraft,
    id?: number,
  ): Promise<TRecord | undefined> => {
    setIsSaving(true);
    setError(undefined);
    try {
      const saved = await editor.save(draft, id);
      if (editor.listPage) {
        await loadFirstPage();
      } else {
        setRecords((current) => {
          const existingIndex = current.findIndex((item) => item.id === saved.id);
          return existingIndex < 0
            ? [...current, saved]
            : current.map((item) => item.id === saved.id ? saved : item);
        });
      }
      return saved;
    } catch (saveError) {
      const message = toSupportDataAccessMessage(saveError, fallbackErrorMessage, resourceName);
      setError(message);
      throw new Error(message);
    } finally {
      setIsSaving(false);
    }
  }, [editor, fallbackErrorMessage, loadFirstPage, resourceName]);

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
    loadPreviousPage,
    loadNextPage,
    setPageSize,
    loadFirstPage,
    loadAll,
  };
};
