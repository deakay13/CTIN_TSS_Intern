import * as React from "react";
import SidePanel from "@core/ui/SidePanel/SidePanel";
import { Label } from "@fluentui/react/lib/Label";
import { Text } from "@fluentui/react/lib/Text";
import { Icon } from "@fluentui/react/lib/Icon";
import { IconButton } from "@fluentui/react/lib/Button";
import { Separator } from "@fluentui/react/lib/Separator";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import { DetailsList, DetailsListLayoutMode, SelectionMode, type IColumn } from "@fluentui/react/lib/DetailsList";
import { mergeStyles } from "@fluentui/react/lib/Styling";
import { Shimmer, ShimmerElementType } from "@fluentui/react/lib/Shimmer";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import CatalogOverflowActions from "../CatalogOverflowActions";
import type { ISupportProject } from "../../models/ISupportProject";
import { formatDateDisplay } from "../../helpers/utils";
import type { IProjectPo } from "../../models/IProjectPo";
import ProjectPoList from "./ProjectPoList";
import { ProjectDeviceSupportPeriodList } from "./ProjectDeviceSupportPeriodList";
import type { IProjectDeviceSupportPeriod } from "../../models/IProjectPo";
import { toSupportDataAccessMessage } from "@features/supportCore";

const formatProjectNameForTable = (value?: string): string => {
  const normalized = (value || "").trim().toLocaleLowerCase("vi-VN");
  return normalized
    ? normalized.charAt(0).toLocaleUpperCase("vi-VN") + normalized.slice(1)
    : "";
};

export interface IProjectDetailPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  project?: ISupportProject | null;
  getAssetsHref?: (project: ISupportProject) => string | undefined;
  getCustomerHref?: (project: ISupportProject) => string | undefined;
  loadProjectPos?: (projectId: number) => Promise<readonly IProjectPo[]>;
  loadSupportPeriods?: (projectId: number) => Promise<readonly IProjectDeviceSupportPeriod[]>;
}

const parseDeviceList = (project: ISupportProject) => {
  if (project.fullDevices && project.fullDevices.length > 0) {
    return project.fullDevices.map(d => ({
      id: String(d.id),
      name: d.name,
      vendor: project.vendorID || "—"
    }));
  }

  // Fallback to deviceName
  const names = (String(project.deviceName || "")).split(";").map(s => s.trim());
  const list = [];
  for (let i = 0; i < names.length; i++) {
    if (names[i]) {
      list.push({
        id: String(i),
        name: names[i] || "—",
        vendor: project.vendorID || "—",
      });
    }
  }
  return list;
};

interface IProjectDeviceSummary {
  id: string;
  name: string;
  vendor: string;
}

const addSearchToHref = (href: string, search: string): string =>
  `${href}${href.indexOf("?") >= 0 ? "&" : "?"}search=${encodeURIComponent(search)}`;

const centerPaginationClass = mergeStyles({
  justifyContent: "center !important",
});

const DetailRow: React.FC<{ label: string; value?: React.ReactNode; isAlert?: boolean; isImportant?: boolean; isLoading?: boolean }> = ({ label, value, isAlert, isImportant, isLoading }) => (
  <div>
    <Label style={{ padding: 0, color: "#605e5c", fontSize: "11px", fontWeight: 400, textTransform: "uppercase" }}>{label}</Label>
    <div style={{
      fontSize: "13px",
      color: isAlert ? "#a80000" : (isImportant ? "#0078d4" : "#201f1e"),
      fontWeight: isImportant || isAlert ? 600 : 400,
      marginTop: "2px",
      wordBreak: "break-word"
    }}>
      {isLoading ? <Shimmer width="70%" /> : (value || "—")}
    </div>
  </div>
);

const SectionHeader: React.FC<{ title: string; iconName: string }> = ({ title, iconName }) => (
  <div style={{ display: "flex", alignItems: "center", gap: "6px", margin: "0 0 4px 0" }}>
    <Icon iconName={iconName} style={{ fontSize: "15px", color: "#0078d4" }} />
    <Text variant="medium" style={{ fontSize: "12px", fontWeight: 700, color: "#605e5c", textTransform: "uppercase", letterSpacing: "0.5px", margin: 0 }}>{title}</Text>
  </div>
);

const cardStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "8px",
  background: "#ffffff",
  border: "1px solid #edebe9",
  borderRadius: "8px",
  padding: "12px 14px",
};

