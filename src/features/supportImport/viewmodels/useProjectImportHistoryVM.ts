import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";
import type { IProjectImportHistoryEntry, IProjectImportHistoryService } from "../models/IProjectImportHistory";

export function useProjectImportHistoryVM(service: IProjectImportHistoryService) {
  const [entries, setEntries] = React.useState<IProjectImportHistoryEntry[]>([]);
  const [nextLink, setNextLink] = React.useState<string | undefined>();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const mounted = React.useRef(true);
  const listRequest = React.useRef(0);
  const listBusy = React.useRef(false);
  const visited = React.useRef(new Set<string>());
  const entriesRef = React.useRef<IProjectImportHistoryEntry[]>([]);
  const nextLinkRef = React.useRef<string | undefined>();

  const load = React.useCallback(async (cursor?: string): Promise<void> => {
    if (listBusy.current && cursor) return;
    const request = ++listRequest.current;
    listBusy.current = true;
    setLoading(true); setError(null);
    if (!cursor) visited.current.clear();
    try {
      if (cursor && visited.current.has(cursor)) throw new Error("Không thể tải tiếp vì trang lịch sử bị lặp.");
      const page = await service.list(cursor);
      if (!mounted.current || request !== listRequest.current) return;
      if (page.nextLink && (page.nextLink === cursor || visited.current.has(page.nextLink))) throw new Error("Không thể tải tiếp vì trang lịch sử bị lặp.");
      if (cursor) visited.current.add(cursor);
      const merged = cursor ? [...entriesRef.current, ...page.items.filter(item => !entriesRef.current.some(old => old.id === item.id))] : page.items;
      entriesRef.current = merged;
      nextLinkRef.current = page.nextLink;
      setEntries(merged);
      setNextLink(page.nextLink);
    } catch (failure) {
      if (mounted.current && request === listRequest.current) {
        setError(toSupportDataAccessMessage(failure, "Không thể tải lịch sử nhập dữ liệu.", "Nhập dữ liệu"));
      }
    } finally {
      if (mounted.current && request === listRequest.current) { listBusy.current = false; setLoading(false); }
    }
  }, [service]);
  React.useEffect(() => {
    mounted.current = true;
    void load();
    return () => { mounted.current = false; listRequest.current++; };
  }, [load]);

  // Walks the server's cursor pages sequentially until at least minCount entries are loaded
  // (or the history is exhausted / a fetch fails) — powers "jump to page N" over cursor-based paging.
  const ensureLoaded = React.useCallback(async (minCount: number): Promise<void> => {
    while (entriesRef.current.length < minCount && nextLinkRef.current) {
      const cursor = nextLinkRef.current;
      await load(cursor);
      if (nextLinkRef.current === cursor) break;
    }
  }, [load]);

  return { entries, nextLink, loading, error, reload: () => load(), loadMore: () => load(nextLink), ensureLoaded };
}
