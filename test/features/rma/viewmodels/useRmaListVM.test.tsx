/** @jest-environment jsdom */
import { act } from "react-test-renderer";
import { useRmaListVM } from "@features/rma/viewmodels/useRmaListVM";
import { flushPromises, renderHook } from "../../../helpers/renderHook";

describe("useRmaListVM", () => {
  test("uses opaque cursor history and keeps filters separate until Apply", async () => {
    const listPage = jest.fn()
      .mockResolvedValueOnce({ items: [{ id: 1 }], nextLink: "opaque-next", visibleCount: 1 })
      .mockResolvedValueOnce({ items: [{ id: 2 }], nextLink: undefined, visibleCount: 1 })
      .mockResolvedValueOnce({ items: [{ id: 1 }], nextLink: "opaque-next", visibleCount: 1 })
      .mockResolvedValue({ items: [], nextLink: undefined, visibleCount: 0 });
    const actor = { email: "user@ctin.vn", displayName: "A" };
    const service = { listPage } as any;
    const hook = await renderHook(() => useRmaListVM({
      actor, service, searchDelayMs: 1,
    }), {});
    expect(hook.getResult().hasNext).toBe(true);
    act(() => hook.getResult().setFilter("statuses", ["Draft"]));
    expect(listPage).toHaveBeenCalledTimes(1);
    act(() => hook.getResult().next());
    await act(async () => { await flushPromises(); });
    expect(listPage.mock.calls[1][0].nextLink).toBe("opaque-next");
    act(() => hook.getResult().previous());
    await act(async () => { await flushPromises(); });
    expect(listPage.mock.calls[2][0].nextLink).toBeUndefined();
    act(() => hook.getResult().apply());
    await act(async () => { await flushPromises(); });
    expect(listPage.mock.calls[3][0]).toMatchObject({ statuses: ["Draft"], pageSize: 50 });
    expect(hook.getResult().isEmpty).toBe(true);
    hook.unmount();
  });

  test("applies the device history filter to the initial repository query", async () => {
    const listPage = jest.fn().mockResolvedValue({ items: [], nextLink: undefined, visibleCount: 0 });
    const actor = { email: "user@ctin.vn", displayName: "A" };
    const service = { listPage } as any;
    const hook = await renderHook(() => useRmaListVM({
      actor,
      service,
      initialDeviceId: 501,
    }), {});

    expect(listPage).toHaveBeenCalledWith(
      expect.objectContaining({ oldDeviceId: 501, pageSize: 50 }),
      expect.objectContaining({ email: "user@ctin.vn" }),
    );
    hook.unmount();
  });
});
