import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import type { ISupportAccess } from "@features/supportAccess";
import type { ISupportProject } from "@features/supportCatalog";

import type { ISlaPolicy } from "../models/ISlaPolicy";
import type { ISlaPolicyCatalog } from "../models/ISlaPolicyCatalog";
import SlaPolicyService from "../services/SlaPolicyService";
import { useSlaPolicyVM } from "../viewmodels/useSlaPolicyVM";
import { SlaPolicyTable } from "../components/SlaPolicyTable";

export interface ISlaManagementPageProps {
  actor: ISupportAccess;
  catalog: ISlaPolicyCatalog;
  projects: readonly ISupportProject[];
}

const DEFAULT_POLICY = {
  code: "",
  severity: "Medium" as const,
  responseMinutes: 60,
  warningPercent: 50,
  riskPercent: 80,
};

export const SlaManagementPage: React.FC<ISlaManagementPageProps> = ({ actor, catalog, projects }) => {
  const service = React.useMemo(() => new SlaPolicyService(catalog), [catalog]);
  const vm = useSlaPolicyVM({ actor, catalog, service });
  const [draft, setDraft] = React.useState(DEFAULT_POLICY);
  const [projectId, setProjectId] = React.useState(projects[0]?.id || 0);

  const publish = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    await vm.publish({ ...draft, supportProjectId: projectId, calendarType: "AlwaysOn" });
    setDraft(DEFAULT_POLICY);
  };

  return (
    <PageLayout title="Chính sách SLA" description="Policy đã phát hành là bất biến; thay đổi luôn tạo phiên bản mới.">
      <form onSubmit={(event) => { void publish(event); }}>
        <label>Mã <input required value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></label>
        <label>Hợp đồng <select value={projectId} onChange={(event) => setProjectId(Number(event.target.value))}>{projects.map((project) => <option key={project.id} value={project.id}>{project.code}</option>)}</select></label>
        <label>Phản hồi (phút) <input required min={1} type="number" value={draft.responseMinutes} onChange={(event) => setDraft({ ...draft, responseMinutes: Number(event.target.value) })} /></label>
        <button type="submit">Phát hành phiên bản</button>
      </form>
      {vm.error && <PageState kind="error" message={vm.error} />}
      {vm.isLoading ? <PageState kind="loading" message="Đang tải chính sách SLA." /> : <SlaPolicyTable policies={vm.policies} onRetire={vm.retire} />}
    </PageLayout>
  );
};
