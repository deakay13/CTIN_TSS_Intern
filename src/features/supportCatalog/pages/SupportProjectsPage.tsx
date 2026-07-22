import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import type { ISupportProject } from "../models/ISupportProject";

export interface ISupportProjectsPageProps {
  projects?: readonly ISupportProject[];
}

export const SupportProjectsPage: React.FC<ISupportProjectsPageProps> = ({ projects = [] }) => (
  <PageLayout title="Hợp đồng hỗ trợ">
    <ul>{projects.map((project) => <li key={project.id}>{project.code} · {project.customerName}</li>)}</ul>
    {projects.length === 0 && <PageState kind="empty" message="Chưa có hợp đồng hỗ trợ trong phạm vi của bạn." />}
  </PageLayout>
);
