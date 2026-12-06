# Business Empire — Firestore Security Rules Specification

## 1. Data Invariants

1. **Identity & Email Verification**: Standard client writes require an authenticated user (`request.auth != null`) with a verified email (`request.auth.token.email_verified == true`), and document ownership fields (`uid`, `ownerId`, `fromUserId`, `leaderUserId`, `userId`) must equal `request.auth.uid`.
2. **Strict PII Isolation**: Account `email` resides exclusively in `/users/{userId}/private/info`, readable and writable only by `userId == request.auth.uid`. Public/leaderboard collections never contain PII.
3. **Cloud Save Optimistic Concurrency**: `/users/{userId}/saves/empire` requires `revision >= 1` on create and `incoming().revision == existing().revision + 1` on update, preventing stale devices from overwriting newer cloud saves.
4. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, and `createdAt` cannot change after creation; `createdAt` and `updatedAt` must match `request.time`.
5. **Relational Atomicity**: Creating an alliance (`/alliances/{allianceId}`) requires atomically creating the leader's membership doc (`/alliances/{allianceId}/members/{uid}`) in the same batch (`existsAfter(...)`), and joining/leaving atomically adjusts `memberCount` by `+/-1`.
6. **Member-Gated Subcollections**: Only current alliance members (`exists(/databases/$(database)/documents/alliances/$(allianceId)/members/$(request.auth.uid))`) may read or post to `/alliances/{allianceId}/messages/{messageId}`.
7. **Server-Protected Events**: `/events/{eventId}` definitions deny all client writes so reward thresholds and targets cannot be forged from the browser.

## 2. Adversarial "Dirty Dozen" Payloads (Must All Be Rejected with PERMISSION_DENIED)

1. **Unauthenticated Write**: Create `/users/u1` with `request.auth == null`.
2. **Unverified Email Write**: Create `/users/u1/saves/empire` with `request.auth.uid == 'u1'` and `email_verified == false`.
3. **Cross-Owner Save Overwrite**: User `u2` updates `/users/u1/saves/empire` or reads `/users/u1/private/info`.
4. **Shadow Ghost Field Injection**: Create `/users/u1` with valid fields plus extra shadow field `isAdmin: true`.
5. **Stale Cloud Save Revision Replay**: Update `/users/u1/saves/empire` with `revision: 2` when `existing().revision == 3` (or same revision `3`).
6. **Client-Forged Timestamp**: Create `/leaderboardEntries/u1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **ID Poisoning Attack**: Create `/friendRequests/<200-char junk string>` or `/alliances/bad$id!`.
8. **Self-Friend Request**: Create `/friendRequests/fr_self` where `fromUserId == 'u1'` and `toUserId == 'u1'`.
9. **Friend Request Status Shortcut / Sender Accept**: Sender (`fromUserId == 'u1'`) updates `/friendRequests/fr_1` from `'pending'` to `'accepted'`, or recipient reverts `'accepted'` back to `'pending'`.
10. **Orphaned Alliance Creation**: Create `/alliances/ally_1` without an atomic batch write creating `/alliances/ally_1/members/{uid}`.
11. **Non-Member Alliance Chat Injection**: User `u3` (not in `/alliances/ally_1/members/u3`) reads or posts to `/alliances/ally_1/messages/msg_1`.
12. **Client Event Tampering**: Verified user updates `/events/evt_liquidity_sprint` `targetTotal` or creates `/leaderboardEntries/u1` with `netWorth: -500` or string value.
