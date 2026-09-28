import * as React from 'react';

import type { IDataScopePreviewTicket } from '../../domain/evaluators/TicketDataScopeFilterEngine';
import type { PermissionAssignment } from '../../domain/models';
import type { IDataScopePreviewEvaluation } from '../../services/DataScopePreviewService';
import { DataScopePreviewService } from '../../services/DataScopePreviewService';
import { formatSupportDataAccessMessage, isSupportDataAccessError } from '@features/supportCore';

export interface IDataScopePreviewVM {
  evaluation?: IDataScopePreviewEvaluation;
  items: readonly IDataScopePreviewTicket[];
  isLoading: boolean;
  errorMessage?: string;
  hasMore: boolean;
  reload: () => void;
  loadMore: () => void;
}

interface IState {
  items: readonly IDataScopePreviewTicket[];
  continuationToken?: string;
  isLoading: boolean;
  errorMessage?: string;
}

const EMPTY_STATE: IState = { items: [], isLoading: false };

const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'AbortError';

const getErrorMessage = (error: unknown): string => {
  if (isSupportDataAccessError(error)) {
    return formatSupportDataAccessMessage('Phạm vi dữ liệu');
  }
  const code = error instanceof Error ? error.message : '';
  if (code === 'DATA_SCOPE_PREVIEW_PARTICIPANT_LIMIT' || code === 'DATA_SCOPE_PREVIEW_FILTER_LIMIT') {
    return 'Phạm vi có quá nhiều điều kiện để truy vấn an toàn. Vui lòng thu hẹp phạm vi dữ liệu.';
  }
  if (code === 'DATA_SCOPE_PREVIEW_UNAVAILABLE') {
    return 'Gán quyền hoặc tài khoản kiểm thử chưa đủ điều kiện để truy vấn.';
  }
  return 'Không thể tải Ticket từ SharePoint. Vui lòng thử lại.';
};

const mergeUniqueTickets = (
  current: readonly IDataScopePreviewTicket[],
  incoming: readonly IDataScopePreviewTicket[],
): readonly IDataScopePreviewTicket[] => {
  const tickets = new Map<string, IDataScopePreviewTicket>();
  current.forEach((ticket) => tickets.set(String(ticket.id), ticket));
  incoming.forEach((ticket) => tickets.set(String(ticket.id), ticket));
  return Array.from(tickets.values());
};

export const useDataScopePreviewVM = (
  isOpen: boolean,
  assignment: PermissionAssignment | null,
  testUserEmail: string,
  previewService?: DataScopePreviewService,
): IDataScopePreviewVM => {
  const [state, setState] = React.useState<IState>(EMPTY_STATE);
  const requestRef = React.useRef<AbortController | undefined>(undefined);
  const continuationTokenRef = React.useRef<string | undefined>(undefined);
  const evaluation = React.useMemo(
    () => previewService?.evaluate(assignment, testUserEmail),
    [assignment, previewService, testUserEmail],
  );

  const cancel = React.useCallback((): void => {
    requestRef.current?.abort();
    requestRef.current = undefined;
  }, []);

  const load = React.useCallback(async (append: boolean): Promise<void> => {
    if (!isOpen || !assignment || !previewService || !evaluation?.canLoad) return;
    const continuationToken = append ? continuationTokenRef.current : undefined;
    if (append && !continuationToken) return;
    cancel();
    const controller = new AbortController();
    requestRef.current = controller;
    setState((current) => ({
      items: append ? current.items : [],
      continuationToken: append ? current.continuationToken : undefined,
      isLoading: true,
      errorMessage: undefined,
    }));
    if (!append) continuationTokenRef.current = undefined;
    try {
      const page = await previewService.loadPage(
        assignment,
        testUserEmail,
        continuationToken,
        controller.signal,
      );
      if (requestRef.current !== controller) return;
      continuationTokenRef.current = page.continuationToken;
      setState((current) => ({
        items: append ? mergeUniqueTickets(current.items, page.tickets) : mergeUniqueTickets([], page.tickets),
        continuationToken: page.continuationToken,
        isLoading: false,
      }));
    } catch (error) {
      console.error(
        '[DATA_SCOPE_PREVIEW_DEBUG] useDataScopePreviewVM.load ERROR:',
        JSON.stringify(
          {
            message: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined,
            assignmentId: assignment?.id,
            principalKey: assignment?.principalKey,
            testUserEmail,
          },
          null,
          2
        ),
        error
      );
      if (requestRef.current !== controller || isAbortError(error)) return;
      setState((current) => ({ ...current, isLoading: false, errorMessage: getErrorMessage(error) }));
    } finally {
      if (requestRef.current === controller) requestRef.current = undefined;
    }
  }, [assignment, cancel, evaluation?.canLoad, isOpen, previewService, testUserEmail]);

  React.useEffect(() => {
    cancel();
    if (!isOpen || !assignment || !previewService || !evaluation?.canLoad) {
      continuationTokenRef.current = undefined;
      setState(EMPTY_STATE);
      return undefined;
    }
    void load(false);
    return cancel;
  }, [assignment, cancel, evaluation?.canLoad, isOpen, load, previewService, testUserEmail]);

  const reload = React.useCallback(() => { void load(false); }, [load]);
  const loadMore = React.useCallback(() => { void load(true); }, [load]);
  return {
    evaluation,
    items: state.items,
    isLoading: state.isLoading,
    errorMessage: state.errorMessage,
    hasMore: Boolean(state.continuationToken),
    reload,
    loadMore,
  };
};

export default useDataScopePreviewVM;
