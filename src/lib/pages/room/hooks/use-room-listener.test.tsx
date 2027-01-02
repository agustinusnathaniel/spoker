import { act, cleanup, render, renderHook } from '@testing-library/react';
import type { User as AuthUser } from 'firebase/auth';
import { Activity } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { joinRoom } from '~/lib/services/firebase/room/join';
import { updatePoint } from '~/lib/services/firebase/room/update/point';
import { useAuthStoreAction } from '~/lib/stores/auth';
import { useRoomStore } from '~/lib/stores/room';
import type { RoomInstance } from '~/lib/types/raw-db';
import type { User } from '~/lib/types/user';

import { useRoomListener } from './use-room-listener';

const { database, me, push, route } = vi.hoisted(() => ({
  database: {
    listeners: new Set<{ notify: () => void; path: string }>(),
    rooms: {} as Record<string, unknown>,
  },
  me: { displayName: 'Me', uid: 'me' } as AuthUser,
  push: vi.fn(),
  route: { id: '' },
}));

vi.mock('next/navigation', () => {
  const router = { push };
  return { useParams: () => ({ id: route.id }), useRouter: () => router };
});

vi.mock('firebase/auth', () => ({ getAuth: () => ({ currentUser: me }) }));

// In-memory Realtime Database: async reads, and writes that notify the
// listeners registered on the written room.
vi.mock('firebase/database', async () => {
  const { get, set, unset } = await import('lodash-es');
  interface Ref {
    path: string;
  }

  const snapshot = (ref: Ref) => {
    const value = structuredClone(get(database.rooms, ref.path.split('/')));
    return { exists: () => value !== undefined, ref, val: () => value ?? null };
  };
  const write = (path: string, value: unknown) => {
    if (value === null || value === undefined) {
      unset(database.rooms, path.split('/'));
    } else {
      set(database.rooms, path.split('/'), value);
    }
  };
  const notify = (path: string) => {
    for (const listener of [...database.listeners]) {
      if (path.startsWith(listener.path)) {
        listener.notify();
      }
    }
  };

  return {
    child: (parent: Ref, path: string) => ({
      path: [parent.path, path].filter(Boolean).join('/'),
    }),
    get: (ref: Ref) => Promise.resolve(snapshot(ref)),
    getDatabase: () => ({}),
    onDisconnect: () => ({ update: () => Promise.resolve() }),
    onValue: (
      ref: Ref,
      callback: (snap: ReturnType<typeof snapshot>) => void
    ) => {
      const listener = {
        notify: () => {
          if (database.listeners.has(listener)) {
            callback(snapshot(ref));
          }
        },
        path: ref.path,
      };
      database.listeners.add(listener);
      queueMicrotask(listener.notify);
      return () => database.listeners.delete(listener);
    },
    ref: () => ({ path: '' }),
    set: (ref: Ref, value: unknown) => {
      write(ref.path, value);
      notify(ref.path);
      return Promise.resolve();
    },
    update: (ref: Ref, values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        write([ref.path, key].filter(Boolean).join('/'), value);
      }
      notify(ref.path);
      return Promise.resolve();
    },
  };
});

const createRoom = (name: string, users: Record<string, User>) => {
  const room: RoomInstance = {
    config: { isFreezeAfterVote: true },
    room: { isPrivate: false, name },
    selectedTaskIndex: -1,
    task: { id: 'task', name: 'Task' },
    users,
  };
  return room;
};

const participant = (name: string): User => ({
  isConnected: true,
  name,
  role: 'participant',
});

const roomInDatabase = (id: string) => database.rooms[id] as RoomInstance;
const roomOnScreen = () => {
  const { isBusy, roomData } = useRoomStore.getState();
  return isBusy ? 'loading' : roomData?.room.name;
};

const Room = () => {
  useRoomListener();
  return null;
};

// Next.js keeps visited routes mounted in a hidden <Activity>, so leaving a
// room cleans up its effects but preserves its refs and state.
const startApp = () => {
  const visited = new Set<string>();
  const routes = () =>
    [...visited].map((id) => (
      <Activity key={id} mode={route.id === id ? 'visible' : 'hidden'}>
        <Room />
      </Activity>
    ));
  const app = render(routes());
  const navigate = async (id: string) => {
    route.id = id;
    await act(async () => app.rerender(routes()));
  };

  return {
    leave: () => navigate(''),
    open: (id: string) => {
      visited.add(id);
      return navigate(id);
    },
  };
};

beforeEach(() => {
  database.rooms = {
    a: createRoom('Room A', { me: participant('Me'), ann: participant('Ann') }),
    b: createRoom('Room B', { me: participant('Me'), bob: participant('Bob') }),
  };
  database.listeners.clear();
  useRoomStore.setState(useRoomStore.getInitialState(), true);
  push.mockClear();
  renderHook(() => useAuthStoreAction()).result.current.setCurrentUser(me);
});

afterEach(cleanup);

test('activity in a room you left does not replace the room you are in', async () => {
  const app = startApp();
  await app.open('a');
  expect(roomOnScreen()).toBe('Room A');
  await app.leave();
  await app.open('b');
  expect(roomOnScreen()).toBe('Room B');

  await act(() => updatePoint({ point: 5, roomId: 'a', uid: 'ann' }));

  expect(roomOnScreen()).toBe('Room B');
});

test('opening a room link before joining lets you in once you have joined', async () => {
  roomInDatabase('a').users = { ann: participant('Ann') };
  const app = startApp();
  await app.open('a');
  expect(push).toHaveBeenLastCalledWith('/join/a');
  await app.leave();
  push.mockClear();

  await act(() => joinRoom('a', 'participant'));
  await app.open('a');

  expect(push).not.toHaveBeenCalled();
  expect(roomOnScreen()).toBe('Room A');
});

test('leaving a room shows you as gone, and coming back reconnects you with your vote', async () => {
  const app = startApp();
  await app.open('a');
  await act(() => updatePoint({ point: 5, roomId: 'a', uid: 'me' }));

  await app.leave();
  expect(roomInDatabase('a').users?.me.isConnected).toBe(false);

  await app.open('a');
  expect(roomInDatabase('a').users?.me).toMatchObject({
    isConnected: true,
    point: 5,
  });
  expect(roomOnScreen()).toBe('Room A');
});
