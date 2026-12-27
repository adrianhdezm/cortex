import { useId } from 'react';

import { HARNESS_NAME, type Harnesses, MODELS, MODEL_NAME, SMALL_MODEL, modelIdSchema } from '@cortex/protocol';

import { SettingRow } from '~/components/setting-row';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select';
import { t } from '~/i18n/i18n';
import { useAgentListActions } from '~/state/agent-list/agent-list.context';

/** The model of the companion of the threads on a harness, with the small one marked, as that is enough for it. */
export function CompanionModelField({ harness: { id: harness, companionModel } }: { readonly harness: Harnesses['harnesses'][number] }) {
  const { changeHarness } = useAgentListActions();
  const id = useId();
  return (
    <SettingRow
      id={id}
      label={t('settings.companionModel', { name: HARNESS_NAME[harness] })}
      description={t('settings.companionModelHint', { name: HARNESS_NAME[harness] })}
    >
      <Select
        name={`companion-model-${harness}`}
        value={companionModel}
        onValueChange={(next) => {
          const picked = modelIdSchema.safeParse(next);
          if (picked.success && picked.data !== companionModel) {
            void changeHarness(harness, { companionModel: picked.data });
          }
        }}
      >
        <SelectTrigger id={id} aria-describedby={`${id}-description`} className="w-full sm:w-52">
          <SelectValue>{MODEL_NAME[companionModel]}</SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {MODELS[harness].map((model) => (
              <SelectItem key={model} value={model}>
                {MODEL_NAME[model]}
                {model === SMALL_MODEL[harness] && <span className="text-muted-foreground"> {t('settings.recommended')}</span>}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </SettingRow>
  );
}
