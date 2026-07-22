import * as React from "react";

import type { ISlaPolicy } from "../models/ISlaPolicy";

export interface ISlaPoliciesPageProps {
  policies?: readonly ISlaPolicy[];
}

export const SlaPoliciesPage: React.FC<ISlaPoliciesPageProps> = ({ policies = [] }) => (
  <section aria-labelledby="sla-policies-page-title">
    <h1 id="sla-policies-page-title">Chính sách SLA</h1>
    <ul>{policies.map((policy) => <li key={policy.id}>{policy.code} · {policy.severity}</li>)}</ul>
    {policies.length === 0 && <p>Chưa có chính sách SLA trong phạm vi của bạn.</p>}
  </section>
);
