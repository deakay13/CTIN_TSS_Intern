import * as React from 'react';
import type { TicketRoutingAdapter } from '../adapters/TicketRoutingAdapter';
import type { ITicketAssignmentCandidate } from '../contracts/ITicketDependencyGateways';
import { toTicketUserMessage } from './ticketUserMessage';

/** A keyed read prevents old region/ticket responses from authorizing a new selection. */
export function useTicketAssignmentCandidatesVM(
  adapter: TicketRoutingAdapter | undefined, ticketId: number, region?: string, projectKey?: string,
) {
  const key = JSON.stringify([ticketId, region || '', projectKey || '']);
  const [state, setState] = React.useState<{ key?: string; adapter?: TicketRoutingAdapter;
    items?: readonly ITicketAssignmentCandidate[]; error?: string; loading: boolean }>({ loading: false });
  const [revision, setRevision] = React.useState(0);
  const supported = Boolean(adapter?.loadAssignmentCandidates);
  React.useEffect(() => {
    let disposed = false;
    if (!supported || !adapter) {
      setState({ key, adapter, loading: false });
      return;
    }
    setState({ key, adapter, loading: true });
    void adapter.loadAssignmentCandidates({ region, projectKey }).then((items) => {
      if (!disposed) setState({ key, adapter, items, loading: false });
    }).catch((error: unknown) => {
      if (!disposed) setState({ key, adapter, loading: false,
        error: toTicketUserMessage(error, 'Không thể tải nhân sự và năng lực. Vui lòng thử lại.') });
    });
    return () => { disposed = true; };
  }, [adapter, key, revision, supported]);
  const current = state.key === key && state.adapter === adapter;
  return { candidates: current ? state.items : undefined,
    isLoading: supported && (!current || state.loading),
    error: current ? state.error : undefined,
    retry: () => setRevision((value) => value + 1) };
}
