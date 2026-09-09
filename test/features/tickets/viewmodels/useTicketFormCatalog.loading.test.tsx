import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { useTicketFormCatalog, IUseTicketFormCatalogOptions } from "@features/tickets/viewmodels/useTicketFormCatalog";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

let catalog: ReturnType<typeof useTicketFormCatalog>;
function Harness({ options }: { options: IUseTicketFormCatalogOptions }) {
  catalog = useTicketFormCatalog(options);
  return null;
}

describe("initial ticket catalog loading", () => {
  let renderer: ReactTestRenderer;
  afterEach(() => { if (renderer) act(() => renderer.unmount()); });

  it("waits for every catalog request and projects, including empty results", async () => {
    const customers = deferred<any[]>(), teams = deferred<any[]>(), projects = deferred<any[]>();
    const options: IUseTicketFormCatalogOptions = { mode: "assignment", activeCustomerId: 1,
      catalogAdapter: { loadCustomers: () => customers.promise, loadSupportTeams: () => teams.promise,
        loadProjects: () => projects.promise } as any };
    await act(async () => { renderer = create(<Harness options={options} />); });
    expect(catalog.isLoading).toBe(true);
    await act(async () => { customers.resolve([]); teams.resolve([]); });
    expect(catalog.isLoading).toBe(true);
    await act(async () => { projects.resolve([]); });
    expect(catalog.isLoading).toBe(false);
  });

  it("settles failures and exposes loading again during retry", async () => {
    const failed = deferred<any[]>(), retry = deferred<any[]>();
    const loadSupportTeams = jest.fn().mockReturnValueOnce(failed.promise).mockReturnValueOnce(retry.promise);
    const options: IUseTicketFormCatalogOptions = { mode: "assignment",
      catalogAdapter: { loadCustomers: async () => [], loadSupportTeams } as any };
    await act(async () => { renderer = create(<Harness options={options} />); });
    await act(async () => { failed.reject(new Error("Không thể tải nhóm")); });
    expect(catalog.isLoading).toBe(false);
    expect(catalog.error).toBeTruthy();
    await act(async () => { catalog.retry(); });
    expect(catalog.isLoading).toBe(true);
    expect(catalog.error).toBeUndefined();
    await act(async () => { retry.resolve([]); });
    expect(catalog.isLoading).toBe(false);
  });

  it("ignores an old opening's response after request identity changes", async () => {
    const oldTeams = deferred<any[]>(), newTeams = deferred<any[]>();
    const options: IUseTicketFormCatalogOptions = { mode: "assignment", requestKey: "old",
      catalogAdapter: { loadCustomers: async () => [], loadSupportTeams: jest.fn()
        .mockReturnValueOnce(oldTeams.promise).mockReturnValueOnce(newTeams.promise) } as any };
    await act(async () => { renderer = create(<Harness options={options} />); });
    await act(async () => { renderer.update(<Harness options={{ ...options, requestKey: "new" }} />); });
    await act(async () => { oldTeams.resolve([{ value: "old", label: "Old" }]); });
    expect(catalog.isLoading).toBe(true);
    expect(catalog.supportTeams).toEqual([]);
    await act(async () => { newTeams.resolve([{ value: "new", label: "New" }]); });
    expect(catalog.isLoading).toBe(false);
    expect(catalog.supportTeams[0].value).toBe("new");
  });

  it("does not wait for network reads in idle mode or without an adapter", async () => {
    await act(async () => { renderer = create(<Harness options={{ mode: "assignment" }} />); });
    expect(catalog.isLoading).toBe(false);
    const loadCustomers = jest.fn();
    await act(async () => { renderer.update(<Harness options={{ mode: "idle", catalogAdapter: { loadCustomers } as any }} />); });
    expect(catalog.isLoading).toBe(false);
    expect(loadCustomers).not.toHaveBeenCalled();
  });
});
