import * as React from "react";
import { PrimaryButton } from "@fluentui/react";
import styles from "./FormTemplateCatalog.module.scss";
import mainStyles from "../DynamicForms.module.scss";

export interface IFormTemplateCatalogHeaderProps {
  onAdd(): void;
}

export const FormTemplateCatalogHeader: React.FC<IFormTemplateCatalogHeaderProps> = ({ onAdd }) => (
  <div className={mainStyles.header}>
    <div>
      <h1 id="frm-template-catalog-title">Mẫu biểu mẫu</h1>
      <p>Quản lý và kiểm soát các mẫu biểu mẫu được sử dụng trong hệ thống.</p>
    </div>
    <div className={`${mainStyles.desktopOnly} ${styles.primaryAddButton}`}>
      <PrimaryButton
        text="Thêm mẫu biểu mẫu"
        iconProps={{ iconName: "Add" }}
        onClick={onAdd}
      />
    </div>
  </div>
);
