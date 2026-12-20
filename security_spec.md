# TorqueLedger Security Specification (Phase 0)

## 1. Core Data Invariants
1. **PII Isolation**: User profiles (`/users/{userId}`) contain private `email` addresses and must ONLY be readable and writable by the authenticated owner (`request.auth.uid == userId`). Blanket `list` queries on `/users` are strictly forbidden.
2. **Ownership Integrity**: Every `/vehicles/{vehicleId}` document must have an immutable `ownerId` matching `request.auth.uid` on creation, and cannot be reassigned on update.
3. **Relational Master Gate**: Every `/vehicles/{vehicleId}/records/{recordId}` document must belong to an existing parent `/vehicles/{vehicleId}` owned by `request.auth.uid` (verified via `get()` on create/update/delete), and its `vehicleId` and `ownerId` must match the parent path and authenticated user.
4. **Public Ledger Boundary**: Prospective buyers may read vehicles and maintenance records ONLY when `isPublicLedger == true`, and can never read private user profiles (`/users/{userId}`) or mutate any document.
5. **Verified Identity & Temporal Integrity**: All write operations require `request.auth != null && request.auth.token.email_verified == true`. All `createdAt` and `updatedAt` timestamps must match `request.time`.
6. **Volumetric & Schema Bounds**: Every string has explicit `.size()` bounds, `vin` matches standard 17-char regex `^[A-HJ-NPR-Z0-9]{17}$`, `partsUsed` is strictly bounded to `<= 15` entries, and unknown/shadow fields are rejected via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on User Profile**: Creating `/users/{uid}` with extra field `{ "isAdmin": true }`.
2. **PII Cross-User Read**: Authenticated User B executing `get(/users/{userA})`.
3. **User Collection Scraping**: Authenticated user executing `list(/users)`.
4. **Vehicle Owner Spoofing**: User A creating `/vehicles/veh_spoof` with `{ "ownerId": "userB" }`.
5. **Invalid VIN Poisoning**: Creating `/vehicles/veh_bad` with `{ "vin": "SHORT" }` or illegal characters (`I`, `O`, `Q`).
6. **ID Poisoning**: Creating `/vehicles/../../bad$id` or a 200-char document ID.
7. **Orphaned Maintenance Record**: Creating `/vehicles/nonexistent_veh/records/rec_1` when parent vehicle does not exist.
8. **Cross-Tenant Record Injection**: User B creating `/vehicles/{userA_vehicle}/records/rec_hijack`.
9. **Immutable Ownership Mutation**: Updating `/vehicles/{vehId}` to change `ownerId` or `createdAt`.
10. **Client Timestamp Forgery**: Creating a vehicle or record with a backdated client timestamp instead of `serverTimestamp()` (`request.time`).
11. **Array & Payload Exhaustion**: Creating a record with `partsUsed` having 25 items or `notes` exceeding 1,000 characters.
12. **Private Vehicle Read Leak**: Unauthenticated user or User B reading a vehicle or record where `isPublicLedger == false`.
