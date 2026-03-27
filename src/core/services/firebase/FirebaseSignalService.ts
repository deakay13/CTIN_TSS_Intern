import {
  ref,
  set,
  onValue,
  type DatabaseReference,
  type Unsubscribe,
} from "firebase/database";

import { getFirebaseDatabase } from "./FirebaseConfig";

export type SignalChangeType = "created" | "updated" | "deleted";

export interface ISignalData<T = Record<string, unknown>> {
  lastUpdate: string;
  changeType: SignalChangeType;
  itemId: number;
  metadata?: T;
}

export class FirebaseSignalService<T = Record<string, unknown>> {
  constructor(private readonly signalsPath: string) {}

  public async sendSignal(
    key: string | number,
    changeType: SignalChangeType,
    itemId: number,
    metadata?: T,
  ): Promise<void> {
    const db = getFirebaseDatabase();
    const signalRef = ref(db, `${this.signalsPath}/${key}`);

    const signalData: ISignalData<T> = {
      lastUpdate: new Date().toISOString(),
      changeType,
      itemId,
      metadata,
    };

    await set(signalRef, signalData);
    console.log(
      `📡 Signal sent: ${changeType} item #${itemId} at ${this.signalsPath}/${key}`,
    );
  }

  public listenToSignal(
    key: string | number,
    onSignal: (signal: ISignalData<T> | null) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirebaseDatabase();
    const signalRef: DatabaseReference = ref(
      db,
      `${this.signalsPath}/${key}`,
    );

    const unsubscribe: Unsubscribe = onValue(
      signalRef,
      (snapshot) => {
        try {
          const data = snapshot.val();
          if (data && typeof data === "object") {
            onSignal(data as ISignalData<T>);
          } else {
            onSignal(null);
          }
        } catch (err) {
          onError?.(err as Error);
        }
      },
      (err) => {
        onError?.(err);
      },
    );

    return unsubscribe;
  }

  public listenToAllSignals(
    onSignal: (signals: ISignalData<T>[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirebaseDatabase();
    const signalsRef: DatabaseReference = ref(db, this.signalsPath);

    const unsubscribe: Unsubscribe = onValue(
      signalsRef,
      (snapshot) => {
        try {
          const raw = snapshot.val();
          const result: ISignalData<T>[] = [];

          if (raw && typeof raw === "object") {
            Object.values(raw).forEach((value) => {
              if (value && typeof value === "object") {
                result.push(value as ISignalData<T>);
              }
            });
          }

          onSignal(result);
        } catch (err) {
          onError?.(err as Error);
        }
      },
      (err) => {
        onError?.(err);
      },
    );

    return unsubscribe;
  }
}