export const ProjectDetailPanel: React.FC<IProjectDetailPanelProps> = ({
  isOpen,
  onDismiss,
  project,
  getAssetsHref,
  getCustomerHref,
  loadProjectPos,
  loadSupportPeriods,
}) => {
  const devices = React.useMemo(() => project ? parseDeviceList(project) : [], [project]);
  const assetsHref = project ? getAssetsHref?.(project) : undefined;
  const deviceColumns = React.useMemo<Column<IProjectDeviceSummary>[]>(() => {
    const columns: Column<IProjectDeviceSummary>[] = [
      { id: "name", title: "Thiết bị", render: (item) => item.name, width: "150px" },
      { id: "vendor", title: "Nhà cung cấp", render: (item) => item.vendor, width: "100px" },
    ];
    if (!assetsHref) return columns;
    return [
      ...columns,
      {
        id: "actions",
        title: "Thao tác",
        width: "90px",
        align: "center",
        render: (item) => (
          <div style={{ display: "flex", justifyContent: "center" }} onClick={(event) => event.stopPropagation()}>
            <IconButton
              iconProps={{ iconName: "EntryView" }}
              title="Xem thiết bị"
              ariaLabel="Xem thiết bị"
              href={`#${addSearchToHref(assetsHref, item.name)}`}
            />
          </div>
        ),
      },
    ];
  }, [assetsHref]);
  
  const [deviceSearchText, setDeviceSearchText] = React.useState("");
  const filteredDevices = React.useMemo(() => {
    if (!deviceSearchText) return devices;
    const lower = deviceSearchText.toLowerCase();
    return devices.filter(d => 
      (d.name || "").toLowerCase().includes(lower) || 
      (d.vendor || "").toLowerCase().includes(lower)
    );
  }, [devices, deviceSearchText]);
  
  const [isLoading, setIsLoading] = React.useState(true);
  const [projectPos, setProjectPos] = React.useState<readonly IProjectPo[]>([]);
  const [periods, setPeriods] = React.useState<readonly IProjectDeviceSupportPeriod[]>([]);
  const [periodError, setPeriodError] = React.useState<string>();
  const [periodLoading, setPeriodLoading] = React.useState(false);
  const [periodRetry, setPeriodRetry] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    setPeriods([]); setPeriodError(undefined);
    if (!isOpen || !project || !loadSupportPeriods) return;
    setPeriodLoading(true);
    loadSupportPeriods(project.id).then(items => { if (active) setPeriods(items); })
      .catch(error => {
        if (active) {
          setPeriodError(toSupportDataAccessMessage(error, "Không thể tải khoảng hỗ trợ.", "Dự án"));
        }
      })
      .finally(() => { if (active) setPeriodLoading(false); });
    return () => { active = false; };
  }, [isOpen, project?.id, loadSupportPeriods, periodRetry]);
  const [isLoadingPos, setIsLoadingPos] = React.useState(false);
  const [poError, setPoError] = React.useState<string>();
  const loadPos = React.useCallback(async () => {
    if (!project || !loadProjectPos) return;
    setIsLoadingPos(true); setPoError(undefined);
    try { setProjectPos(await loadProjectPos(project.id)); }
    catch (error) { setPoError(toSupportDataAccessMessage(error, "Không thể tải PO của dự án.", "Dự án")); }
    finally { setIsLoadingPos(false); }
  }, [project?.id, loadProjectPos]);
  
  React.useEffect(() => {
    if (isOpen && project) {
      setIsLoading(true);
      setDeviceSearchText(""); // reset search
      const timer = setTimeout(() => setIsLoading(false), 300);
      return () => clearTimeout(timer);
    } else {
      setIsLoading(true);
    }
  }, [isOpen, project?.id]);
  React.useEffect(() => { if (isOpen && project && loadProjectPos) void loadPos(); else setProjectPos([]); }, [isOpen, project?.id, loadProjectPos, loadPos]);

  if (!project) return null;

  return (
    <SidePanel
      allowFullscreen
      isOpen={isOpen}
      onClose={onDismiss}
      title={`Chi tiết Dự án: ${project.code}`}
      width="medium"
      headerIcon="ProjectDocument"
      closeOnOverlayClick={false}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: 0 }}>
        
        {!isLoading && project.customerWarning && (() => {
          const warningStr = String(project.customerWarning).trim().toUpperCase();
          const isActive = warningStr === "ACTIVE";
          const bgColor = isActive ? "#dff6dd" : "#fdf2f2";
          const borderColor = isActive ? "#107c41" : "#a80000";
          const textColor = isActive ? "#107c41" : "#a80000";
          return (
            <div style={{ marginBottom: "4px", padding: "8px", background: bgColor, borderLeft: `4px solid ${borderColor}`, borderRadius: "4px" }}>
              <Label style={{ padding: 0, color: textColor, fontSize: "12px", fontWeight: 600 }}>Cảnh báo Khách hàng</Label>
              <Text style={{ color: textColor, fontSize: "13px", fontWeight: 500 }}>{project.customerWarning}</Text>
            </div>
          );
        })()}

        {/* THÔNG TIN DỰ ÁN */}
        <div style={cardStyle}>
          <SectionHeader title="Thông tin dự án" iconName="ProjectDocument" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 8px" }}>
            <DetailRow label="Mã Dự án" value={project.code} isImportant isLoading={isLoading} />
            <DetailRow label="PO" value={project.poCode} isLoading={isLoading} />
            
            <div style={{ gridColumn: "1 / -1" }}>
              <DetailRow label="Tên Dự án" value={formatProjectNameForTable(project.projectName) || project.projectName} isLoading={isLoading} />
            </div>

            <DetailRow label="Tình trạng" value={project.isActive ? "Đang hoạt động" : "Không hoạt động"} isAlert={!project.isActive} isImportant={project.isActive} isLoading={isLoading} />
            <DetailRow label="Trạng thái" value={project.status === "Active" ? "Đang chạy" : project.status === "Inactive" ? "Chưa bắt đầu" : project.status === "Expired" ? "Đã hết hạn" : project.status} isLoading={isLoading} />
            
            <DetailRow label="Ngày bắt đầu dịch vụ" value={formatDateDisplay(project.customerServiceStartAt)} isLoading={isLoading} />
            <DetailRow label="Ngày kết thúc dịch vụ" value={formatDateDisplay(project.customerServiceEndAt)} isLoading={isLoading} />
          </div>
        </div>

        {loadSupportPeriods && <div style={cardStyle}>
          <SectionHeader title="Khoảng hỗ trợ thiết bị" iconName="Calendar" />
          <ProjectDeviceSupportPeriodList items={periods} loading={periodLoading} error={periodError} onRetry={() => setPeriodRetry(value => value + 1)} />
        </div>}
        {loadProjectPos && <div style={cardStyle}>
          <SectionHeader title="PO của Dự án" iconName="POI" />
          <ProjectPoList items={projectPos} loading={isLoadingPos} error={poError} onRetry={loadPos} />
        </div>}

        {/* THÔNG TIN KHÁCH HÀNG */}
        <div style={cardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <SectionHeader title="Khách hàng của Dự án" iconName="ContactInfo" />
            {!isLoading && getCustomerHref && getCustomerHref(project) && (
              <IconButton
                iconProps={{ iconName: "EntryView" }}
                title="Xem hồ sơ khách hàng"
                ariaLabel="Xem hồ sơ khách hàng"
                href={"#" + getCustomerHref(project)}
                style={{ width: "24px", height: "24px", color: "#0078d4" }}
              />
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 8px" }}>
            <DetailRow label="Tên Khách hàng" value={project.customerName} isLoading={isLoading} />
            <DetailRow label="Mã Khách hàng" value={project.customerCode} isLoading={isLoading} />
          </div>
        </div>

        {/* THÔNG TIN HÃNG & THIẾT BỊ */}
        <div style={cardStyle}>
          <SectionHeader title="Thiết bị thuộc Dự án" iconName="Devices3" />
  
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
            <Label style={{ padding: 0, color: "#605e5c", fontSize: "11px", fontWeight: 700, textTransform: "uppercase" }}>
              Danh sách thiết bị ({isLoading ? 0 : filteredDevices.length})
            </Label>
            {!isLoading && devices.length > 0 && assetsHref && (
              <a
                href={`#${assetsHref}`}
                style={{ fontSize: "12px", color: "#0078d4", textDecoration: "none", cursor: "pointer", fontWeight: 600 }}
                title="Xem tất cả thiết bị của dự án này"
              >
                Xem tất cả
              </a>
            )}
          </div>
          
          {!isLoading && devices.length > 0 && (
            <div className={formControlStyles.fieldGroup} style={{ marginBottom: "12px", marginTop: "4px" }}>
              <SearchBox 
                placeholder="Tìm kiếm thiết bị, mã hãng..." 
                value={deviceSearchText} 
                onChange={(newValue) => setDeviceSearchText(newValue || "")} 
              />
            </div>
          )}

          {isLoading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <Shimmer />
              <Shimmer width="80%" />
              <Shimmer width="60%" />
            </div>
          ) : filteredDevices.length > 0 ? (
            <div style={{ border: "1px solid #edebe9", borderRadius: "4px", overflow: "hidden", marginBottom: "4px" }}>
              <DataTable
                columns={deviceColumns}
                items={filteredDevices}
                compact
                showPagination={true}
                pageSize={5}
                hidePaginationInfo={true}
                hidePageSizeSelector={true}
                paginationClassName={centerPaginationClass}
              />
            </div>
          ) : (
            <div style={{ padding: "20px", textAlign: "center", color: "#605e5c", background: "#faf9f8", border: "1px dashed #d2d0ce", borderRadius: "4px" }}>
              Dự án này chưa có thiết bị nào.
            </div>
          )}
        </div>

      </div>
    </SidePanel>
  );
};
