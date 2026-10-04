import * as React from "react";

import type { SlaSection } from "../components/layout/SlaSectionNavigation";
import type { ISlaMetric } from "../components/layout/SlaMetricStrip";
import type { ISlaAdministrationViewModel } from "../viewmodels/useSlaAdministrationVM";

export const useSlaSectionMetrics = (
  section: SlaSection,
  vm: ISlaAdministrationViewModel,
  showNotificationLog = false,
): ReadonlyArray<ISlaMetric> => {
  return React.useMemo<ReadonlyArray<ISlaMetric>>(() => {
    switch (section) {
      case "definitions": {
        const published = vm.policies.filter((p) => p.status === "Published").length;
        const draft = vm.policies.filter((p) => p.status === "Draft").length;
        const archived = vm.policies.filter((p) => p.status === "Archived").length;
        return [
          { label: "Tổng số SLA", value: vm.policies.length, tone: "info", icon: "FileTemplate" },
          { label: "Đã phát hành", value: published, tone: "success", icon: "CheckMark" },
          { label: "Bản nháp", value: draft, tone: "warning", icon: "Edit" },
          { label: "Đã lưu trữ", value: archived, tone: "neutral", icon: "Archive" },
        ];
      }

      case "mappings": {
        const effectiveMappings = vm.mappingLinkProjections.filter(
          (projection) => projection.status === "Active",
        );
        const expiredMappings = vm.mappingLinkProjections.filter(
          (projection) => projection.status === "Expired",
        );
        const uniqueProjects = new Set(vm.mappings.map((item) => item.projectId)).size;
        return [
          { label: "Tổng liên kết", value: vm.mappings.length, tone: "info", icon: "Link" },
          { label: "Đang hiệu lực", value: effectiveMappings.length, tone: "success", icon: "CheckMark" },
          {
            label: "Hết hạn",
            value: expiredMappings.length,
            tone: expiredMappings.length ? "danger" : "neutral",
            icon: "Warning",
          },
          { label: "Dự án áp dụng", value: uniqueProjects, tone: "primary", icon: "Suitcase" },
        ];
      }

      case "calendars": {
        const calendarStatus = (calendar: { status?: string; isActive?: boolean }): string =>
          calendar.status || (calendar.isActive ? "Published" : "Draft");
        const published = vm.calendars.filter((item) => calendarStatus(item) === "Published").length;
        const draft = vm.calendars.filter((item) => calendarStatus(item) === "Draft").length;
        const holidaysCount = vm.calendars.reduce(
          (total, item) => total + (item.holidays ? item.holidays.length : 0),
          0,
        );
        return [
          { label: "Tổng lịch chính sách", value: vm.calendars.length, tone: "info", icon: "Calendar" },
          { label: "Đã phát hành", value: published, tone: "success", icon: "CheckMark" },
          { label: "Bản nháp", value: draft, tone: "warning", icon: "Edit" },
          { label: "Ngày nghỉ cấu hình", value: holidaysCount, tone: "neutral", icon: "Vacation" },
        ];
      }

      case "calendarExceptions": {
        const holidays = vm.calendarExceptions.filter((item) => item.dayType === "Holiday").length;
        const specialWorkdays = vm.calendarExceptions.filter(
          (item) => item.dayType === "SpecialWorkday",
        ).length;
        const inUse = vm.calendarExceptions.filter((item) => item.status !== "Archived").length;
        return [
          { label: "Tổng ngày dùng chung", value: vm.calendarExceptions.length, tone: "info", icon: "CalendarWorkWeek" },
          { label: "Ngày nghỉ lễ", value: holidays, tone: "success", icon: "EventDate" },
          { label: "Ngày làm bù", value: specialWorkdays, tone: "warning", icon: "Work" },
          { label: "Đang sử dụng", value: inUse, tone: "primary", icon: "Clock" },
        ];
      }

      case "warnings": {
        const active = vm.warnings.filter((item) => item.isActive).length;
        const escalations = vm.warnings.filter((item) => item.action !== "Warn").length;
        const unassigned = vm.warnings.filter((item) => item.recipientTargets.length === 0).length;
        return [
          { label: "Tổng cảnh báo", value: vm.warnings.length, tone: "info", icon: "Warning" },
          { label: "Đang hoạt động", value: active, tone: "success", icon: "CheckMark" },
          { label: "Quy tắc chuyển cấp", value: escalations, tone: "warning", icon: "Flow" },
          {
            label: "Chưa gán người nhận",
            value: unassigned,
            tone: unassigned ? "danger" : "neutral",
            icon: "PeopleBlock",
          },
        ];
      }

      case "events": {
        if (showNotificationLog) {
          const pending = vm.notificationLogs.filter(
            (item) => item.status === "Pending" || item.status === "Processing",
          ).length;
          const sent = vm.notificationLogs.filter((item) => item.status === "Sent").length;
          const failed = vm.notificationLogs.filter((item) => item.status === "Failed").length;
          const deadLettered = vm.notificationLogs.filter((item) => item.status === "DeadLetter").length;
          return [
            { label: "Tổng thông báo", value: vm.notificationLogs.length, tone: "info", icon: "Mail" },
            { label: "Đang chờ gửi", value: pending, tone: "info", icon: "Processing" },
            { label: "Đã gửi", value: sent, tone: "success", icon: "CheckMark" },
            { label: "Gửi lỗi / ngừng xử lý", value: failed + deadLettered, tone: "danger", icon: "ErrorBadge" },
          ];
        }

        const onTrack = vm.ticketSlaItems.filter(
          ({ readModel }) => readModel.state === "OnTrack",
        ).length;
        const met = vm.ticketSlaItems.filter(
          ({ readModel }) => readModel.state === "Met",
        ).length;
        const atRisk = vm.ticketSlaItems.filter(
          ({ readModel }) => readModel.state === "AtRisk",
        ).length;
        const breached = vm.ticketSlaItems.filter(
          ({ readModel }) => readModel.state === "Breached",
        ).length;
        return [
          {
            label: "Tổng phiếu theo dõi",
            value: vm.ticketSlaItems.length,
            tone: "info",
            icon: "Ticket",
          },
          { label: "Đang đúng hạn", value: onTrack, tone: "success", icon: "Clock" },
          { label: "Đạt SLA", value: met, tone: "success", icon: "CheckMark" },
          { label: "Có nguy cơ", value: atRisk, tone: "warning", icon: "Warning" },
          {
            label: "Đã vi phạm",
            value: breached,
            tone: breached ? "danger" : "neutral",
            icon: "ErrorBadge",
          },
        ];
      }

      default:
        return [];
    }
  }, [section, showNotificationLog, vm]);
};
