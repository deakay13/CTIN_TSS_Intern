import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  type IParsedMdmContextQuery,
  type MdmContextParam,
  parseMdmContextQuery,
  removeMdmContextParams,
} from "../navigation/mdmNavigation";

export interface IMdmContextQueryVM extends IParsedMdmContextQuery {
  clear(
    param: MdmContextParam,
    ...additionalParams: readonly MdmContextParam[]
  ): void;
}

export const useMdmContextQuery = (): IMdmContextQueryVM => {
  const location = useLocation();
  const navigate = useNavigate();
  const parsed = React.useMemo(
    () => parseMdmContextQuery(location.search),
    [location.search],
  );

  const clear = React.useCallback(
    (
      param: MdmContextParam,
      ...additionalParams: readonly MdmContextParam[]
    ): void => {
      navigate(
        {
          pathname: location.pathname,
          search: removeMdmContextParams(location.search, [
            param,
            ...additionalParams,
          ]),
        },
        { replace: true },
      );
    },
    [location.pathname, location.search, navigate],
  );

  return { ...parsed, clear };
};
