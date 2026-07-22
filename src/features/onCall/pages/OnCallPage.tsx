import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";

import type { IOnCallRotation, IOnCallRotationDraft } from "../models/IOnCallRotation";
import { OnCallRotationForm } from "../components/OnCallRotationForm";

export interface IOnCallPageProps {
  rotations?: readonly IOnCallRotation[];
  isSavingRotation?: boolean;
  onSaveRotation?(rotation: IOnCallRotationDraft): Promise<void> | void;
}

export const OnCallPage: React.FC<IOnCallPageProps> = ({ rotations = [], isSavingRotation, onSaveRotation }) => {
  const [editingId, setEditingId] = React.useState<number | undefined>();
  const editingRotation = rotations.find((rotation) => rotation.id === editingId);
  const save = async (rotation: IOnCallRotationDraft): Promise<void> => {
    if (!onSaveRotation) return;
    await onSaveRotation(rotation);
    setEditingId(undefined);
  };

  return (
    <PageLayout title="Trực vận hành">
      {onSaveRotation && <OnCallRotationForm initialRotation={editingRotation} isSubmitting={isSavingRotation} onSubmit={save} />}
      {rotations.length === 0 ? <PageState kind="empty" message="Chưa có lịch trực trong phạm vi của bạn." /> : (
        <ul>
          {rotations.map((rotation) => (
            <li key={rotation.id}>
              {rotation.region}: {rotation.primary.displayName}
              {rotation.backup ? ` / ${rotation.backup.displayName}` : ""}
              {onSaveRotation && <button type="button" aria-label={`Chỉnh sửa lịch trực #${rotation.id}`} onClick={() => setEditingId(rotation.id)}>Chỉnh sửa</button>}
            </li>
          ))}
        </ul>
      )}
    </PageLayout>
  );
};
