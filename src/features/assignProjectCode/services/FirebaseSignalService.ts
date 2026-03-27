import {
  FirebaseSignalService,
  type SignalChangeType,
  type ISignalData as ISignalDataBase,
} from "@core/services/firebase";

export interface IProjectCodeSignalMetadata {
  year: string;
}

export type ISignalData = ISignalDataBase<IProjectCodeSignalMetadata>;

const projectCodeSignalService =
  new FirebaseSignalService<IProjectCodeSignalMetadata>(
    "/project-code-signals",
  );

export async function sendSignal(
  year: string | number,
  changeType: SignalChangeType,
  itemId: number,
  senderEmail?: string,
): Promise<void> {
  await projectCodeSignalService.sendSignal(String(year), changeType, itemId, {
    year: String(year),
  });
}

export function listenToYearSignal(
  year: string | number,
  onSignal: (signal: ISignalData | null) => void,
  onError?: (error: Error) => void,
): () => void {
  return projectCodeSignalService.listenToSignal(
    String(year),
    onSignal,
    onError,
  );
}

export const firebaseSignalService = {
  sendSignal,
  listenToYearSignal,
};

export type { SignalChangeType };
