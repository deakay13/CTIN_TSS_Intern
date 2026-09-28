import * as React from "react";
import { MessageBar, MessageBarType } from "@fluentui/react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { useToast } from "@core/ui/Toast";
import { toSupportDataAccessMessage } from "@features/supportCore";

import type { IOnCallRotation, IOnCallRotationDraft } from "../models/IOnCallRotation";
import { OnCallRotationForm } from "../components/OnCallRotationForm";

export interface IOnCallPageProps {
  rotations?: readonly IOnCallRotation[];
  isSavingRotation?: boolean;
  onSaveRotation?(rotation: IOnCallRotationDraft): Promise<void> | void;
}

export const OnCallPage: React.FC<IOnCallPageProps> = ({ rotations = [], isSavingRotation, onSaveRotation }) => {
  const toast = useToast();
  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [saveError, setSaveError] = React.useState<string>();
  const editingRotation = rotations.find((rotation) => rotation.id === editingId);
  const save = async (rotation: IOnCallRotationDraft): Promise<void> => {
    if (!onSaveRotation) return;
    try {
      setSaveError(undefined);
      await onSaveRotation(rotation);
      setEditingId(undefined);
      toast.success("Đã lưu lịch trực.", { title: "Thành công" });
    } catch (error) {
      const message = toSupportDataAccessMessage(error, "Không thể lưu lịch trực.", "Trực vận hành");
      setSaveError(message);
      toast.error(message, { title: "Không thể lưu lịch trực" });
    }
  };

  return (
    <PageLayout title="Trực vận hành">
      {saveError && <MessageBar messageBarType={MessageBarType.error}>{saveError}</MessageBar>}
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
