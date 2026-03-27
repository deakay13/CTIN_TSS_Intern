import * as React from "react";

const LoadingState = React.memo(() => (
  <div style={{ padding: "20px", textAlign: "center" }}>
    <p>Đang tải dữ liệu...</p>
  </div>
));

export default LoadingState;
