import * as React from "react";
import { Shimmer, ShimmerElementType } from "@fluentui/react";
import styles from "./IntakeDetailModal.module.scss";

export const IntakeDetailSkeleton: React.FC = () => {
  return (
    <div className={styles.detailContainer}>
      {/* 1. Meta Box Skeleton */}
      <div className={styles.metaBox}>
        <div className={styles.metaItem}>
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 16 },
              { type: ShimmerElementType.gap, width: 6, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 80 },
              { type: ShimmerElementType.gap, width: 10, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 70 },
            ]}
          />
        </div>
        <div className={styles.metaItem}>
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 16 },
              { type: ShimmerElementType.gap, width: 6, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 90 },
              { type: ShimmerElementType.gap, width: 10, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 60 },
            ]}
          />
        </div>
        <div className={styles.metaItem}>
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 16 },
              { type: ShimmerElementType.gap, width: 6, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 70 },
              { type: ShimmerElementType.gap, width: 10, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 80 },
            ]}
          />
        </div>
        <div className={styles.metaItem}>
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 16 },
              { type: ShimmerElementType.gap, width: 6, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 90 },
              { type: ShimmerElementType.gap, width: 10, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 50 },
            ]}
          />
        </div>
        <div className={`${styles.metaItem} ${styles.metaItemFull}`}>
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 16 },
              { type: ShimmerElementType.gap, width: 6, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 140 },
              { type: ShimmerElementType.gap, width: 10, height: 16 },
              { type: ShimmerElementType.line, height: 14, width: 120 },
            ]}
          />
        </div>
      </div>

      {/* 2. Sender Info Skeleton */}
      <div className={styles.section}>
        <Shimmer
          shimmerElements={[{ type: ShimmerElementType.line, height: 14, width: 140 }]}
          style={{ marginBottom: 8 }}
        />
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 18 },
              { type: ShimmerElementType.gap, width: 8, height: 18 },
              { type: ShimmerElementType.line, height: 14, width: 180 },
            ]}
          />
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 18 },
              { type: ShimmerElementType.gap, width: 8, height: 18 },
              { type: ShimmerElementType.line, height: 14, width: 220 },
            ]}
          />
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 18 },
              { type: ShimmerElementType.gap, width: 8, height: 18 },
              { type: ShimmerElementType.line, height: 14, width: 140 },
            ]}
          />
        </div>
      </div>

      {/* 3. Content Section Skeleton */}
      <div className={styles.section}>
        <Shimmer
          shimmerElements={[{ type: ShimmerElementType.line, height: 14, width: 180 }]}
          style={{ marginBottom: 8 }}
        />
        <div className={styles.fieldBlock}>
          <Shimmer
            shimmerElements={[{ type: ShimmerElementType.line, height: 11, width: 60 }]}
            style={{ marginBottom: 4 }}
          />
          <Shimmer
            shimmerElements={[{ type: ShimmerElementType.line, height: 20, width: "85%" }]}
            style={{ marginBottom: 12 }}
          />
        </div>
        <div className={styles.fieldBlock}>
          <Shimmer
            shimmerElements={[{ type: ShimmerElementType.line, height: 11, width: 120 }]}
            style={{ marginBottom: 4 }}
          />
          <div style={{ background: "#faf9f8", border: "1px solid #edebe9", borderRadius: 6, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 13, width: "100%" }]} />
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 13, width: "92%" }]} />
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 13, width: "75%" }]} />
          </div>
        </div>
      </div>

      {/* 4. System Link Info Skeleton */}
      <div className={styles.section}>
        <Shimmer
          shimmerElements={[{ type: ShimmerElementType.line, height: 14, width: 190 }]}
          style={{ marginBottom: 8 }}
        />
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 18 },
              { type: ShimmerElementType.gap, width: 8, height: 18 },
              { type: ShimmerElementType.line, height: 14, width: "70%" },
            ]}
          />
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 18 },
              { type: ShimmerElementType.gap, width: 8, height: 18 },
              { type: ShimmerElementType.line, height: 14, width: "55%" },
            ]}
          />
          <Shimmer
            shimmerElements={[
              { type: ShimmerElementType.circle, height: 18 },
              { type: ShimmerElementType.gap, width: 8, height: 18 },
              { type: ShimmerElementType.line, height: 14, width: "60%" },
            ]}
          />
        </div>
      </div>

      {/* 5. Attachment Section Skeleton */}
      <div className={styles.section}>
        <Shimmer
          shimmerElements={[{ type: ShimmerElementType.line, height: 14, width: 160 }]}
          style={{ marginBottom: 8 }}
        />
        <div style={{ display: "flex", gap: 10 }}>
          <Shimmer
            shimmerElements={[{ type: ShimmerElementType.line, height: 70, width: 110 }]}
          />
          <Shimmer
            shimmerElements={[{ type: ShimmerElementType.line, height: 70, width: 110 }]}
          />
        </div>
      </div>
    </div>
  );
};
