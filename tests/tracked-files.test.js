import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('no file that .gitignore lists, such as generated data or images, is tracked', () => {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--ignored', '--exclude-per-directory=.gitignore'], { cwd: root, encoding: 'utf8' });
    assert.deepEqual(tracked.split('\0').filter(Boolean), []);
});
