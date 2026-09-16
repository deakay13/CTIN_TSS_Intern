import type * as React from "react";

export interface ICustomerImportRenderProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onImported: () => void | Promise<void>;
}

export type CustomerImportRenderer = (props: ICustomerImportRenderProps) => React.ReactNode;
