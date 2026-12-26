import { ArrowUpIcon, PencilIcon, XIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { HARNESS_NAME, type QueuedMessage } from '@cortex/protocol';

import { Hint } from '~/components/hint';
import { MessageFiles } from '~/components/message-files';
import { Bubble, BubbleContent } from '~/components/ui/bubble';
import { Button } from '~/components/ui/button';
import { Message, MessageContent, MessageFooter } from '~/components/ui/message';
import { TooltipTrigger } from '~/components/ui/tooltip';
import { useMissingHarness } from '~/hooks/use-missing-harness';
import { t } from '~/i18n/i18n';
import { useAgentList } from '~/state/agent-list/agent-list.context';
import { statusOf } from '~/state/agent-list/agent-list.selectors';
import { useOpenThread, useOpenThreadActions } from '~/state/open-thread/open-thread.context';

interface QueueButtonProps {
  /** What it does, and its accessible name. */
  readonly name: string;
  /** What that means, or why it cannot be done now. */
  readonly description: string;
  readonly isDisabled: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}

/** One thing that can be done with a message that waits. It stays focusable when it cannot be done, to say why. */
function QueueButton({ name, description, isDisabled, onClick, children }: QueueButtonProps) {
  return (
    <Hint title={name} description={description}>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={name}
            disabled={isDisabled}
            focusableWhenDisabled
            onClick={onClick}
            // `disabled:` does not match a button that can still be focused.
            className="aria-disabled:opacity-50"
          />
        }
      >
        {children}
      </TooltipTrigger>
    </Hint>
  );
}

/** Has a message that waits go to the agent now: in the turn under way, or as the start of one, for which its harness must be set up. */
function SendNowButton({ message: { commandId, isNext } }: { readonly message: QueuedMessage }) {
  const { status, isConnected } = useOpenThread();
  const { sendNow } = useOpenThreadActions();
  const { harnesses } = useAgentList();
  const missingHarness = useMissingHarness();
  // The turn under way has its harness.
  const missing = status === 'idle' ? missingHarness : null;

  const why = (): string => {
    if (!isConnected) {
      return t('common.offline');
    }
    if (isNext) {
      return t('messages.queue.isNextHint');
    }
    if (missing !== null) {
      return t(statusOf(missing, harnesses) === 'refused' ? 'harness.threadRefused' : 'harness.threadNotSetUp', {
        name: HARNESS_NAME[missing]
      });
    }
    // They are left with no turn to wait for once the server stopped or the agent died in it.
    return status === 'idle' ? t('messages.queue.startHint') : t('messages.queue.sendNowHint');
  };

  return (
    <QueueButton
      name={t('messages.queue.sendNow')}
      description={why()}
      isDisabled={!isConnected || isNext || missing !== null}
      onClick={() => {
        sendNow(commandId);
      }}
    >
      <ArrowUpIcon />
    </QueueButton>
  );
}

/**
 * A message that waits, in a bubble like the one it will be said in, with a dashed border as it is not said yet. Under it: whether
 * it only waits or goes next, and what can be done with it. Editing takes it out of the queue and into the message box, and removing
 * takes it out unsaid, which asks nothing: it was never said.
 */
function QueuedMessageItem({ message }: { readonly message: QueuedMessage }) {
  const { isConnected, editRequest, editedMessage } = useOpenThread();
  const { editQueued, unqueue } = useOpenThreadActions();
  const { content, files, commandId, isNext } = message;
  // One at a time: the message box holds the one that is edited.
  const isEditing = editRequest !== null || editedMessage !== null;
  const whyEdit = (): string => {
    if (!isConnected) {
      return t('common.offline');
    }
    return isEditing ? t('messages.queue.isEditingHint') : t('messages.queue.editHint');
  };

  return (
    <Message role="listitem" align="end">
      <MessageContent className="gap-1">
        <span className="sr-only">{t('messages.youQueued')} </span>
        {files.length > 0 && <MessageFiles files={files} />}
        {content !== '' && (
          // The border's colour is set as the variant sets its own, which a class on the content would not replace.
          <Bubble align="end" variant="outline" className="*:data-[slot=bubble-content]:border-muted-foreground/40">
            <BubbleContent className="max-h-40 overflow-y-auto border-dashed wrap-anywhere whitespace-pre-wrap text-muted-foreground">
              {content}
            </BubbleContent>
          </Bubble>
        )}
        <MessageFooter className="gap-0.5 px-0">
          <span className="mr-1.5 font-normal">{isNext ? t('messages.queue.next') : t('messages.queue.queued')}</span>
          <SendNowButton message={message} />
          <QueueButton
            name={t('messages.queue.edit')}
            description={whyEdit()}
            isDisabled={!isConnected || isEditing}
            onClick={() => {
              editQueued(commandId);
            }}
          >
            <PencilIcon />
          </QueueButton>
          <QueueButton
            name={t('messages.queue.remove')}
            description={isConnected ? t('messages.queue.removeHint') : t('common.offline')}
            isDisabled={!isConnected}
            onClick={() => {
              unqueue(commandId);
            }}
          >
            <XIcon />
          </QueueButton>
        </MessageFooter>
      </MessageContent>
    </Message>
  );
}

/**
 * The messages sent to the agent while it works, which wait for its turn to end: at the end of the thread, in the order they go.
 * They are in the last row and not rows of their own: the scroller only adds rows, and these come and go.
 */
export function QueuedMessages({ className }: { readonly className?: string | undefined }) {
  const { queuedMessages } = useOpenThread();
  if (queuedMessages.length === 0) {
    return null;
  }

  return (
    <div role="list" aria-label={t('messages.queue.label')} className={className}>
      {queuedMessages.map((message) => (
        <QueuedMessageItem key={message.commandId} message={message} />
      ))}
    </div>
  );
}
