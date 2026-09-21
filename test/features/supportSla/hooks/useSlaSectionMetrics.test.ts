import { renderHook } from "../../../helpers/renderHook";

import type { ISlaAdministrationViewModel } from "@features/supportSla/viewmodels/useSlaAdministrationVM";
import type { SlaSection } from "@features/supportSla/components/layout/SlaSectionNavigation";
import { useSlaSectionMetrics } from "@features/supportSla/hooks/useSlaSectionMetrics";

describe("useSlaSectionMetrics", () => {
  const createMockVm = (): ISlaAdministrationViewModel => ({
    policies: [
      { id: 1, code: "SLA-01", status: "Published" } as any,
      { id: 2, code: "SLA-02", status: "Draft" } as any,
      { id: 3, code: "SLA-03", status: "Archived" } as any,
    ],
    mappings: [
      { id: 10, projectId: 101, slaDefinitionId: 1, severity: "Critical" } as any,
      { id: 11, projectId: 102, slaDefinitionId: 1, severity: "Major" } as any,
    ],
    mappingLinkProjections: [
      { id: 10, status: "Active" } as any,
      { id: 11, status: "Expired" } as any,
    ],
    projects: [
      { id: 101, name: "Project Alpha" } as any,
      { id: 102, name: "Project Beta" } as any,
    ],
    calendars: [
      { id: 1, code: "CAL-01", status: "Published", holidays: [{ name: "New Year" }] } as any,
      { id: 2, code: "CAL-02", status: "Draft", holidays: [{ name: "Tet 1" }, { name: "Tet 2" }] } as any,
    ],
    calendarExceptions: [
      { id: 1, name: "Le 30-4", dayType: "Holiday", status: "Published" } as any,
      { id: 2, name: "Lam bu", dayType: "SpecialWorkday", status: "Published" } as any,
      { id: 3, name: "Cu", dayType: "Holiday", status: "Archived" } as any,
    ],
    warnings: [
      { id: 1, name: "Warn 1", isActive: true, action: "Warn", recipientTargets: ["Assignee"] } as any,
      { id: 2, name: "Escalate 1", isActive: true, action: "Escalate", recipientTargets: [] } as any,
      { id: 3, name: "Disabled", isActive: false, action: "Warn", recipientTargets: [] } as any,
    ],
    ticketSlaItems: [
      { readModel: { ticketCode: "T-01", state: "OnTrack" } } as any,
      { readModel: { ticketCode: "T-02", state: "Met" } } as any,
      { readModel: { ticketCode: "T-03", state: "AtRisk" } } as any,
      { readModel: { ticketCode: "T-04", state: "Breached" } } as any,
    ],
    ticketSlaReadModel: {
      events: [],
      items: [],
      metrics: {
        totalTickets: 4,
        metCount: 1,
        breachedCount: 1,
        atRiskCount: 1,
        onTrackCount: 1,
        averageFirstResponseMinutes: 10,
        averageResolutionMinutes: 60,
      },
    },
  } as unknown as ISlaAdministrationViewModel);

  it("calculates correct metrics for definitions section", async () => {
    const vm = createMockVm();
    const hook = await renderHook(
      ({ section }) => useSlaSectionMetrics(section, vm),
      { section: "definitions" as SlaSection },
    );
    const metrics = hook.getResult();
    expect(metrics).toHaveLength(4);
    expect(metrics[0]).toEqual(expect.objectContaining({ label: "Tổng số SLA", value: 3, tone: "info", icon: "FileTemplate" }));
    expect(metrics[1]).toEqual(expect.objectContaining({ label: "Đã phát hành", value: 1, tone: "success", icon: "CheckMark" }));
    expect(metrics[2]).toEqual(expect.objectContaining({ label: "Bản nháp", value: 1, tone: "warning", icon: "Edit" }));
    expect(metrics[3]).toEqual(expect.objectContaining({ label: "Đã lưu trữ", value: 1, tone: "neutral", icon: "Archive" }));
  });

  it("calculates correct metrics for mappings section", async () => {
    const vm = createMockVm();
    const hook = await renderHook(
      ({ section }) => useSlaSectionMetrics(section, vm),
      { section: "mappings" as SlaSection },
    );
    const metrics = hook.getResult();
    expect(metrics).toHaveLength(4);
    expect(metrics[0]).toEqual(expect.objectContaining({ label: "Tổng liên kết", value: 2, tone: "info", icon: "Link" }));
    expect(metrics[1]).toEqual(expect.objectContaining({ label: "Đang hiệu lực", value: 1, tone: "success", icon: "CheckMark" }));
    expect(metrics[2]).toEqual(expect.objectContaining({ label: "Hết hạn", value: 1, tone: "danger", icon: "Warning" }));
    expect(metrics[3]).toEqual(expect.objectContaining({ label: "Dự án áp dụng", value: 2, tone: "primary", icon: "Suitcase" }));
  });

  it("calculates correct metrics for calendars section", async () => {
    const vm = createMockVm();
    const hook = await renderHook(
      ({ section }) => useSlaSectionMetrics(section, vm),
      { section: "calendars" as SlaSection },
    );
    const metrics = hook.getResult();
    expect(metrics).toHaveLength(4);
    expect(metrics[0]).toEqual(expect.objectContaining({ label: "Tổng lịch chính sách", value: 2, tone: "info", icon: "Calendar" }));
    expect(metrics[1]).toEqual(expect.objectContaining({ label: "Đã phát hành", value: 1, tone: "success", icon: "CheckMark" }));
    expect(metrics[2]).toEqual(expect.objectContaining({ label: "Bản nháp", value: 1, tone: "warning", icon: "Edit" }));
    expect(metrics[3]).toEqual(expect.objectContaining({ label: "Ngày nghỉ cấu hình", value: 3, tone: "neutral", icon: "Vacation" }));
  });

  it("calculates correct metrics for calendarExceptions section", async () => {
    const vm = createMockVm();
    const hook = await renderHook(
      ({ section }) => useSlaSectionMetrics(section, vm),
      { section: "calendarExceptions" as SlaSection },
    );
    const metrics = hook.getResult();
    expect(metrics).toHaveLength(4);
    expect(metrics[0]).toEqual(expect.objectContaining({ label: "Tổng ngày dùng chung", value: 3, tone: "info", icon: "CalendarWorkWeek" }));
    expect(metrics[1]).toEqual(expect.objectContaining({ label: "Ngày nghỉ lễ", value: 2, tone: "success", icon: "EventDate" }));
    expect(metrics[2]).toEqual(expect.objectContaining({ label: "Ngày làm bù", value: 1, tone: "warning", icon: "Work" }));
    expect(metrics[3]).toEqual(expect.objectContaining({ label: "Đang sử dụng", value: 2, tone: "primary", icon: "Clock" }));
  });

  it("calculates correct metrics for warnings section", async () => {
    const vm = createMockVm();
    const hook = await renderHook(
      ({ section }) => useSlaSectionMetrics(section, vm),
      { section: "warnings" as SlaSection },
    );
    const metrics = hook.getResult();
    expect(metrics).toHaveLength(4);
    expect(metrics[0]).toEqual(expect.objectContaining({ label: "Tổng cảnh báo", value: 3, tone: "info", icon: "Warning" }));
    expect(metrics[1]).toEqual(expect.objectContaining({ label: "Đang hoạt động", value: 2, tone: "success", icon: "CheckMark" }));
    expect(metrics[2]).toEqual(expect.objectContaining({ label: "Quy tắc chuyển cấp", value: 1, tone: "warning", icon: "Flow" }));
    expect(metrics[3]).toEqual(expect.objectContaining({ label: "Chưa gán người nhận", value: 2, tone: "danger", icon: "PeopleBlock" }));
  });

  it("calculates correct metrics for events section", async () => {
    const vm = createMockVm();
    const hook = await renderHook(
      ({ section }) => useSlaSectionMetrics(section, vm),
      { section: "events" as SlaSection },
    );
    const metrics = hook.getResult();
    expect(metrics).toHaveLength(4);
    expect(metrics[0]).toEqual(expect.objectContaining({ label: "Tổng phiếu theo dõi", value: 4, tone: "info", icon: "Ticket" }));
    expect(metrics[1]).toEqual(expect.objectContaining({ label: "Đúng hạn", value: 2, tone: "success", icon: "CheckMark" }));
    expect(metrics[2]).toEqual(expect.objectContaining({ label: "Có nguy cơ", value: 1, tone: "warning", icon: "Warning" }));
    expect(metrics[3]).toEqual(expect.objectContaining({ label: "Đã vi phạm", value: 1, tone: "danger", icon: "ErrorBadge" }));
  });

  it("uses notification count for the events header while the warning log is open", async () => {
    const vm = {
      ...createMockVm(),
      notificationLogs: [
        { status: "Pending" },
        { status: "Processing" },
        { status: "Sent" },
        { status: "Sent" },
        { status: "Failed" },
        { status: "DeadLetter" },
      ],
    } as unknown as ISlaAdministrationViewModel;
    const hook = await renderHook(
      ({ showNotificationLog }) => useSlaSectionMetrics("events", vm, showNotificationLog),
      { showNotificationLog: true },
    );
    const metrics = hook.getResult();

    expect(metrics).toHaveLength(4);
    expect(metrics[0]).toEqual(expect.objectContaining({ label: "Tổng thông báo", value: 6, tone: "info", icon: "Mail" }));
    expect(metrics[1]).toEqual(expect.objectContaining({ label: "Đang chờ gửi", value: 2, tone: "info", icon: "Processing" }));
    expect(metrics[2]).toEqual(expect.objectContaining({ label: "Đã gửi", value: 2, tone: "success", icon: "CheckMark" }));
    expect(metrics[3]).toEqual(expect.objectContaining({ label: "Gửi lỗi / ngừng xử lý", value: 2, tone: "danger", icon: "ErrorBadge" }));
  });
});
