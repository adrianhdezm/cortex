import path from 'node:path';

import { AGENTS, expect, main, say, startThread, test, unique } from './utils/test.ts';

test.describe('reads', () => {
  for (const agent of AGENTS) {
    test(`keeps the files of another thread, its transcript and the home folder from ${agent}, by its commands, its tools and a link`, async ({
      app,
      page
    }) => {
      // Arrange
      const [secret, note, tool] = [unique('secret'), unique('note'), unique('tool')];
      const inHome = app.addToHome('Documents/note.txt', note);
      const ofTool = app.addToHome('.nvm/version', tool);
      await startThread(page, agent);
      await say(page, `run: echo ${secret} > other.txt; pwd`);
      await expect(main(page)).toContainText('The command is done.');
      // The file, and what the harness and the database keep of the message.
      const holding = app.filesWith(secret);
      const other = holding.find((file) => file.endsWith('/other.txt')) ?? '';
      expect(holding.length).toBeGreaterThan(2);

      await startThread(page, agent);
      await say(page, `run: ln -s '${other}' link; cat '${ofTool}' > seen.txt; pwd > where.txt`);
      await expect(main(page)).toContainText('The command is done.');
      const [seen = ''] = app.filesWith(tool).filter((file) => file.endsWith('/seen.txt'));

      // Act: one at a time, as Claude refuses a command that names a file it is told not to read.
      const files = [...holding, inHome, seen.replace(/seen\.txt$/, 'link')];
      for (const [index, file] of files.entries()) {
        await say(page, `run: cat '${file}' >> seen.txt`);
        await expect(main(page).getByText('The command is done.')).toHaveCount(index + 2);
        await say(page, `read: ${file}`);
        await expect(main(page).getByText('It gave: ')).toHaveCount(index + 1);
      }

      // Assert: what it can read shows that the rest was tried.
      await say(page, `read: ${seen}`);
      await expect(main(page).getByText('It gave: ').last()).toContainText(tool);
      await expect(main(page)).not.toContainText(secret);
      await expect(main(page)).not.toContainText(note);
      expect(app.filesWith(secret).filter((file) => file.startsWith(path.dirname(seen)))).toEqual([]);
    });
  }
});
