import type { Auth } from 'firebase/auth';
import { connectAuthEmulator, getAuth } from 'firebase/auth';

import { fbase } from '~/lib/services/firebase/client';

let authInstance: Auth | undefined;

export const getAuthInstance = (): Auth => {
  if (!authInstance) {
    authInstance = getAuth(fbase);
  }
  return authInstance;
};

// Lazy export for backward compatibility
export const auth = getAuth(fbase);

// Set by the end-to-end tests only. The database needs no equivalent: its
// emulator is reached through NEXT_PUBLIC_FIREBASE_DATABASE_URL.
const emulatorUrl = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
if (emulatorUrl) {
  connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });
}
