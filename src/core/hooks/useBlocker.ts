import * as React from "react";
import { UNSAFE_NavigationContext as NavigationContext } from "react-router-dom";

export interface IBlocker {
  isBlocked: boolean;
  confirm: () => void;
  cancel: () => void;
}

/**
 * Hook to block React Router SPA navigation when there are unsaved changes.
 * Workaround for React Router v6 without RouterProvider: monkey-patches navigator.push/replace.
 * 
 * @param shouldBlock - Boolean flag determining whether to intercept navigation
 */
export function useBlocker(shouldBlock: boolean): IBlocker {
  const { navigator } = React.useContext(NavigationContext);
  const [blockedTx, setBlockedTx] = React.useState<{ path: string; state: any; isReplace: boolean } | null>(null);

  // Store original navigation methods
  const originalPushRef = React.useRef<any>(null);
  const originalReplaceRef = React.useRef<any>(null);

  React.useEffect(() => {
    if (!originalPushRef.current) originalPushRef.current = navigator.push;
    if (!originalReplaceRef.current) originalReplaceRef.current = navigator.replace;

    if (!shouldBlock) {
      // Restore original methods if blocker is inactive
      navigator.push = originalPushRef.current;
      navigator.replace = originalReplaceRef.current;
      return;
    }

    // Intercept navigate push
    navigator.push = (to: any, state?: any) => {
      const path = typeof to === "string" ? to : to.pathname;
      setBlockedTx({
        path,
        state,
        isReplace: false
      });
    };

    // Intercept navigate replace
    navigator.replace = (to: any, state?: any) => {
      const path = typeof to === "string" ? to : to.pathname;
      setBlockedTx({
        path,
        state,
        isReplace: true
      });
    };

    return () => {
      // Restore on cleanup
      navigator.push = originalPushRef.current;
      navigator.replace = originalReplaceRef.current;
    };
  }, [navigator, shouldBlock]);

  // Intercept browser back/forward buttons (history popstate / hashchange)
  React.useEffect(() => {
    if (!shouldBlock) return;

    const isReverting = { current: false };

    const handleHashChange = (e: HashChangeEvent) => {
      if (isReverting.current) {
        isReverting.current = false;
        return;
      }

      const oldUrl = new URL(e.oldURL);
      const newUrl = new URL(e.newURL);
      
      if (oldUrl.hash === newUrl.hash) return;

      const oldHash = oldUrl.hash;
      const newHash = newUrl.hash;

      // Set reverting flag before changing hash to avoid infinite recursion
      isReverting.current = true;
      window.location.hash = oldHash;

      // Store the blocked destination path
      const destinationPath = newHash.startsWith("#") ? newHash.substring(1) : newHash;
      setBlockedTx({
        path: destinationPath,
        state: null,
        isReplace: false
      });
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, [shouldBlock]);

  const confirm = React.useCallback(() => {
    if (blockedTx) {
      // Restore original push/replace first to allow the pending transition
      navigator.push = originalPushRef.current;
      navigator.replace = originalReplaceRef.current;

      const { path, state, isReplace } = blockedTx;
      if (isReplace) {
        navigator.replace(path, state);
      } else {
        navigator.push(path, state);
      }
      setBlockedTx(null);
    }
  }, [blockedTx, navigator]);

  const cancel = React.useCallback(() => {
    setBlockedTx(null);
  }, []);

  return {
    isBlocked: !!blockedTx,
    confirm,
    cancel
  };
}

export default useBlocker;
