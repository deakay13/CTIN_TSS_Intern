import * as React from "react";

import type { ISupportProject } from "../models/ISupportProject";

export interface ISupportProjectsPageProps {
  projects?: readonly ISupportProject[];
}

export const SupportProjectsPage: React.FC<ISupportProjectsPageProps> = ({ projects = [] }) => (
  <section aria-labelledby="support-projects-page-title">
    <h1 id="support-projects-page-title">Hợp đồng hỗ trợ</h1>
    <ul>{projects.map((project) => <li key={project.id}>{project.code} · {project.customerName}</li>)}</ul>
    {projects.length === 0 && <p>Chưa có hợp đồng hỗ trợ trong phạm vi của bạn.</p>}
  </section>
);
