import { expect } from 'e2e';

import { describe, test } from './support/test.ts';

describe('room', () => {
  test('lets someone in after a room link asked them for a role', async ({
    ann,
    services,
  }) => {
    const room = await services.firebase.createRoom('Sprint 1');
    await ann.open(`/room/${room.id}`);

    await ann.pickRole();

    await expect(ann.screen.getByRole('heading', room.name)).toBeVisible();
    await expect(ann.members).toHaveText(['Ann - participant']);
  });

  test('takes someone off the list when they leave', async ({
    ann,
    ben,
    services,
  }) => {
    const room = await services.firebase.createRoom('Sprint 1');
    await ann.join(room);
    await ben.join(room);
    await ben.members.filter({ hasText: 'Ann' }).waitFor();

    await ann.leave();

    await expect(ben.members).toHaveText(['Ben - participant']);
  });

  test('puts someone back with their vote when they return', async ({
    ann,
    services,
  }) => {
    const room = await services.firebase.createRoom('Sprint 1');
    await ann.join(room);
    await ann.vote('5');
    await ann.screen.getByRole('radio', '5', { checked: true }).waitFor();
    await ann.leave();

    await ann.goBack();

    await expect(ann.members).toHaveText(['Ann - participant']);
    await expect(ann.screen.getByRole('radio', '5')).toBeChecked();
  });

  test('keeps the open room on screen when a room they left changes', async ({
    ann,
    ben,
    services,
  }) => {
    const left = await services.firebase.createRoom('Sprint 1');
    const open = await services.firebase.createRoom('Sprint 2');
    await ann.join(left);
    await ben.join(left);
    await ann.leave();
    await ann.join(open);

    await services.firebase.renameStory(left.id, 'Renamed story');
    await ben.screen.getByRole('heading', 'Renamed story').waitFor();

    await expect(ann.screen.getByRole('heading', open.name)).toBeVisible();
    await expect(ann.screen.getByRole('heading', 'First story')).toBeVisible();
  });

  test('reveals the votes once everyone has voted', async ({
    ann,
    ben,
    services,
  }) => {
    const room = await services.firebase.createRoom('Sprint 1');
    await ann.join(room);
    await ben.join(room);

    await ann.vote('5');
    await ben.vote('3');

    await expect(ann.screen.getByText('average: 4')).toBeVisible();
    await expect(ben.screen.getByText('average: 4')).toBeVisible();
  });
});
