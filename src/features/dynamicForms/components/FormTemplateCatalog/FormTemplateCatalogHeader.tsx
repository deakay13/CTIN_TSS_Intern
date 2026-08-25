import * as React from "react";
import { PrimaryButton } from "@fluentui/react";
import styles from "../../styles/FormTemplateCatalog.module.scss";
import mainStyles from "../../styles/DynamicForms.module.scss";

export interface IFormTemplateCatalogHeaderProps {
  onAdd?(): void;
}

export const FormTemplateCatalogHeader: React.FC<IFormTemplateCatalogHeaderProps> = ({
  onAdd,
}) => (
  <div className={mainStyles.header}>
    <div>
      <h1 id="frm-template-catalog-title">Biểu mẫu</h1>
      <p>Quản lý và kiểm soát các biểu mẫu được sử dụng trong hệ thống.</p>
    </div>
    {onAdd && (
      <div className={`${mainStyles.desktopOnly} ${styles.primaryAddButton}`}>
        <PrimaryButton
          text="Thêm biểu mẫu"
          iconProps={{ iconName: "Add" }}
          onClick={onAdd}
        />
      </div>
    )}
  </div>
);
