import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { beforeEach, describe, expect, it } from 'vitest';

import { BackgroundTasks } from '../../../../../src/harness/adapters/claude/background-tasks.ts';

const turnStarts = { type: 'system', subtype: 'init' } as SDKMessage;
const nowRunning = (...ids: string[]) =>
  ({ type: 'system', subtype: 'background_tasks_changed', tasks: ids.map((id) => ({ task_id: id })) }) as SDKMessage;

describe('background-tasks', () => {
  let tasks: BackgroundTasks;

  beforeEach(() => {
    tasks = new BackgroundTasks();
    tasks.read(turnStarts);
  });

  it('gives what the turn left running, without what has ended', () => {
    tasks.read(nowRunning('first', 'second'));
    tasks.read(nowRunning('second'));

    expect(tasks.ofTurn()).toEqual(['second']);
  });

  it('leaves out what an earlier turn left running', () => {
    tasks.read(nowRunning('earlier'));
    tasks.read(turnStarts);
    tasks.read(nowRunning('earlier', 'now'));

    expect(tasks.ofTurn()).toEqual(['now']);
  });

  it('says whether some run each time that changes, but for those that are Claude’s own', () => {
    const ambient = { type: 'system', subtype: 'background_tasks_changed', tasks: [{ task_id: 'own', ambient: true }] } as SDKMessage;

    expect(tasks.read(nowRunning('first'))).toEqual([{ type: 'commands_changed', areRunning: true }]);
    expect(tasks.read(nowRunning())).toEqual([{ type: 'commands_changed', areRunning: false }]);
    expect(tasks.read(ambient)).toEqual([{ type: 'commands_changed', areRunning: false }]);
    expect(tasks.read(turnStarts)).toEqual([]);
  });

  it('leaves out a subagent, which an interrupt ends, and not a command that it left running', () => {
    const started = (id: string, type: string) =>
      ({ type: 'system', subtype: 'task_started', task_id: id, task_type: type }) as unknown as SDKMessage;
    tasks.read(started('subagent', 'local_agent'));
    tasks.read(started('its command', 'local_bash'));

    tasks.read(nowRunning('subagent', 'its command'));

    expect(tasks.ofTurn()).toEqual(['its command']);
  });
});
