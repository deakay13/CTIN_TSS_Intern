import { Shimmer, ShimmerElementType, Stack } from "@fluentui/react";
import * as React from "react";

export const AdmHubSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Đang tải dữ liệu cấu hình..."
      role="status"
      style={{
        background: "#ffffff",
        borderRadius: "10px",
        border: "1px solid #e2e8f0",
        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "6px 20px 0 20px",
          borderBottom: "1px solid #e2e8f0",
          display: "flex",
          gap: "24px",
          height: "46px",
          alignItems: "center",
        }}
      >
        <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 16, width: 100 }]} />
        <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 16, width: 120 }]} />
        <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 16, width: 150 }]} />
        <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 16, width: 130 }]} />
      </div>
      <div style={{ padding: "20px" }}>
        <Stack tokens={{ childrenGap: 24 }}>
          <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
            <Stack tokens={{ childrenGap: 12 }}>
              <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 24, width: 250 }]} />
              <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 14, width: 450 }]} />
            </Stack>
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 32, width: 160 }]} />
          </Stack>

          <Stack tokens={{ childrenGap: 12 }}>
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 42, width: "100%" }]} />
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 42, width: "100%" }]} />
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 42, width: "100%" }]} />
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 42, width: "100%" }]} />
            <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 42, width: "100%" }]} />
          </Stack>
        </Stack>
      </div>
    </div>
  );
};
