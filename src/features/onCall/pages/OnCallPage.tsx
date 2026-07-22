import * as React from "react";

import type { IOnCallRotation } from "../models/IOnCallRotation";

export interface IOnCallPageProps {
  rotations?: readonly IOnCallRotation[];
}

export const OnCallPage: React.FC<IOnCallPageProps> = ({ rotations = [] }) => (
  <section aria-labelledby="on-call-page-title">
    <h1 id="on-call-page-title">Trực vận hành</h1>
    {rotations.length === 0 ? <p>Chưa có lịch trực trong phạm vi của bạn.</p> : (
      <ul>
        {rotations.map((rotation) => (
          <li key={rotation.id}>
            {rotation.region}: {rotation.primary.displayName}
            {rotation.backup ? ` / ${rotation.backup.displayName}` : ""}
          </li>
        ))}
      </ul>
    )}
  </section>
);
