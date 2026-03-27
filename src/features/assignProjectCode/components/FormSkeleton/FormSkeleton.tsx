import * as React from "react";
import styles from "./FormSkeleton.module.scss";

const FieldSkeleton: React.FC<{ textarea?: boolean }> = ({ textarea }) => (
  <div className={styles.fieldSkeleton}>
    <div className={styles.fieldLabel} />
    <div className={textarea ? styles.fieldTextarea : styles.fieldInput} />
  </div>
);

export const FormSkeleton: React.FC = () => (
  <div className={styles.formSkeletonWrap}>
    <div className={styles.sectionSkeleton}>
      <div className={styles.sectionTitle} />
      <div className={styles.fieldGrid}>
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
    </div>

    <div className={styles.sectionSkeleton}>
      <div className={styles.sectionTitle} />
      <div className={styles.fieldGrid}>
        <FieldSkeleton />
        <FieldSkeleton />
        <FieldSkeleton />
        <FieldSkeleton />
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
    </div>

    <div className={styles.sectionSkeleton}>
      <div className={styles.sectionTitle} />
      <div className={styles.fieldGrid}>
        <FieldSkeleton textarea />
      </div>
    </div>
  </div>
);
