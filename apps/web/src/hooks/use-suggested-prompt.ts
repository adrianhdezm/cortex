import { useAgentList } from '~/state/agent-list/agent-list.context';
import { useOpenThread } from '~/state/open-thread/open-thread.context';

interface MessageBox {
  readonly draft: string;
  readonly files: readonly unknown[];
}

/**
 * What the thread's companion suggests to say next, while it can be said, between turns and with a connection, and while the message
 * box has nothing at all in it, which is where it shows and what it would replace. `null` for nothing.
 */
export function useSuggestedPrompt({ draft, files }: MessageBox): string | null {
  const { status, isConnected, editedMessage, suggestedPrompt } = useOpenThread();
  const { harnesses } = useAgentList();
  const isBoxEmpty = draft === '' && files.length === 0 && editedMessage === null;
  // One from before the companion was turned off is not offered any more.
  const isOffered = status === 'idle' && isConnected && harnesses?.isCompanionOn === true;
  return isBoxEmpty && isOffered ? suggestedPrompt : null;
}
