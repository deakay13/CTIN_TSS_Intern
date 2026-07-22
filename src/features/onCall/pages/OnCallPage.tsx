import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import type { IOnCallRotation } from "../models/IOnCallRotation";

export interface IOnCallPageProps {
  rotations?: readonly IOnCallRotation[];
}

export const OnCallPage: React.FC<IOnCallPageProps> = ({ rotations = [] }) => (
  <PageLayout title="Trực vận hành">
    {rotations.length === 0 ? <PageState kind="empty" message="Chưa có lịch trực trong phạm vi của bạn." /> : (
      <ul>
        {rotations.map((rotation) => (
          <li key={rotation.id}>
            {rotation.region}: {rotation.primary.displayName}
            {rotation.backup ? ` / ${rotation.backup.displayName}` : ""}
          </li>
        ))}
      </ul>
    )}
  </PageLayout>
);
