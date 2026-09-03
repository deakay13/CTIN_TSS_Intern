import type { ITicket, ITicketEvent } from "@features/tickets";
import {
  useTicketDetailVM,
  type ITicketDetailDataSource,
} from "@features/tickets/viewmodels/useTicketDetailVM";
import { act } from "react-test-renderer";
import { renderHook } from "../../../helpers/renderHook";

const createTicket = (overrides: Partial<ITicket> = {}): ITicket => ({
  id: 11,
  ticketNumber: "TSS-0011",
  source: "Portal",
  status: "InProgress",
  region: "North",
  summary: "Mất kết nối",
  requesterEmail: "requester@ctin.vn",
  ...overrides,
});

const createEvent = (): ITicketEvent => ({
  ticketId: 11,
  type: "Created",
  actor: { email: "dispatcher@ctin.vn", displayName: "Dispatcher" },
  occurredAt: new Date("2026-07-22T08:00:00.000Z"),
  changes: {},
});

describe("useTicketDetailVM", () => {
  it("refreshes the ticket and timeline after an executed command", async () => {
    let currentTicket = createTicket();
    const dataSource: ITicketDetailDataSource = {
      loadTicket: jest.fn().mockImplementation(async () => currentTicket),
      loadEvents: jest.fn().mockResolvedValue([createEvent()]),
    };
    const command = jest.fn().mockImplementation(async () => {
      currentTicket = createTicket({ status: "Resolved", resolution: "Đã khôi phục kết nối" });
    });

    const hook = await renderHook(
      () => useTicketDetailVM({ ticketId: 11, dataSource }),
      {},
    );

    await act(async () => {
      await hook.getResult().runCommand(command);
    });

    expect(hook.getResult().ticket?.status).toBe("Resolved");
    expect(hook.getResult().ticket?.resolution).toBe("Đã khôi phục kết nối");
    expect(dataSource.loadTicket).toHaveBeenCalledTimes(2);
    expect(dataSource.loadEvents).toHaveBeenCalledTimes(2);
  });

  it("reloads the latest Ticket after a concurrency conflict and retains the command error", async () => {
    let currentTicket = createTicket({ version: '\"3\"' });
    const dataSource: ITicketDetailDataSource = {
      loadTicket: jest.fn().mockImplementation(async () => currentTicket),
      loadEvents: jest.fn().mockResolvedValue([createEvent()]),
    };
    const hook = await renderHook(
      () => useTicketDetailVM({ ticketId: 11, dataSource }),
      {},
    );
    const command = jest.fn().mockImplementation(async () => {
      currentTicket = createTicket({ version: '\"4\"' });
      throw new Error("Ticket version has changed.");
    });

    let commandError: unknown;
    await act(async () => {
      try {
        await hook.getResult().runCommand(command);
      } catch (error) {
        commandError = error;
      }
    });

    expect(commandError).toEqual(expect.objectContaining({ message: expect.stringContaining("Phiếu đã được người khác cập nhật") }));
    expect(hook.getResult().ticket?.version).toBe('\"4\"');
    expect(hook.getResult().error).toBe("Phiếu đã được người khác cập nhật. Vui lòng tải lại dữ liệu rồi thực hiện lại thao tác.");
    expect(dataSource.loadTicket).toHaveBeenCalledTimes(2);
    expect(dataSource.loadEvents).toHaveBeenCalledTimes(2);
  });

  it("keeps the real SLA reconciliation cause instead of overwriting it with the stale-version warning", async () => {
    const reconcilePendingSla = jest.fn()
      .mockResolvedValueOnce({
        ok: false,
        code: "RetryRequired",
        message: "Ticket đã thay đổi; cần xác nhận đồng bộ thủ công.",
      })
      .mockResolvedValueOnce({
        ok: false,
        code: "RetryRequired",
        message: "Ticket-SLA operation đang chờ đồng bộ lại: Ticket #11 has no persisted SLA row.",
      });
    const dataSource: ITicketDetailDataSource = {
      loadTicket: jest.fn().mockResolvedValue(createTicket({ version: '"4"' })),
      loadEvents: jest.fn().mockResolvedValue([createEvent()]),
      reconcilePendingSla,
    };
    const hook = await renderHook(
      () => useTicketDetailVM({ ticketId: 11, dataSource }),
      {},
    );

    await act(async () => {
      await hook.getResult().reconcilePendingSla();
    });

    expect(reconcilePendingSla).toHaveBeenNthCalledWith(1, 11, "SafeOnly");
    expect(reconcilePendingSla).toHaveBeenNthCalledWith(2, 11, "UserConfirmed");
    expect(hook.getResult().slaSyncError).toContain("no persisted SLA row");
    expect(hook.getResult().slaSyncError).not.toBe("Ticket đã thay đổi; cần xác nhận đồng bộ thủ công.");
    expect(hook.getResult().slaSyncRetryable).toBe(true);
    expect(dataSource.loadTicket).toHaveBeenCalledTimes(2);
    expect(dataSource.loadEvents).toHaveBeenCalledTimes(2);
  });
});
