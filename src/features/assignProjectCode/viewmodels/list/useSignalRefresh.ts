import { useEffect, useRef, useState, useCallback } from "react";
import {
  firebaseSignalService,
  type ISignalData,
} from "../../services/FirebaseSignalService";
import { createLogger } from "@core/helper";

const logger = createLogger("useSignalRefresh");

export interface IUseSignalRefreshOptions {
  enabled?: boolean;
  year?: string | number;
  debounceMs?: number;
  onSignalReceived?: (signal: ISignalData) => void;
  onError?: (error: Error) => void;
}

export interface IUseSignalRefreshResult {
  lastSignal: ISignalData | null;
  isConnected: boolean;
  signalCount: number;
  triggerRefresh: () => void;
}

export const useSignalRefresh = (
  refreshCallback: () => void | Promise<void>,
  options: IUseSignalRefreshOptions = {},
): IUseSignalRefreshResult => {
  const {
    enabled = true,
    year,
    debounceMs = 500,
    onSignalReceived,
    onError,
  } = options;

  const [lastSignal, setLastSignal] = useState<ISignalData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [signalCount, setSignalCount] = useState(0);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSignalTimeRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const isFirstSnapshotRef = useRef(true);

  const onSignalReceivedRef = useRef(onSignalReceived);
  const onErrorRef = useRef(onError);
  const refreshCallbackRef = useRef(refreshCallback);

  useEffect(() => {
    onSignalReceivedRef.current = onSignalReceived;
    onErrorRef.current = onError;
    refreshCallbackRef.current = refreshCallback;
  }, [onSignalReceived, onError, refreshCallback]);

  const triggerRefresh = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        void refreshCallbackRef.current();
      }
    }, debounceMs);
  }, [debounceMs]);

  useEffect(() => {
    isMountedRef.current = true;
    isFirstSnapshotRef.current = true;

    if (!enabled || !year) {
      return;
    }

    const handleSignal = (signal: ISignalData | null): void => {
      if (!isMountedRef.current || !signal) return;

      // Skip initial Firebase snapshot — data đã load bởi useEffect trong VM
      if (isFirstSnapshotRef.current) {
        isFirstSnapshotRef.current = false;
        lastSignalTimeRef.current = signal.lastUpdate;
        setIsConnected(true);
        return;
      }

      if (signal.lastUpdate === lastSignalTimeRef.current) {
        return;
      }

      lastSignalTimeRef.current = signal.lastUpdate;
      setLastSignal(signal);
      setIsConnected(true);
      setSignalCount((prev) => prev + 1);

      onSignalReceivedRef.current?.(signal);
      triggerRefresh();
    };

    const handleError = (err: Error): void => {
      if (!isMountedRef.current) return;
      logger.error("Error:", err);
      setIsConnected(false);
      onErrorRef.current?.(err);
    };

    const unsubscribe = firebaseSignalService.listenToYearSignal(
      String(year),
      handleSignal,
      handleError,
    );

    return () => {
      isMountedRef.current = false;

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      unsubscribe();
    };
  }, [enabled, year, triggerRefresh]);

  return {
    lastSignal,
    isConnected,
    signalCount,
    triggerRefresh,
  };
};
