import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, openSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { defineService } from 'e2e';

// The "demo-" prefix makes the emulators refuse to reach a real project.
const PROJECT_ID = 'demo-spoker';
const AUTH_URL = 'http://127.0.0.1:9099';
const DATABASE_URL = 'http://127.0.0.1:9000';
// Run on demand instead of installed: it brings hundreds of packages. Version
// 16 needs Java 25; this one runs on Java 21.
const FIREBASE_TOOLS = 'firebase-tools@15.40.0';

/** Writes past the security rules, as the Firebase console does. */
const asAdmin = async (url: string, method: string, body: unknown) => {
  const response = await fetch(url, {
    body: JSON.stringify(body),
    headers: {
      authorization: 'Bearer owner',
      'content-type': 'application/json',
    },
    method,
  });
  if (!response.ok) {
    throw new Error(`${method} ${url}: ${response.status}`);
  }
  return response.json();
};

const accountsUrl = (action: string) =>
  `${AUTH_URL}/identitytoolkit.googleapis.com/v1/accounts:${action}?key=emulator`;

const roomUrl = (id: string, path = '') =>
  `${DATABASE_URL}/rooms/${id}${path}.json?ns=${PROJECT_ID}`;

const areUp = (signal: AbortSignal) =>
  Promise.all(
    [AUTH_URL, DATABASE_URL].map((url) => fetch(url, { signal }))
  ).then(
    () => true,
    () => false
  );

export const firebase = defineService({
  shutdownTimeout: 30_000,
  // The first run downloads the command line tool and the database emulator.
  startupTimeout: 180_000,
  async *start({ signal }) {
    if (await areUp(signal)) {
      throw new Error('Stop the Firebase emulators that are already running.');
    }

    // Sonar flags commands found through PATH. Fine here: this only runs in tests,
    // with the same PATH that started them.
    execFileSync('node', ['tools/generate-rules.ts']); // NOSONAR
    mkdirSync('.e2e/logs', { recursive: true });
    const log = openSync('.e2e/logs/firebase.log', 'w');
    const emulators = spawn(
      'pnpm', // NOSONAR: as above
      [
        'dlx',
        FIREBASE_TOOLS,
        'emulators:start',
        '--only=auth,database',
        `--project=${PROJECT_ID}`,
        `--config=${resolve('tools/firebase.json')}`,
      ],
      // Its own process group, so stopping it also stops the emulators. They
      // write their own logs to the working directory.
      { cwd: '.e2e/logs', detached: true, stdio: ['ignore', log, log] }
    );
    const stopped = once(emulators, 'exit');
    const stop = () => {
      if (emulators.pid && emulators.exitCode === null) {
        process.kill(-emulators.pid, 'SIGINT');
      }
    };
    signal.addEventListener('abort', stop);

    // biome-ignore-start lint/performance/noAwaitInLoops: polls until both are up
    while (!(await areUp(signal))) {
      signal.throwIfAborted();
      if (emulators.exitCode !== null) {
        throw new Error(
          'The Firebase emulators stopped; see .e2e/logs/firebase.log. They need Java 21 or newer.'
        );
      }
      await setTimeout(200);
    }
    // biome-ignore-end lint/performance/noAwaitInLoops: -

    yield {
      authUrl: AUTH_URL,
      createAccount: async (name: string) => {
        const account = {
          email: `${randomUUID()}@example.com`,
          password: randomUUID(),
        };
        const { localId } = await asAdmin(
          accountsUrl('signUp'),
          'POST',
          account
        );
        await asAdmin(accountsUrl('update'), 'POST', {
          displayName: name,
          emailVerified: true,
          localId,
        });
        return account;
      },
      createRoom: async (name: string) => {
        const id = randomUUID();
        await asAdmin(roomUrl(id), 'PUT', {
          config: { hideLabel: 'monkey', isFreezeAfterVote: true },
          room: { isPrivate: false, name, password: '' },
          selectedTaskIndex: -1,
          task: { description: '', id: randomUUID(), name: 'First story' },
        });
        return { id, name };
      },
      databaseUrl: `${DATABASE_URL}?ns=${PROJECT_ID}`,
      projectId: PROJECT_ID,
      renameStory: (roomId: string, name: string) =>
        asAdmin(roomUrl(roomId, '/task/name'), 'PUT', name),
    };

    stop();
    await stopped;
  },
});
