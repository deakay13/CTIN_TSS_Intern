import * as React from "react";
import { usePagination } from "@core/ui/pagination";
import type { IProjectImportComparisonRow } from "../models/IProjectImportComparison";
import { PROJECT_IMPORT_COMPARISON_LABELS } from "../constants/projectImportComparison";

export function useProjectImportComparisonVM(rows: readonly IProjectImportComparisonRow[]) {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [project, setProject] = React.useState("all");
  const [date, setDate] = React.useState("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  React.useEffect(() => {
    setSearch(""); setStatus("all"); setProject("all"); setDate("all"); setSelectedId(null);
  }, [rows]);
  const summary = React.useMemo(() => Object.entries(PROJECT_IMPORT_COMPARISON_LABELS).map(([key, label]) => ({
    key, label, count: rows.filter(row => row.status === key).length,
  })).filter(item => item.count > 0), [rows]);
  const projects = React.useMemo(() => Array.from(new Set(rows.map(row => row.projectCode).filter(Boolean))).sort(), [rows]);
  const dates = React.useMemo(() => Array.from(new Set(rows.map(row => row.updatedDate).filter(Boolean))).sort().reverse(), [rows]);
  const filteredRows = React.useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return rows.filter(row => (!query || [row.projectCode, row.serialNumber, row.deviceName].join(" ").toLocaleLowerCase().includes(query))
      && (status === "all" || row.status === status)
      && (project === "all" || row.projectCode === project.slice(2))
      && (date === "all" || (date === "missing" ? !row.updatedDate : row.updatedDate === date.slice(2))));
  }, [rows, search, status, project, date]);
  const pagination = usePagination<IProjectImportComparisonRow>(filteredRows, 10, [search, status, project, date]);
  return {
    search, setSearch, status, setStatus, project, setProject, date, setDate, summary, projects, dates,
    missingDateCount: rows.filter(row => !row.updatedDate).length,
    filteredRows, pagination, selectedRow: rows.find(row => row.id === selectedId),
    selectRow: (row: IProjectImportComparisonRow) => setSelectedId(row.id), closeDetails: () => setSelectedId(null),
  };
}
