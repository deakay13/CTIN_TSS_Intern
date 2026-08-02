import { act } from "react-test-renderer";
import {
  FRM_TRANSIENT_MESSAGE_DURATION_MS,
  useTransientFrmMessage,
} from "@features/dynamicForms/viewmodels/useTransientFrmMessage";
import { renderHook } from "../../../helpers/renderHook";

describe("useTransientFrmMessage", () => {
  it("can be dismissed and automatically expires mutation feedback", async () => {
    const hook = await renderHook(() => useTransientFrmMessage(), {});
    const originalSetTimeout = global.setTimeout;
    const originalClearTimeout = global.clearTimeout;
    let scheduledCallback: (() => void) | undefined;
    let scheduledDelay: number | undefined;
    global.setTimeout = ((callback: () => void, delay?: number) => {
      scheduledCallback = callback;
      scheduledDelay = delay;
      return 1;
    }) as typeof setTimeout;
    global.clearTimeout = (() => undefined) as typeof clearTimeout;

    try {
      act(() => {
        hook.getResult().showMessage("Không thể lưu.");
      });
      expect(hook.getResult().message).toBe("Không thể lưu.");
      expect(scheduledDelay).toBe(FRM_TRANSIENT_MESSAGE_DURATION_MS);

      act(() => {
        scheduledCallback?.();
      });
      expect(hook.getResult().message).toBeUndefined();

      act(() => {
        hook.getResult().showMessage("Lỗi khác.");
        hook.getResult().dismissMessage();
      });
      expect(hook.getResult().message).toBeUndefined();
      hook.unmount();
    } finally {
      global.setTimeout = originalSetTimeout;
      global.clearTimeout = originalClearTimeout;
    }
  });
});
