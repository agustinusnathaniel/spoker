import { availableParallelism } from 'node:os';
import { web } from '@e2e-dev/web';
import { defineConfig } from 'e2e';

import { firebase } from './tests/support/firebase.ts';

/**
 * End-to-end tests drive the production build against local Firebase
 * emulators, so nothing reaches a real project. No model is configured: tests
 * use locators only.
 */
export default defineConfig({
  fullyParallel: true,
  services: { firebase },
  targets: [
    {
      app: {
        command: {
          args: [
            '-c',
            'pnpm exec next build && exec pnpm exec next start --hostname 127.0.0.1 --port "$1"',
            'sh',
            '{port}',
          ],
          // Variables set here win over .env.local, so the empty ones keep a
          // developer's own App Check, analytics and Sentry out of the run.
          env: ({ services }) => ({
            NEXT_PUBLIC_FIREBASE_API_KEY: 'emulator',
            NEXT_PUBLIC_FIREBASE_APP_ID: 'emulator',
            NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
            NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: services.firebase.authUrl,
            NEXT_PUBLIC_FIREBASE_DATABASE_URL: services.firebase.databaseUrl,
            NEXT_PUBLIC_FIREBASE_PROJECT_ID: services.firebase.projectId,
            NEXT_PUBLIC_RECAPTCHA_SITE_KEY: '',
            NEXT_PUBLIC_SENTRY_DSN: '',
            NEXT_PUBLIC_UMAMI_SRC: '',
            NEXT_PUBLIC_UMAMI_WEBSITE_ID: '',
            NEXT_TELEMETRY_DISABLED: '1',
            SENTRY_AUTH_TOKEN: '',
            SENTRY_DSN: '',
          }),
          executable: 'sh',
          log: '.e2e/logs/app.log',
          startupTimeout: 180_000,
        },
        url: 'http://127.0.0.1:0',
      },
      engine: web({ locale: 'en-US' }),
    },
  ],
  tests: 'tests/**/*.e2e.ts',
  workers: Math.max(2, Math.floor(availableParallelism() / 2)),
});
