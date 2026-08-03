import * as React from "react";

export const FRM_TRANSIENT_MESSAGE_DURATION_MS = 8000;

export const useTransientFrmMessage = () => {
  const [message, setMessage] = React.useState<string>();

  const dismissMessage = React.useCallback((): void => {
    setMessage(undefined);
  }, []);

  React.useEffect(() => {
    if (!message) {
      return undefined;
    }
    const timer = setTimeout(
      dismissMessage,
      FRM_TRANSIENT_MESSAGE_DURATION_MS,
    );
    return () => clearTimeout(timer);
  }, [dismissMessage, message]);

  return {
    dismissMessage,
    message,
    showMessage: setMessage,
  };
};

