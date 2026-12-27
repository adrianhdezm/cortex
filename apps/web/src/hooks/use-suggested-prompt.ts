import { useAgentList } from '~/state/agent-list/agent-list.context';
import { useOpenThread } from '~/state/open-thread/open-thread.context';

/** What the thread's companion suggests to say next, while it can be said: between turns, and with a connection. `null` for nothing. */
export function useSuggestedPrompt(): string | null {
  const { status, isConnected, suggestedPrompt } = useOpenThread();
  const { harnesses } = useAgentList();
  // One from before the companion was turned off is not offered any more.
  return status === 'idle' && isConnected && harnesses?.isCompanionOn === true ? suggestedPrompt : null;
}
