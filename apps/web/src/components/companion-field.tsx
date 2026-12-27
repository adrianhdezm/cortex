import { useId } from 'react';

import { SettingRow } from '~/components/setting-row';
import { Switch } from '~/components/ui/switch';
import { t } from '~/i18n/i18n';
import { useAgentListActions } from '~/state/agent-list/agent-list.context';

/** Whether each thread has a companion, which names it and suggests prompts beside its agent. */
export function CompanionField({ isOn }: { readonly isOn: boolean }) {
  const { changeCompanion } = useAgentListActions();
  const id = useId();
  return (
    <SettingRow id={id} label={t('settings.companion')} description={t('settings.companionHint')}>
      <Switch
        id={id}
        aria-describedby={`${id}-description`}
        checked={isOn}
        onCheckedChange={(isCompanionOn) => void changeCompanion({ isCompanionOn })}
      />
    </SettingRow>
  );
}
