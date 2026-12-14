# Sawtna Security Specification (Phase 0)

## 1. Data Invariants
1. A user cannot create or modify a `users/{userId}` document where `userId != request.auth.uid` or `uid != request.auth.uid`, nor self-ban or escalate `vipTier` without server/admin flow.
2. Private PII (`users/{userId}/private/info`) containing email is readable and writable strictly by the owner (`request.auth.uid == userId`).
3. A `friendships/{friendshipId}` record requires `requesterId == request.auth.uid` on create, `status == 'pending'` on create, and `participants` bounded to exactly 2 valid user IDs. Only the `recipientId` can transition `status` from `pending` to `accepted` or `declined`.
4. A `rooms/{roomId}` document requires `hostId == request.auth.uid` and `status == 'live'` on create. Once `status == 'ended'`, terminal state locking blocks all further updates (unless `isAdmin()`). Room passwords are never stored in the public room document.
5. `rooms/{roomId}/seats/{seatId}`, `members/{memberId}`, `micRequests/{reqId}`, `bans/{bannedUid}`, and `messages/{messageId}` enforce the Master Gate (`exists(/databases/$(database)/documents/rooms/$(roomId))`). Only room owner, authorized moderators, or admins can lock seats, kick/ban, or delete messages.
6. `giftTransactions/{txId}` and `walletTransactions/{txId}` are immutable append-only ledgers requiring `senderId == request.auth.uid` (or `uid == request.auth.uid`) and server timestamp `request.time`.
7. `notifications/{notifId}` can only be read or marked read (`isRead`) by `recipientUid == request.auth.uid`.
8. `reports/{reportId}` can only be created with `reporterId == request.auth.uid` and `status == 'open'`, and only `isAdmin()` can list all reports or transition report status to `resolved` or `dismissed`.
9. `gameMatches/{matchId}` preserves terminal state locking once `status == 'finished'`.
10. `giftCatalog/{giftId}`, `giftMedia/{mediaId}`, and `giftMedia/{mediaId}/chunks/{chunkId}` can only be created, modified, or deleted by verified administrators (`isAdmin()`), while catalog reads require explicit `enabled`/`totalChunks` resource predicates.

## 2. Dirty Dozen Attack Payloads
1. Shadow Update: `{ uid: "attacker", displayName: "Evil", isAdmin: true, ... }` -> Rejected by `keys().hasOnly(...)`
2. Identity Spoof on Room Create: `{ hostId: "victim_uid", title: "Room", ... }` -> Rejected by `incoming().hostId == request.auth.uid`
3. Unverified Email Write: Request with `email_verified: false` -> Rejected by `isVerifiedUser()`
4. Resource Poisoning ID: Doc ID > 128 chars or containing `../$` -> Rejected by `isValidId()`
5. Unbounded String: Room `title` > 80 chars -> Rejected by `title.size() <= 80`
6. PII Leak: Signed-in non-owner reading `/users/victim/private/info` -> Rejected by `request.auth.uid == userId`
7. Friendship Hijack: Requester self-accepting their own pending friend request -> Rejected by `existing().recipientId == request.auth.uid`
8. Terminal Room Mutation: Updating a room whose `status == 'ended'` -> Rejected by terminal state lock
9. Moderator Escalation: A listener assigning themselves `role: 'moderator'` in `rooms/{roomId}/members/{uid}` -> Rejected by `incoming().role in ['listener', 'speaker']` on self-create and owner-only role elevation
10. Message Impersonation: Creating room message with `senderId != request.auth.uid` -> Rejected by `incoming().senderId == request.auth.uid`
11. Negative Coin Gift: Creating `giftTransactions` with `coinsSpent: -500` -> Rejected by `coinsSpent >= 1`
12. Report Tampering: Non-admin updating `reports/{id}` to `status: 'dismissed'` -> Rejected by `isAdmin()`
