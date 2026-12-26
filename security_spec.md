# Security Specification — GBELS AGSPM Cloud Firestore Rules

## 1. Data Invariants
1. **Master Gate Invariant**: All school domain records (`/schools/{schoolId}/...`) require `/schools/{schoolId}` to exist. Access is strictly denied if the school document does not exist or if the authenticated user is neither Admin nor an active Staff/Teacher member whose linked `/staff_accounts/{accountId}` document currently has `isActive == true`.
2. **Identity & Privilege Escalation Invariant**:
   - No client user can self-assign `role == 'admin'` on `/users/{uid}`, `/admins/{uid}`, or `/staff_accounts/{accountId}` unless they are already an authenticated, `email_verified == true` Admin (`isAdmin()`).
   - Bootstrapped Admin is strictly gated on `request.auth.token.email_verified == true && request.auth.token.email.lower() == 'iqbalahmedsamejo2540@gmail.com'`.
   - Teacher 1 / Teacher 2 / Teacher 3 accounts must be pre-authorized by Admin in `/staff_accounts/{accountId}` with `isActive: true` and matching verified email before they can claim `/users/{uid}` or read/write any school record.
3. **Instant Revocation Invariant**: Deactivating a teacher in `/staff_accounts/{accountId}` (`isActive: false`) immediately revokes all reads and writes to `/schools/{schoolId}/...` on the next request via live `get()` evaluation.
4. **Tiered Write Protection Invariant**:
   - **Admin** can read, create, update, delete, manage staff accounts, change school settings, issue certificates, and create/restore backups.
   - **Active Teachers** can read shared school data, and can ONLY write to collections explicitly enabled in their `staff_accounts.permissions` map (`canMarkAttendance`, `canEnterMarks`, `canAddEditStudents`, `canGenerateCertificates`, `canUploadArchive`, `canManageOutward`).
   - Teachers CANNOT delete records (unless Admin explicitly grants `canDeleteRecords == true` on non-system collections), CANNOT modify `/schools/{schoolId}/settings/*`, `/schools/{schoolId}/shared_configs/*`, `/staff_accounts/*`, `/admins/*`, or `/schools/{schoolId}/backups/*`, and CANNOT create/delete users.
5. **PII Isolation Invariant**: `/users/{userId}` and `/staff_accounts/{accountId}` (containing emails, CNICs, phone numbers) are never readable via blanket `isSignedIn()` queries. Users can only `get` their own `/users/{uid}` doc or query their own matching verified email in `/staff_accounts`; Admin has full directory access.
6. **Temporal & Schema Integrity Invariant**:
   - Every create validates required keys (`hasAll`), strict key allowlist (`hasOnly`), string length bounds (`.size() <= MAX`), valid ID regex (`^[a-zA-Z0-9_\-]+$`), and server timestamp `createdAt == request.time && updatedAt == request.time`.
   - Every update validates full entity blueprint (`isValid[Entity]()`), immutable `id`/`createdAt`, `updatedAt == request.time`, and `affectedKeys().hasOnly(...)`.
7. **Deletion Tombstone Parity Invariant**: `/schools/{schoolId}/tombstones/{tombstoneId}` records synchronized deletions so offline devices do not resurrect deleted records. Creating/updating a tombstone requires the exact same delete permission (`isAdmin()` or `canDeleteProtected()`) as the target `collectionName`, plus strict schema validation and server timestamps.

## 2. "Dirty Dozen" Attack Payloads (Expected Result: `PERMISSION_DENIED`)
1. **Unauthenticated Student Read**: Anonymous client calls `getDocs(/schools/main/students)` -> `PERMISSION_DENIED`.
2. **Unlisted / Unauthorized Google User Read**: Signed-in Gmail user not in `/admins` and not in `/staff_accounts` calls `getDoc(/schools/main/students/stu-1)` -> `PERMISSION_DENIED`.
3. **Email Spoofing Attack**: Token with `email: 'iqbalahmedsamejo2540@gmail.com'` and `email_verified: false` attempts read/write -> `PERMISSION_DENIED`.
4. **Privilege Escalation (Self-Admin Signup)**: Teacher 1 creates `/users/{teacher1Uid}` with `role: 'admin'` or `/admins/{teacher1Uid}` -> `PERMISSION_DENIED`.
5. **PII Blanket Scraping**: Teacher 1 calls `getDocs(/users)` or `getDocs(/staff_accounts)` without matching own email -> `PERMISSION_DENIED`.
6. **Teacher Deleting Student Record**: Active Teacher 1 (with `canDeleteRecords: false`) calls `deleteDoc(/schools/main/students/stu-1)` -> `PERMISSION_DENIED`.
7. **Teacher Overwriting School Settings**: Active Teacher 1 writes to `/schools/main/settings/institutional` -> `PERMISSION_DENIED`.
8. **Deactivated Teacher Access**: Admin sets `staff_accounts/slot-teacher-2.isActive = false`; Teacher 2 attempts `setDoc(/schools/main/attendance/att-1, ...)` -> `PERMISSION_DENIED`.
9. **Unauthorized Certificate Forgery**: Teacher 2 (with `canGenerateCertificates: false`) creates `/schools/main/certificates/cert-99` -> `PERMISSION_DENIED`.
10. **Shadow / Ghost Field Injection**: User includes `{ ..., isVerifiedAdmin: true }` on `/schools/main/students/stu-1` -> `PERMISSION_DENIED` (`hasOnly` rejects ghost key).
11. **ID Poisoning / Value Poisoning**: User attempts `setDoc(/schools/main/students/<200-char-bad-id$!>, ...)` or 2MB string in `name` -> `PERMISSION_DENIED`.
12. **Client-Forged Timestamp / Immutable Field Tamper**: User attempts to set `createdAt` to past timestamp or change `createdAt`/`id` on update -> `PERMISSION_DENIED`.
