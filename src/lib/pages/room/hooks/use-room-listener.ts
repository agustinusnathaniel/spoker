'use client';

import { child, onDisconnect, onValue } from 'firebase/database';
import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { toaster } from '~/lib/components/ui/toaster';
import { roomsData } from '~/lib/services/firebase/room/common';
import { rejoinRoom } from '~/lib/services/firebase/room/rejoin';
import { disconnectUser } from '~/lib/services/firebase/room/update/disconnect-user';
import { useAuthStoreState } from '~/lib/stores/auth';
import { useRoomStoreAction } from '~/lib/stores/room';
import type { RoomInstance } from '~/lib/types/raw-db';

export const useRoomListener = () => {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const { currentUser } = useAuthStoreState();
  const uid = currentUser?.uid;
  const { resetRoom, setRoomData } = useRoomStoreAction();

  useEffect(() => {
    if (!uid) {
      return;
    }

    const unsubscribe = onValue(child(roomsData, id), (snap) => {
      if (!snap.exists()) {
        router.push('/');
        toaster.create({
          title: "This room doesn't exist",
          type: 'error',
        });
        return;
      }

      const roomData: RoomInstance = snap.val();
      const user = roomData.users?.[uid];

      if (!user) {
        router.push(`/join/${id}`);
        toaster.create({
          description:
            "Either you haven't join the room before or rejoin or disconnected / refreshed the page",
          duration: 15_000,
          title: "You haven't pick any role yet",
          type: 'warning',
        });
        return;
      }

      setRoomData(roomData);
      onDisconnect(child(roomsData, `${id}/users/${uid}`)).update({
        isConnected: false,
      });

      if (!user.isConnected) {
        rejoinRoom(id, user.role);
      }
    });

    return () => {
      // Before unsubscribing, so its room read is served from the listener's
      // cache instead of the network.
      disconnectUser(id, uid);
      unsubscribe();
      resetRoom();
    };
  }, [id, resetRoom, router, setRoomData, uid]);
};
