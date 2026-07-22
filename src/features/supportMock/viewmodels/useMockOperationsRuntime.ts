import * as React from "react";

import { RmaWorkflowService, type AssetRmaStatus, type IAssetRmaCase, type IAssetRmaEvent } from "@features/assets";
import { OnCallRotationService, type IOnCallRotation, type IOnCallRotationDraft } from "@features/onCall";
import type { ISupportAccess } from "@features/supportAccess";

import MockAssetRmaRepository from "../MockAssetRmaRepository";
import MockOnCallRotationRepository from "../MockOnCallRotationRepository";
import MockTicketDataSource from "../MockTicketDataSource";

export interface IOpenMockRmaInput {
  ticketId: number;
  assetId: number;
  originalSerialNumber: string;
  vendorCaseReference?: string;
}

export interface IMockOperationsRuntime {
  onCallRotations: readonly IOnCallRotation[];
  saveOnCallRotation(rotation: IOnCallRotationDraft): Promise<void>;
  rmaCases: readonly IAssetRmaCase[];
  rmaEventsByCaseId: Readonly<Record<number, readonly IAssetRmaEvent[]>>;
  openRma(input: IOpenMockRmaInput): Promise<void>;
  transitionRma(
    rmaCaseId: number,
    status: AssetRmaStatus,
    replacementSerialNumber?: string,
  ): Promise<void>;
}

export const useMockOperationsRuntime = (
  tickets: MockTicketDataSource,
  access: ISupportAccess,
): IMockOperationsRuntime => {
  const onCallRepository = React.useMemo(() => new MockOnCallRotationRepository(), []);
  const onCallService = React.useMemo(() => new OnCallRotationService(onCallRepository), [onCallRepository]);
  const [onCallRotations, setOnCallRotations] = React.useState<readonly IOnCallRotation[]>([]);
  const rmaRepository = React.useMemo(() => new MockAssetRmaRepository(), []);
  const rmaWorkflow = React.useMemo(
    () => new RmaWorkflowService(rmaRepository, tickets, tickets, rmaRepository),
    [rmaRepository, tickets],
  );
  const [rmaCases, setRmaCases] = React.useState<readonly IAssetRmaCase[]>([]);
  const [rmaEventsByCaseId, setRmaEventsByCaseId] = React.useState<Readonly<Record<number, readonly IAssetRmaEvent[]>>>({});

  const refreshOnCall = React.useCallback(async (): Promise<void> => {
    setOnCallRotations(await onCallRepository.getAll());
  }, [onCallRepository]);
  const refreshRma = React.useCallback(async (): Promise<void> => {
    const cases = await rmaRepository.getAll();
    const eventEntries = await Promise.all(cases.map(async (rmaCase) => [
      rmaCase.id,
      await rmaRepository.getEvents(rmaCase.id),
    ] as const));
    setRmaCases(cases);
    setRmaEventsByCaseId(Object.fromEntries(eventEntries));
  }, [rmaRepository]);

  React.useEffect(() => { void refreshOnCall(); }, [refreshOnCall]);
  React.useEffect(() => { void refreshRma(); }, [refreshRma]);

  const saveOnCallRotation = React.useCallback(async (rotation: IOnCallRotationDraft): Promise<void> => {
    await onCallService.save({ actor: access, rotation });
    await refreshOnCall();
  }, [access, onCallService, refreshOnCall]);
  const openRma = React.useCallback(async (input: IOpenMockRmaInput): Promise<void> => {
    await rmaWorkflow.open({ ...input, actor: access, openedAt: new Date() });
    await refreshRma();
  }, [access, refreshRma, rmaWorkflow]);
  const transitionRma = React.useCallback(async (
    rmaCaseId: number,
    status: AssetRmaStatus,
    replacementSerialNumber?: string,
  ): Promise<void> => {
    await rmaWorkflow.transition({ rmaCaseId, actor: access, status, replacementSerialNumber });
    await refreshRma();
  }, [access, refreshRma, rmaWorkflow]);

  return {
    onCallRotations,
    saveOnCallRotation,
    rmaCases,
    rmaEventsByCaseId,
    openRma,
    transitionRma,
  };
};
