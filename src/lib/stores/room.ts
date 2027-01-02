import { create } from 'zustand';
import { useShallow } from 'zustand/shallow';

import type { RoomInstance } from '~/lib/types/raw-db';
import type { RoomUser } from '~/lib/types/room';
import {
  checkAllParticipantVoted,
  connectedUsers,
} from '~/lib/utils/room-utils';

interface RoomState {
  isBusy: boolean;
  roomData?: RoomInstance;
  showVote: boolean;
  users: Array<RoomUser>;
}

interface RoomSetStateAction {
  resetRoom: () => void;
  setRoomData: (roomData: RoomInstance) => void;
}

type RoomStore = RoomState & RoomSetStateAction;

const initialState: RoomState = {
  isBusy: true,
  roomData: undefined,
  showVote: false,
  users: [],
};

export const useRoomStore = create<RoomStore>()((set) => ({
  ...initialState,
  resetRoom: () => set(initialState),
  setRoomData: (roomData) => {
    const users = connectedUsers(roomData.users ?? {});
    set({
      isBusy: false,
      roomData,
      showVote: checkAllParticipantVoted(users),
      users,
    });
  },
}));

export const useRoomStoreState = (): RoomState =>
  useRoomStore(
    useShallow(({ roomData, isBusy, showVote, users }) => ({
      isBusy,
      roomData,
      showVote,
      users,
    }))
  );

export const useRoomStoreAction = (): RoomSetStateAction =>
  useRoomStore(
    useShallow(({ resetRoom, setRoomData }) => ({
      resetRoom,
      setRoomData,
    }))
  );
