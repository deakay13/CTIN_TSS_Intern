import * as React from "react";
import { IntakePage, type IIntakePageProps } from "./IntakePage";

export const IntakeRoutePage: React.FC<IIntakePageProps> = (props) => {
  return <IntakePage {...props} />;
};

export default IntakeRoutePage;
