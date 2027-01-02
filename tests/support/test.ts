import { launch } from '@e2e-dev/core';
import { test as base } from '@e2e-dev/web';
import { web } from '@e2e-dev/web/engine';
import type { App, Locator, Screen } from 'e2e';

import type config from '../../e2e.config.ts';

export { describe } from '@e2e-dev/web';

interface Room {
  id: string;
  name: string;
}

interface Person {
  /** Goes back in the browser. */
  goBack: () => Promise<void>;
  /** Goes to a room from the hall without reloading, and picks a role. */
  join: (room: Room) => Promise<void>;
  /** Goes back to the hall through the logo. */
  leave: () => Promise<void>;
  /** The people listed in the room. */
  members: Locator;
  /** Follows a link, as from a chat message. */
  open: (path: string) => Promise<void>;
  /** Accepts the default role, participant. */
  pickRole: () => Promise<void>;
  screen: Screen;
  vote: (point: string) => Promise<void>;
}

const signIn = async (
  { app, screen }: { app: Pick<App, 'back' | 'open'>; screen: Screen },
  account: { email: string; password: string }
): Promise<Person> => {
  const roomId = screen.getByLabel('Room ID').last();
  const members = screen.getByRole('listitem').filter({ hasText: ' - ' });
  const pickRole = () => screen.getByRole('button', "Let's Go!").tap();

  await app.open('/');
  await screen.getByLabel('email').fill(account.email);
  await screen.getByLabel('password').fill(account.password);
  await screen.getByRole('button', 'Sign In').tap();
  await roomId.waitFor();

  return {
    goBack: () => app.back(),
    join: async (room) => {
      await roomId.fill(room.id);
      await screen.getByRole('link', 'Let Me in!').tap();
      await pickRole();
      await screen.getByRole('heading', room.name).waitFor();
    },
    leave: async () => {
      await screen.getByRole('banner').getByRole('link').tap();
      await roomId.waitFor();
    },
    members,
    open: (path) => app.open(path),
    pickRole,
    screen,
    // The radio itself is hidden under its card.
    vote: (point) =>
      screen.getByRole('radiogroup').getByText(point, { exact: true }).tap(),
  };
};

/** Each test has its own people and rooms, so tests run side by side. */
export const test = base.extend<
  { ann: Person; ben: Person },
  Record<never, never>,
  typeof config
>({
  ann: async ({ app, screen, services }, provide) => {
    const account = await services.firebase.createAccount('Ann');
    await provide(await signIn({ app, screen }, account));
  },
  // In a second browser.
  ben: async ({ app, services }, provide) => {
    await using host = await launch(web(), { app: { url: app.baseUrl } });
    const account = await services.firebase.createAccount('Ben');
    await provide(await signIn(await host.newSession(), account));
  },
});
