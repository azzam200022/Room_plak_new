import {
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../../src/firebase';
import type {
  ShadowThreadsPrivatePositionsDoc,
  ShadowThreadsPublicDoc,
} from './engine.ts';

export interface ShadowThreadsSyncCallbacks {
  onPublicState: (state: ShadowThreadsPublicDoc) => void;
  onPrivatePositions: (privateState: ShadowThreadsPrivatePositionsDoc) => void;
  onError?: (err: Error) => void;
}

export interface ShadowThreadsQueuedAction {
  actionId: string;
  uid: string;
  type: 'roll' | 'move' | 'timeout';
  pieceId?: string;
  targetNodeId?: string;
}

/**
 * Subscribes to both separated Firestore documents for Shadow Threads:
 * - `shadowThreads/{gameId}` (publicState — cloaked opponents' coordinates are stripped to null)
 * - `shadowThreads/{gameId}/privatePositions/{viewerUid}` (readable ONLY by request.auth.uid == viewerUid)
 *
 * Automatically restores full state on reconnect via Firestore snapshots.
 */
export function subscribeShadowThreadsMatch(
  gameId: string,
  viewerUid: string,
  callbacks: ShadowThreadsSyncCallbacks
): Unsubscribe {
  const publicRef = doc(db, 'shadowThreads', gameId);
  const privateRef = doc(db, 'shadowThreads', gameId, 'privatePositions', viewerUid);

  const unsubPublic = onSnapshot(
    publicRef,
    (snap) => {
      if (snap.exists()) {
        callbacks.onPublicState(snap.data() as ShadowThreadsPublicDoc);
      }
    },
    (err) => callbacks.onError?.(err)
  );

  const unsubPrivate = onSnapshot(
    privateRef,
    (snap) => {
      if (snap.exists()) {
        callbacks.onPrivatePositions(snap.data() as ShadowThreadsPrivatePositionsDoc);
      }
    },
    (err) => callbacks.onError?.(err)
  );

  return () => {
    unsubPublic();
    unsubPrivate();
  };
}

/**
 * Submits a unique idempotent action document for server-authoritative processing.
 * Firestore rules enforce `actionId` uniqueness and reject spoofing another player's `uid`.
 */
export async function submitShadowThreadsActionToFirestore(
  gameId: string,
  action: ShadowThreadsQueuedAction
): Promise<void> {
  const actionRef = doc(db, 'shadowThreads', gameId, 'actions', action.actionId);
  await setDoc(actionRef, {
    actionId: action.actionId,
    uid: action.uid,
    type: action.type,
    ...(action.pieceId ? { pieceId: action.pieceId } : {}),
    ...(action.targetNodeId ? { targetNodeId: action.targetNodeId } : {}),
    createdAt: serverTimestamp(),
  });
}
