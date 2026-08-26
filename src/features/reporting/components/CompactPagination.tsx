import * as React from "react";
import { PaginationControls, IPaginationControlsProps, ICursorPaginationControlsProps } from "@core/ui/pagination/Pagination";
import styles from "../styles/CompactPagination.module.scss";

export const CompactPagination: React.FC<IPaginationControlsProps | ICursorPaginationControlsProps> = (props) => {
  const combinedClassName = `${styles.compactPagination} ${props.className || ""}`;
  return <PaginationControls {...props} className={combinedClassName} />;
};
