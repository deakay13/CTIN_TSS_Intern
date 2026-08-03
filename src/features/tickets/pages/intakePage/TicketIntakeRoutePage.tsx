import * as React from "react";

import { TicketIntakePage, type ITicketIntakePageProps } from "./TicketIntakePage";

/** Wrapper route cho trang Intake Request tiếp nhận đa kênh (/tickets). */
export const TicketIntakeRoutePage: React.FC<ITicketIntakePageProps> = (props) => {
  return <TicketIntakePage {...props} />;
};

export default TicketIntakeRoutePage;
