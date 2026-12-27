import { type Dispatch, useCallback, useMemo } from 'react';

import type { Harnesses } from '@cortex/protocol';

import { t } from '~/i18n/i18n';
import { type ActionResult, failed, succeeded } from '~/lib/action-result';
import { showError } from '~/lib/error-toast';
import { reasonOf } from '~/lib/http-error';
import { HarnessService } from '~/services/harness.service';
import type { AgentListActions } from '~/state/agent-list/agent-list.context';
import type { AgentListAction } from '~/state/agent-list/agent-list.reducer';

const harnessService = new HarnessService();

/**
 * The actions of the harnesses, which come with the agents: one picks a default, one turns the
 * companion of the threads on or off, and the other has the logins tried again. Each shows why
 * it failed, as none has a form to say it.
 */
export function useHarnessActions(
  dispatch: Dispatch<AgentListAction>,
  markChanged: () => void
): Pick<AgentListActions, 'changeHarness' | 'changeCompanion' | 'checkHarnesses'> {
  const ask = useCallback(
    async (request: () => Promise<Harnesses>, failure: string): Promise<ActionResult> => {
      try {
        const harnesses = await request();
        markChanged();
        dispatch({ type: 'harnesses_changed', harnesses });
        return succeeded();
      } catch (err) {
        console.error(failure, err);
        const message = reasonOf(err, failure);
        showError(message);
        return failed(message);
      }
    },
    [dispatch, markChanged]
  );
  return useMemo(
    () => ({
      changeHarness: (harnessId, changes) => ask(() => harnessService.update(harnessId, changes), t('settings.saveError')),
      changeCompanion: (changes) => ask(() => harnessService.updateCompanion(changes), t('settings.saveError')),
      checkHarnesses: () => ask(() => harnessService.check(), t('harness.checkError'))
    }),
    [ask]
  );
}
