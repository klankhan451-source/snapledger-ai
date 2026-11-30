# SnapLedger AI Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`receipts`, `vendorRules`, `mileage`) is readable and writable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate Integrity**: No `receipts`, `vendorRules`, or `mileage` document may be created unless `/users/{userId}` already exists.
3. **Immutable Identity & Creation Time**: `uid`/`userId` and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **Strict Schema & Bounds**: Every string has bounded `.size()`, numeric ranges are validated (`businessUsePercent` in `[0, 100]`, `total >= 0`, `miles > 0`), `lowConfidenceFields` is strictly bounded (`<= 12` strings), and shadow/ghost keys are rejected via `hasAll` + `hasOnly` and `affectedKeys().hasOnly(...)`.
5. **Path Hardening**: All `{userId}`, `{receiptId}`, `{ruleId}`, `{tripId}` document IDs must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` chars.
6. **Verified Email**: Write operations require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write** on `/users/u1/receipts/r1` without `request.auth`.
2. **Unverified email write** where `request.auth.token.email_verified == false`.
3. **Cross-tenant read/write** where `request.auth.uid == 'u2'` attempts to read or write `/users/u1/receipts/r1`.
4. **Identity spoofing in payload** where `request.auth.uid == 'u1'` creates `/users/u1/receipts/r1` with `userId: 'u2'`.
5. **Shadow / Ghost field injection** on create (e.g. adding `isPro: true` or `scanCredits: 999` to `/users/u1`).
6. **Shadow Update bypass** on `/users/u1/receipts/r1` attempting to mutate `userId` or `createdAt` or add an unlisted field.
7. **Orphaned subcollection write** creating `/users/u1/receipts/r1` before `/users/u1` exists.
8. **ID Poisoning** using a 200-char or slash/dot-containing `receiptId` like `../../other`.
9. **Client-forged timestamp** setting `createdAt` or `updatedAt` to a past/future client timestamp instead of `request.time`.
10. **Out-of-bounds businessUsePercent** (e.g. `150` or `-10`) or negative `total` (`-50`).
11. **Unbounded array poisoning** in `lowConfidenceFields` with `> 12` entries or non-string first element.
12. **PII / Collection scraping** attempting a `list` query across another user's subcollection or unauthenticated `list` on `/users`.
