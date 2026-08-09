import * as React from "react";
import { Shimmer, ShimmerElementType } from "@fluentui/react";
import styles from "./IntakeList.module.scss";

export interface IIntakeListSkeletonProps {
  isMobile?: boolean;
}

export const IntakeListSkeleton: React.FC<IIntakeListSkeletonProps> = ({ isMobile }) => {
  return (
    <div className={styles.container}>
      <div className={`${styles.listGrid} ${isMobile ? styles.mobileGrid : ""}`}>
        {[...Array(6)].map((_, idx) => (
          <article key={idx} className={styles.card} style={{ height: "230px" }}>
            <div className={styles.cardHeader} style={{ marginBottom: "16px" }}>
              <Shimmer
                shimmerElements={[
                  { type: ShimmerElementType.circle, height: 24 },
                  { type: ShimmerElementType.gap, width: 8, height: 24 },
                  { type: ShimmerElementType.line, height: 16, width: 60 },
                ]}
                width="40%"
              />
              <Shimmer
                shimmerElements={[
                  { type: ShimmerElementType.line, height: 24, width: 40 },
                ]}
                width="20%"
              />
            </div>

            <div className={styles.cardMainContent}>
              <div className={styles.cardBody}>
                <Shimmer
                  shimmerElements={[{ type: ShimmerElementType.line, height: 16, width: "80%" }]}
                  style={{ marginBottom: "12px" }}
                />
                <Shimmer
                  shimmerElements={[{ type: ShimmerElementType.line, height: 12, width: "100%" }]}
                  style={{ marginBottom: "8px" }}
                />
                <Shimmer
                  shimmerElements={[{ type: ShimmerElementType.line, height: 12, width: "90%" }]}
                  style={{ marginBottom: "16px" }}
                />
              </div>

              <div className={styles.cardMeta}>
                <div className={styles.senderInfo}>
                  <Shimmer
                    shimmerElements={[
                      { type: ShimmerElementType.circle, height: 20 },
                      { type: ShimmerElementType.gap, width: 6, height: 20 },
                      { type: ShimmerElementType.line, height: 12, width: 100 },
                    ]}
                  />
                </div>
                <div className={styles.timeInfo}>
                  <Shimmer
                    shimmerElements={[{ type: ShimmerElementType.line, height: 12, width: 80 }]}
                  />
                </div>
              </div>
            </div>

            <div className={styles.cardFooter} style={{ borderTop: "1px solid #f3f2f1", paddingTop: "12px", marginTop: "auto", display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <Shimmer
                shimmerElements={[{ type: ShimmerElementType.line, height: 24, width: 60 }]}
              />
              <Shimmer
                shimmerElements={[{ type: ShimmerElementType.line, height: 24, width: 60 }]}
              />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
