import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { SUPPORT_REGIONS, type SupportRegion } from "@features/supportCore";

import {
  STAFF_SKILL_LEVELS,
  type IStaffSkill,
  type IStaffSkillDataSource,
  type IStaffSkillDraft,
  type StaffSkillLevel,
} from "../models/IStaffSkill";

const EMPTY_DRAFT: IStaffSkillDraft = {
  email: "",
  displayName: "",
  skillName: "",
  level: "Foundation",
  regions: [],
  isActive: true,
};

export interface IStaffSkillsPageProps {
  dataSource: IStaffSkillDataSource;
}

export const StaffSkillsPage: React.FC<IStaffSkillsPageProps> = ({ dataSource }) => {
  const [records, setRecords] = React.useState<readonly IStaffSkill[]>([]);
  const [draft, setDraft] = React.useState<IStaffSkillDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();

  const load = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      setRecords(await dataSource.getAll());
      setError(undefined);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải kỹ năng nhân sự.");
    } finally {
      setIsLoading(false);
    }
  }, [dataSource]);

  React.useEffect(() => { void load(); }, [load]);

  const toggleRegion = (region: SupportRegion): void => {
    setDraft((current) => ({
      ...current,
      regions: current.regions.indexOf(region) >= 0
        ? current.regions.filter((item) => item !== region)
        : [...current.regions, region],
    }));
  };
  const save = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setIsSaving(true);
    try {
      await dataSource.save(draft, editingId);
      setDraft(EMPTY_DRAFT);
      setEditingId(undefined);
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Không thể lưu kỹ năng nhân sự.");
    } finally {
      setIsSaving(false);
    }
  };
  const edit = (record: IStaffSkill): void => {
    setDraft({
      email: record.email,
      displayName: record.displayName,
      skillName: record.skillName,
      level: record.level,
      regions: record.regions,
      isActive: record.isActive,
    });
    setEditingId(record.id);
  };

  return (
    <PageLayout title="Nhân sự và kỹ năng" description="Quản lý năng lực theo kỹ năng và vùng hỗ trợ.">
      <form onSubmit={(event) => { void save(event); }}>
        <label>Họ tên<input required value={draft.displayName} onChange={(event) => setDraft((current) => ({ ...current, displayName: event.target.value }))} /></label>
        <label>Email<input required type="email" value={draft.email} onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))} /></label>
        <label>Kỹ năng<input required value={draft.skillName} onChange={(event) => setDraft((current) => ({ ...current, skillName: event.target.value }))} /></label>
        <label>Mức độ<select value={draft.level} onChange={(event) => setDraft((current) => ({ ...current, level: event.target.value as StaffSkillLevel }))}>{STAFF_SKILL_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}</select></label>
        <fieldset><legend>Vùng hỗ trợ</legend>{SUPPORT_REGIONS.map((region) => <label key={region}><input type="checkbox" checked={draft.regions.indexOf(region) >= 0} onChange={() => toggleRegion(region)} />{region}</label>)}</fieldset>
        <label>Đang áp dụng<input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft((current) => ({ ...current, isActive: event.target.checked }))} /></label>
        <button type="submit" disabled={isSaving}>{editingId ? "Cập nhật kỹ năng" : "Thêm kỹ năng"}</button>
      </form>
      {error && <PageState kind="error" message={error} />}
      {isLoading ? <PageState kind="loading" message="Đang tải kỹ năng nhân sự." /> : records.length === 0 ? <PageState kind="empty" message="Chưa có hồ sơ kỹ năng." /> : <ul>{records.map((record) => <li key={record.id}>{record.displayName} · {record.skillName} · {record.level}<button type="button" onClick={() => edit(record)}>Sửa</button></li>)}</ul>}
    </PageLayout>
  );
};
