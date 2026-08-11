import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import type { ISlaPolicy } from "../models/ISlaPolicy";
import { slaSeverityLabel } from "../components/SlaUiLabels";

export interface ISlaPoliciesPageProps {
  policies?: readonly ISlaPolicy[];
}

export const SlaPoliciesPage: React.FC<ISlaPoliciesPageProps> = ({ policies = [] }) => (
  <PageLayout title="Chính sách SLA">
    <ul>{policies.map((policy) => <li key={policy.id}>{policy.code} · {slaSeverityLabel(policy.severity)}</li>)}</ul>
    {policies.length === 0 && <PageState kind="empty" message="Chưa có chính sách SLA trong phạm vi của bạn." />}
  </PageLayout>
);
