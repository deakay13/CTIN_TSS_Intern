import * as React from "react";

import { SUPPORT_REGIONS, type SupportRegion } from "@features/supportCore";

import type { IOnCallRotation, IOnCallRotationDraft } from "../models/IOnCallRotation";

export interface IOnCallRotationFormProps {
  initialRotation?: IOnCallRotation;
  isSubmitting?: boolean;
  onSubmit(draft: IOnCallRotationDraft): Promise<void> | void;
}

interface IFormState {
  region: SupportRegion;
  startsAt: string;
  endsAt: string;
  primaryEmail: string;
  primaryName: string;
  backupEmail: string;
  backupName: string;
}

const toLocalInput = (date: Date): string => date.toISOString().slice(0, 16);

const createState = (rotation?: IOnCallRotation): IFormState => ({
  region: rotation?.region || SUPPORT_REGIONS[0],
  startsAt: rotation ? toLocalInput(rotation.startsAt) : "",
  endsAt: rotation ? toLocalInput(rotation.endsAt) : "",
  primaryEmail: rotation?.primary.email || "",
  primaryName: rotation?.primary.displayName || "",
  backupEmail: rotation?.backup?.email || "",
  backupName: rotation?.backup?.displayName || "",
});

export const OnCallRotationForm: React.FC<IOnCallRotationFormProps> = ({
  initialRotation,
  isSubmitting,
  onSubmit,
}) => {
  const [state, setState] = React.useState<IFormState>(() => createState(initialRotation));

  React.useEffect(() => setState(createState(initialRotation)), [initialRotation]);

  const update = <TKey extends keyof IFormState>(key: TKey, value: IFormState[TKey]): void => {
    setState((current) => ({ ...current, [key]: value }));
  };
  const canSubmit = Boolean(state.startsAt && state.endsAt && state.primaryEmail.trim() && state.primaryName.trim());
  const submit = (): void => {
    if (!canSubmit) return;
    const backup = state.backupEmail.trim() || state.backupName.trim()
      ? { email: state.backupEmail.trim(), displayName: state.backupName.trim() }
      : undefined;
    void onSubmit({
      id: initialRotation?.id,
      region: state.region,
      startsAt: new Date(state.startsAt),
      endsAt: new Date(state.endsAt),
      primary: { email: state.primaryEmail.trim(), displayName: state.primaryName.trim() },
      backup,
    });
  };

  return (
    <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <fieldset disabled={isSubmitting}>
        <legend>{initialRotation ? "Cập nhật lịch trực" : "Tạo lịch trực"}</legend>
        <label>
          Miền
          <select aria-label="Miền trực" value={state.region} onChange={(event) => update("region", event.target.value as SupportRegion)}>
            {SUPPORT_REGIONS.map((region) => <option key={region} value={region}>{region}</option>)}
          </select>
        </label>
        <label>Bắt đầu<input aria-label="Bắt đầu" type="datetime-local" value={state.startsAt} onChange={(event) => update("startsAt", event.target.value)} /></label>
        <label>Kết thúc<input aria-label="Kết thúc" type="datetime-local" value={state.endsAt} onChange={(event) => update("endsAt", event.target.value)} /></label>
        <label>Email kỹ sư chính<input aria-label="Email kỹ sư chính" type="email" value={state.primaryEmail} onChange={(event) => update("primaryEmail", event.target.value)} /></label>
        <label>Tên kỹ sư chính<input aria-label="Tên kỹ sư chính" value={state.primaryName} onChange={(event) => update("primaryName", event.target.value)} /></label>
        <label>Email kỹ sư dự phòng<input aria-label="Email kỹ sư dự phòng" type="email" value={state.backupEmail} onChange={(event) => update("backupEmail", event.target.value)} /></label>
        <label>Tên kỹ sư dự phòng<input aria-label="Tên kỹ sư dự phòng" value={state.backupName} onChange={(event) => update("backupName", event.target.value)} /></label>
        <button type="submit" aria-label="Lưu lịch trực" disabled={!canSubmit || isSubmitting}>Lưu lịch trực</button>
      </fieldset>
    </form>
  );
};
