# SlateFrame Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants

1. **PII Isolation**: `users/{userId}` contains `email` and may ONLY be read or written by `request.auth.uid == userId`. Collection listing (`list`) is strictly denied.
2. **Master Gate Membership**: Every subcollection document under `storyboards/{boardId}` (`frames` and `collaborators`) MUST check the parent `storyboards/{boardId}` document via `get()`. Removing a user from `storyboards/{boardId}.memberIds` immediately revokes all access to frames and collaborators.
3. **Strict Ownership & Tiered Updates**: Only the storyboard `ownerId` can edit board metadata, rotate/revoke `shareCode`, remove other collaborators, lock the board (`status: 'completed'`), or delete the board. Non-owner collaborators (`editor`) can only edit frames, update `frameCount`, join via a valid active invite code, or remove themselves from `memberIds`.
4. **Terminal State Locking**: Once `storyboards/{boardId}.status == 'completed'`, ALL subsequent updates to the storyboard and ALL creates/updates/deletes on its `frames` subcollection are permanently rejected.
5. **Atomicity Guarantee**:
   - Creating a storyboard MUST atomically create the owner's `collaborators/{ownerId}` record (`existsAfter`).
   - Joining a storyboard via invite code MUST atomically add `request.auth.uid` to `memberIds` AND create `collaborators/{uid}` with `role == 'editor'` (`existsAfter`).
6. **Non-Enumerable Invites**: `invites/{inviteCode}` permits `get` by authenticated users who already know the exact 6–12 character uppercase alphanumeric code, and strictly forbids `list`. Joining a storyboard requires matching `existing().shareCode` AND verifying the invite exists in `invites/{code}`.
7. **Temporal & Volumetric Integrity**: Every `createdAt` (on create) and `updatedAt` (on create/update) MUST equal `request.time`. All IDs match `^[a-zA-Z0-9_\-]+$` (max 128 chars), every string enforces `.size()`, `memberIds` is bounded to `1..10`, and `strokes` is bounded to `0..120`.
8. **Verified Email Mandate**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Board Create**: User A attempts to create `storyboards/board_1` with `ownerId: "user_B"` and `memberIds: ["user_B"]`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection (Ghost Field)**: Owner creates or updates `storyboards/board_1` adding an undeclared key `isAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a frame in `storyboards/board_1/frames/frame_1`. Expected: `PERMISSION_DENIED`.
4. **PII Cross-User Read**: User B attempts `get` on `/users/user_A`. Expected: `PERMISSION_DENIED`.
5. **Invite Enumeration (List Scraping)**: User B executes `list` on `/invites`. Expected: `PERMISSION_DENIED`.
6. **Unauthorized Board Join (Missing/Wrong Share Code)**: User B knows `board_1` ID and attempts to add themselves to `memberIds` using `lastJoinCode: "FAKECODE"` that does not match `existing().shareCode`. Expected: `PERMISSION_DENIED`.
7. **Privilege Escalation on Join**: User B joins via valid invite code but sets `role: "owner"` in `storyboards/board_1/collaborators/user_B`. Expected: `PERMISSION_DENIED`.
8. **Orphaned Board Creation (Missing Atomic Collaborator)**: User A creates `storyboards/board_2` without atomically creating `storyboards/board_2/collaborators/user_A`. Expected: `PERMISSION_DENIED`.
9. **Terminal State Violation**: Owner or editor attempts to update `title` or create a new frame on a storyboard whose `status` is already `'completed'`. Expected: `PERMISSION_DENIED`.
10. **Editor Metadata Hijack (Tier Violation)**: Collaborator (non-owner) attempts to change `title`, `ownerId`, or `shareCode` on `storyboards/board_1`. Expected: `PERMISSION_DENIED`.
11. **Value & Size Poisoning**: Member attempts to update `storyboards/board_1/frames/frame_1` with a 2,500-character `actionDescription` (exceeds 1200 max) or 150 strokes (exceeds 120 max) or invalid ID path `../../evil`. Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Member attempts to create a frame with `createdAt` set to a past client timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
