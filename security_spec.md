# Security Specification — Phichit Hospital Medical Records Portal

## 1. Data Invariants
1. **Identity & Email Verification**: All standard writes and PII reads require an authenticated user with `request.auth.token.email_verified == true`.
2. **Admin RBAC**: Administrative operations (`serverSnapshots`, `admins`, `activityLogs`, `lineLogs`, cross-user reads/updates) require either a trusted record in `/admins/{request.auth.uid}` or the bootstrapped verified owner email (`mrs68itsarapong.kee@kmpht.ac.th` with `email_verified == true`). Self-assignment to `/admins` or privilege escalation on `/members` (`memberStatus: 'active'`) by non-admins is forbidden.
3. **PII Isolation**: Collections containing PII (`/requests`, `/members`) forbid blanket signed-in reads and restrict `get` / `list` to `isAdmin()` or `resource.data.ownerUid == request.auth.uid`.
4. **No Base64 Blobs in Firestore**: `/requests` stores only structured request metadata (no uploaded PDF/image payloads) so documents remain well below 1MB and follow quota efficiency.
5. **Immutable Audit Fields & Server Timestamps**: `createdAt`, `id`, and `ownerUid` cannot change after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
6. **Terminal State Locking**: Once a `/requests/{requestId}` document reaches `status == 'completed'`, non-admins cannot mutate it.
7. **Strict Keys & Bounds**: Every create and update enforces `hasAll` + `hasOnly`, string `.size()` limits, numeric ranges, and `isValidId()` regex (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars) on single-document paths.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: PERMISSION_DENIED)
1. **Unauthenticated Request Read**: `GET /requests/req-seed-1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `GET /requests/req-seed-1` with `auth = { token: { email: 'mrs68itsarapong.kee@kmpht.ac.th', email_verified: false } }` -> `PERMISSION_DENIED`.
3. **Cross-Tenant PII Read**: `GET /requests/req-seed-2` as verified non-admin user `uid-attacker` where `ownerUid != 'uid-attacker'` -> `PERMISSION_DENIED`.
4. **Blanket Collection List Scrape**: `LIST /requests` as non-admin without `where('ownerUid', '==', auth.uid)` -> `PERMISSION_DENIED`.
5. **Self-Assigned Admin Escalation**: `CREATE /admins/uid-attacker` with `{ uid: 'uid-attacker', role: 'super_admin', ... }` as non-admin -> `PERMISSION_DENIED`.
6. **Self-Activation of Member Status**: `CREATE /members/mem-evil` with `{ ..., ownerUid: 'uid-attacker', memberStatus: 'active' }` as non-admin -> `PERMISSION_DENIED`.
7. **Shadow Ghost Field Injection**: `CREATE /requests/req-ghost` adding unknown key `isVerifiedByAdmin: true` -> `PERMISSION_DENIED`.
8. **Client-Spoofed Timestamp**: `CREATE /requests/req-time` with `createdAt: '2020-01-01T00:00:00Z'` (not `request.time`) -> `PERMISSION_DENIED`.
9. **Owner Hijack on Update**: `UPDATE /requests/req-seed-1` modifying `ownerUid` -> `PERMISSION_DENIED`.
10. **Terminal State Bypass**: `UPDATE /requests/req-done` (`status: 'completed'`) changing `deliveryMethod` as non-admin -> `PERMISSION_DENIED`.
11. **Oversized String / Resource Poisoning**: `CREATE /requests/req-huge` with `applicantName` > 200 chars or document ID containing `/../` or > 128 chars -> `PERMISSION_DENIED`.
12. **Public Config Tampering**: `UPDATE /publicConfig/hospital` as verified non-admin user -> `PERMISSION_DENIED`.
