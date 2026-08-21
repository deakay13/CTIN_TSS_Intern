import * as React from "react";
import { useCallback, useContext, useEffect, useMemo, useReducer } from "react";
import {
  INITIAL_MOBILE_ACTION_STATE,
  mobileActionReducer,
} from "./mobileActionReducer";
import type {
  IMobileActionHostPort,
  IMobileActionItem,
  IMobileActionState,
  MobileActionHostAction,
  MobileActionOwnerKey,
} from "./types";

const MobileActionContext = React.createContext<IMobileActionHostPort | undefined>(undefined);

const NOOP_MOBILE_ACTION_HOST: IMobileActionHostPort = Object.freeze({
  state: INITIAL_MOBILE_ACTION_STATE,
  registerActions: () => undefined,
  unregisterActions: () => undefined,
  setMenuOpen: () => undefined,
  toggleMenu: () => undefined,
});

export interface IMobileActionProviderProps {
  readonly children?: React.ReactNode;
  readonly initialState?: IMobileActionState;
}

export const MobileActionProvider: React.FC<IMobileActionProviderProps> = ({
  children,
  initialState = INITIAL_MOBILE_ACTION_STATE,
}) => {
  const [state, dispatch] = useReducer(mobileActionReducer, initialState);
  const registerActions = useCallback(
    (ownerKey: MobileActionOwnerKey, actions: readonly IMobileActionItem[]) => {
      const action: MobileActionHostAction = {
        type: "REGISTER_ACTIONS",
        payload: { ownerKey, actions },
      };
      dispatch(action);
    },
    [],
  );
  const unregisterActions = useCallback((ownerKey: MobileActionOwnerKey) => {
    dispatch({ type: "UNREGISTER_ACTIONS", payload: { ownerKey } });
  }, []);
  const setMenuOpen = useCallback((isOpen: boolean) => {
    dispatch({ type: "SET_MENU_OPEN", payload: { isOpen } });
  }, []);
  const toggleMenu = useCallback(() => {
    dispatch({ type: "TOGGLE_MENU" });
  }, []);
  const value = useMemo<IMobileActionHostPort>(() => ({
    state,
    registerActions,
    unregisterActions,
    setMenuOpen,
    toggleMenu,
  }), [state, registerActions, unregisterActions, setMenuOpen, toggleMenu]);

  return <MobileActionContext.Provider value={value}>{children}</MobileActionContext.Provider>;
};

export const useMobileActions = (): IMobileActionHostPort => {
  const context = useContext(MobileActionContext);
  if (!context) {
    throw new Error("useMobileActions must be used within MobileActionProvider");
  }
  return context;
};

export const useRegisterMobileActions = (
  ownerKey: MobileActionOwnerKey,
  actions: readonly IMobileActionItem[],
): IMobileActionHostPort => {
  const context = useContext(MobileActionContext);
  const host = context || NOOP_MOBILE_ACTION_HOST;
  const { registerActions, unregisterActions } = host;

  // Page ViewModels often recreate callbacks while their data is loading. Keep
  // the registered action objects stable so a provider re-render cannot run
  // the cleanup path and briefly unregister the current menu. The proxy reads
  // the latest callback from the ref, while the signature below refreshes
  // visible/disabled/loading metadata when it actually changes.
  const latestActionsRef = React.useRef(actions);
  latestActionsRef.current = actions;
  const proxyActionsRef = React.useRef<readonly IMobileActionItem[]>([]);
  const actionSignature = JSON.stringify(actions.map(item => ({
    id: item.id,
    label: item.label,
    iconName: item.iconName,
    visible: item.visible,
    disabled: item.disabled,
    loading: item.loading,
    intent: item.intent,
    badgeText: item.badgeText,
    ariaLabel: item.ariaLabel,
    testId: item.testId,
  })));

  const previousProxies = new Map(proxyActionsRef.current.map(item => [item.id, item]));
  proxyActionsRef.current = actions.map(item => {
    const existing = previousProxies.get(item.id);
    const proxy = existing || {
      ...item,
      onInvoke: () => {
        const latest = latestActionsRef.current.find(candidate => candidate.id === item.id);
        return latest ? latest.onInvoke() : undefined;
      },
    };
    const invoke = proxy.onInvoke;
    Object.assign(proxy, item, { onInvoke: invoke });
    return proxy;
  });

  useEffect(() => {
    if (!context) return undefined;
    registerActions(ownerKey, proxyActionsRef.current);
    return () => unregisterActions(ownerKey);
    // context is intentionally omitted: Provider value changes on every menu
    // state transition, but registration lifecycle is tied to owner/functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerActions, unregisterActions, ownerKey]);
  useEffect(() => {
    if (!context) return;
    registerActions(ownerKey, proxyActionsRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerActions, ownerKey, actionSignature]);
  return host;
};
