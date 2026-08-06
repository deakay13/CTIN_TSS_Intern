import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { IBusinessCalendar } from "../../models/IBusinessCalendar";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaCatalogStatusLabel } from "../SlaUiLabels";
import { BusinessCalendarFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../pages/SlaManagementPage.module.scss";

export const SlaCalendarsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const toast = useToast();
  const [seed, setSeed] = React.useState<IBusinessCalendar>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const filteredCalendars = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.calendars.filter((calendar) => {
      const matchesStatus = selectedStatus === "all" || (selectedStatus === "active" ? calendar.isActive : !calendar.isActive);
      const haystack = [calendar.code, calendar.name, calendar.timeZone].join(" ").toLowerCase();
      return matchesStatus && (!query || haystack.indexOf(query) >= 0);
    });
  }, [searchText, selectedStatus, vm.calendars]);

  const columns = React.useMemo<Column<IBusinessCalendar>[]>(() => [
    {
      id: "code",
      title: "Mã lịch làm việc",
      width: "160px",
      sortAccessor: (calendar) => calendar.code,
      render: (calendar) => <strong>{calendar.code}</strong>,
    },
    {
      id: "name",
      title: "Tên lịch làm việc",
      width: "220px",
      render: (calendar) => calendar.name,
    },
    {
      id: "timezone",
      title: "Múi giờ",
      width: "170px",
      render: (calendar) => calendar.timeZone,
    },
    {
      id: "periods",
      title: "Giờ làm việc",
      width: "130px",
      render: (calendar) => `${calendar.workingPeriods.length} khung giờ`,
    },
    {
      id: "holidays",
      title: "Ngày nghỉ",
      width: "100px",
      render: (calendar) => calendar.holidays.length,
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "110px",
      render: (calendar) => {
        const status = calendar.isActive ? "Active" : "Inactive";
        return (
          <span className={styles.statusBadge} data-status={status}>
            {slaCatalogStatusLabel(status)}
          </span>
        );
      },
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (calendar) => vm.canManageCatalog ? (
        <SlaOverflowActions
          ariaLabel={`Thao tác với ${calendar.code}`}
          actions={[{
            key: "edit",
            text: "Chỉnh sửa",
            iconName: "Edit",
            onClick: () => { setSeed(calendar); setFormOpen(true); },
          }]}
        />
      ) : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
    },
  ], [vm.canManageCatalog]);

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "T\u1ed5ng calendar", value: vm.calendars.length },
        {
          label: "\u0110ang ho\u1ea1t \u0111\u1ed9ng",
          value: vm.calendars.filter((item) => item.isActive).length,
          tone: "success",
        },
        {
          label: "Ng\u1eebng ho\u1ea1t \u0111\u1ed9ng",
          value: vm.calendars.filter((item) => !item.isActive).length,
        },
        {
          label: "Ng\u00e0y ngh\u1ec9 c\u1ea5u h\u00ecnh",
          value: vm.calendars.reduce(
            (total, item) => total + item.holidays.length,
            0,
          ),
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.catalogFilters}>
          <select aria-label="Lọc trạng thái calendar" value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value)}>
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </select>
        </div>
        <div className={styles.catalogActions}>
          <input className={styles.catalogSearch} aria-label="Tìm kiếm Business Calendar" placeholder="Tìm kiếm calendar..." type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          {vm.canManageCatalog && (
            <ActionButton
              iconName="Add"
              label="Thêm calendar"
              onClick={() => {
                setSeed(undefined);
                setFormOpen(true);
              }}
              variant="full"
            />
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        emptyDescription="Tạo calendar trước khi publish policy BusinessHours."
        emptyTitle="Chưa có Business Calendar"
        items={[...filteredCalendars]}
      />

      <BusinessCalendarFlow
        onCancel={() => setFormOpen(false)}
        onSave={async (calendar) => {
          const saved = await vm.saveCalendar(calendar);
          if (saved) toast.success(calendar.id > 0
            ? "Cập nhật lịch làm việc thành công."
            : "Tạo lịch làm việc thành công.");
          else toast.error(vm.error || "Không thể lưu lịch làm việc. Kiểm tra mã lịch, múi giờ và giờ làm việc.");
          return saved;
        }}
        open={formOpen}
        seed={seed}
      />
    </>
  );
};

export default SlaCalendarsSection;
