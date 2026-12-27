import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { codexOptionsIn } from '../../../../../src/harness/adapters/codex/codex-options.ts';
import type { AgentProfile } from '../../../../../src/harness/harness.interface.ts';

const profile: AgentProfile = { model: 'gpt-6.1-sol', effort: null, instructions: 'Be brief.', skills: [], mcpServers: [] };
const optionsOf = (changes: Partial<Parameters<typeof codexOptionsIn>[2]>, skillsFolder?: string) =>
  codexOptionsIn({ cwd: '/app/data/threads/a/workspace', skillsFolder }, { home: '/app/data/harnesses/codex' }, { ...profile, ...changes });

describe('codex-options', () => {
  it.each([
    ['the one the agent asks for', 'gpt-6.2-sol', 'max', 'max'],
    ['the model’s own when the agent asks for none', 'gpt-6-sol', null, 'medium']
  ] as const)('asks its model for an effort, as a setting of the session: %s', (_case, model, effort, expected) => {
    expect(optionsOf({ model, effort }).config).toMatchObject({ model_reasoning_effort: expected });
  });

  it('names the variable that has the pass for its MCP servers, and has every tool of theirs run unasked', () => {
    // Arrange
    const mcp = { pass: 'the-pass', servers: [{ name: 'git-hub', url: 'http://127.0.0.1:3001/mcp/a' }] };

    // Act
    const { env, ...onCommandLine } = codexOptionsIn(
      { cwd: '/app/data/threads/a/workspace', mcp },
      { home: '/app/data/harnesses/codex' },
      profile
    );

    // Assert
    expect(onCommandLine.config).toMatchObject({
      mcp_servers: {
        'git-hub': { url: 'http://127.0.0.1:3001/mcp/a', bearer_token_env_var: 'CORTEX_MCP_PASS', default_tools_approval_mode: 'approve' }
      }
    });
    expect(JSON.stringify(onCommandLine)).not.toContain('the-pass');
    expect(env?.CORTEX_MCP_PASS).toBe('the-pass');
    expect(optionsOf({}).config).not.toHaveProperty('mcp_servers');
  });

  it('tells Codex after the agent’s instructions how to leave a command running, which its sandbox ends when it is detached', () => {
    const { developerInstructions } = optionsOf({});

    expect(developerInstructions).toMatch(/^Be brief\.\n\nTo leave a command running/);
    expect(developerInstructions).toContain('Do not detach a command');
  });

  it('gives Codex no folder of skills for an agent without any', () => {
    expect(optionsOf({})).not.toHaveProperty('skillRoots');
    expect(optionsOf({}, '/app/data/threads/a/skills/cortex')).not.toHaveProperty('skillRoots');
  });

  it('gives Codex the folder of the skills, and leaves the agent’s instructions as they are: its thread is told of the skills apart', () => {
    const skills = [
      { id: 'id-of-release-notes', version: 1, name: 'release-notes', description: 'Writes release notes.', invocableBy: 'anyone' as const }
    ];

    const { skillRoots, developerInstructions } = optionsOf({ skills }, '/app/data/threads/a/skills/cortex');

    expect(skillRoots).toEqual(['/app/data/threads/a/skills/cortex/skills']);
    expect(developerInstructions).toBe(optionsOf({}).developerInstructions);
  });

  it('gives Codex the folder of the skills by where it really is, when a link leads there', () => {
    // Arrange
    const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'codex-options-test-')));
    mkdirSync(path.join(folder, 'real', 'skills'), { recursive: true });
    symlinkSync(path.join(folder, 'real'), path.join(folder, 'link'));
    const skills = [
      { id: 'id-of-release-notes', version: 1, name: 'release-notes', description: 'Writes release notes.', invocableBy: 'anyone' as const }
    ];

    // Act
    const { skillRoots } = optionsOf({ skills }, path.join(folder, 'link'));

    // Assert
    expect(skillRoots).toEqual([path.join(folder, 'real', 'skills')]);
    rmSync(folder, { recursive: true, force: true });
  });

  it('keeps from Codex what is private by where it really is, when a link leads there, and as it is when it is not there', () => {
    const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'codex-options-test-')));
    mkdirSync(path.join(folder, 'real'));
    symlinkSync(path.join(folder, 'real'), path.join(folder, 'link'));

    const { permissions } = codexOptionsIn(
      { cwd: '/app/data/threads/a/workspace' },
      { home: '/app/data/harnesses/codex', privatePaths: [path.join(folder, 'link'), '/not/there'] },
      profile
    );

    expect(permissions?.privatePaths).toEqual([path.join(folder, 'real'), '/not/there']);
    rmSync(folder, { recursive: true, force: true });
  });

  it('lets it read what of its thread it is given, its skills, what Codex needs of its home and the programs, and nothing of a closed folder', () => {
    const { permissions } = codexOptionsIn(
      { cwd: '/app/data/threads/a/workspace', readPaths: ['/app/data/threads/a/files'], skillsFolder: '/app/data/threads/a/skills/cortex' },
      { home: '/app/data/harnesses/codex', closedFolders: ['/opt', '/usr/local'], readPaths: ['/home/me/.nvm'] },
      profile
    );

    expect(permissions?.readPaths).toEqual(
      expect.arrayContaining([
        '/app/data/harnesses/codex/shell_snapshots',
        '/app/data/threads/a/files',
        '/app/data/threads/a/skills/cortex',
        '/home/me/.nvm'
      ])
    );
    expect(permissions?.readPaths?.filter((place) => /^\/(opt|usr)/.test(place))).toEqual([]);
  });

  it('leaves Codex’s own list of skills off, with or without skills, so that the machine’s are not told of', () => {
    const skills = [
      { id: 'id-of-release-notes', version: 1, name: 'release-notes', description: 'Writes release notes.', invocableBy: 'anyone' as const }
    ];

    expect(optionsOf({}).config).toMatchObject({ skills: { include_instructions: false } });
    expect(optionsOf({ skills }, '/app/data/threads/a/skills/cortex').config).toMatchObject({ skills: { include_instructions: false } });
  });
});
