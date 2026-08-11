import * as React from "react";

import type { ISlaPolicy } from "../models/ISlaPolicy";
import { slaSeverityLabel } from "./SlaUiLabels";

export interface ISlaPolicyTableProps {
  policies: readonly ISlaPolicy[];
  onRetire: (policyId: number) => Promise<void>;
}

export const SlaPolicyTable: React.FC<ISlaPolicyTableProps> = ({ policies, onRetire }) => (
  <table>
    <thead><tr><th>Mã</th><th>Phiên bản</th><th>Mức độ</th><th>Phản hồi</th><th>Trạng thái</th><th /></tr></thead>
    <tbody>{policies.map((policy) => (
      <tr key={policy.id}>
        <td>{policy.code}</td><td>{policy.version}</td><td>{slaSeverityLabel(policy.severity)}</td><td>{policy.responseMinutes} phút</td>
        <td>{policy.isActive ? "Đang áp dụng" : "Đã ngừng"}</td>
        <td>{policy.isActive && <button type="button" onClick={() => { void onRetire(policy.id); }}>Ngừng áp dụng</button>}</td>
      </tr>
    ))}</tbody>
  </table>
);
