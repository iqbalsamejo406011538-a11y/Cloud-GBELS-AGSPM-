import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  schoolCloudSnapshots,
  users,
  workspaceActivityLogs,
  workspaceLinks,
} from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to sync account record. Please try again later.', { cause: error });
  }
}

export async function saveSchoolSnapshotForUid(params: {
  uid: string;
  email: string;
  displayName?: string;
  schoolName: string;
  semisCode: string;
  studentCount: number;
  teacherCount: number;
  snapshotJson: Record<string, unknown>;
}) {
  try {
    const user = await getOrCreateUser(params.uid, params.email, params.displayName || '');
    const inserted = await db
      .insert(schoolCloudSnapshots)
      .values({
        userId: user.id,
        schoolName: params.schoolName,
        semisCode: params.semisCode,
        studentCount: params.studentCount,
        teacherCount: params.teacherCount,
        snapshotJson: params.snapshotJson,
      })
      .returning({
        id: schoolCloudSnapshots.id,
        schoolName: schoolCloudSnapshots.schoolName,
        semisCode: schoolCloudSnapshots.semisCode,
        studentCount: schoolCloudSnapshots.studentCount,
        teacherCount: schoolCloudSnapshots.teacherCount,
        createdAt: schoolCloudSnapshots.createdAt,
        updatedAt: schoolCloudSnapshots.updatedAt,
      });
    return inserted[0];
  } catch (error) {
    console.error('Failed to save school snapshot:', error);
    throw new Error('Unable to save school backup right now. Please try again later.', {
      cause: error,
    });
  }
}

export async function listSchoolSnapshotsForUid(uid: string) {
  try {
    return await db
      .select({
        id: schoolCloudSnapshots.id,
        schoolName: schoolCloudSnapshots.schoolName,
        semisCode: schoolCloudSnapshots.semisCode,
        studentCount: schoolCloudSnapshots.studentCount,
        teacherCount: schoolCloudSnapshots.teacherCount,
        createdAt: schoolCloudSnapshots.createdAt,
        updatedAt: schoolCloudSnapshots.updatedAt,
      })
      .from(schoolCloudSnapshots)
      .innerJoin(users, eq(schoolCloudSnapshots.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(schoolCloudSnapshots.createdAt))
      .limit(10);
  } catch (error) {
    console.error('Failed to list school snapshots:', error);
    throw new Error('Unable to load school backups right now.', { cause: error });
  }
}

export async function getSchoolSnapshotByIdForUid(uid: string, snapshotId: number) {
  try {
    const rows = await db
      .select({
        id: schoolCloudSnapshots.id,
        schoolName: schoolCloudSnapshots.schoolName,
        semisCode: schoolCloudSnapshots.semisCode,
        studentCount: schoolCloudSnapshots.studentCount,
        teacherCount: schoolCloudSnapshots.teacherCount,
        snapshotJson: schoolCloudSnapshots.snapshotJson,
        createdAt: schoolCloudSnapshots.createdAt,
      })
      .from(schoolCloudSnapshots)
      .innerJoin(users, eq(schoolCloudSnapshots.userId, users.id))
      .where(and(eq(users.uid, uid), eq(schoolCloudSnapshots.id, snapshotId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to get school snapshot:', error);
    throw new Error('Unable to load selected backup right now.', { cause: error });
  }
}

export async function listWorkspaceLinksForUid(uid: string) {
  try {
    return await db
      .select({
        id: workspaceLinks.id,
        title: workspaceLinks.title,
        url: workspaceLinks.url,
        category: workspaceLinks.category,
        description: workspaceLinks.description,
        isPinned: workspaceLinks.isPinned,
        createdAt: workspaceLinks.createdAt,
      })
      .from(workspaceLinks)
      .innerJoin(users, eq(workspaceLinks.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(workspaceLinks.createdAt));
  } catch (error) {
    console.error('Failed to list workspace links:', error);
    throw new Error('Unable to load saved links right now.', { cause: error });
  }
}

export async function createWorkspaceLinkForUid(params: {
  uid: string;
  email: string;
  displayName?: string;
  title: string;
  url: string;
  category: string;
  description: string;
  isPinned: boolean;
}) {
  try {
    const user = await getOrCreateUser(params.uid, params.email, params.displayName || '');
    const rows = await db
      .insert(workspaceLinks)
      .values({
        userId: user.id,
        title: params.title,
        url: params.url,
        category: params.category,
        description: params.description,
        isPinned: params.isPinned,
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed to save workspace link:', error);
    throw new Error('Unable to save link right now.', { cause: error });
  }
}

export async function deleteWorkspaceLinkForUid(uid: string, linkId: number) {
  try {
    const rows = await db
      .select({ id: workspaceLinks.id })
      .from(workspaceLinks)
      .innerJoin(users, eq(workspaceLinks.userId, users.id))
      .where(and(eq(users.uid, uid), eq(workspaceLinks.id, linkId)))
      .limit(1);
    if (!rows[0]) return false;
    await db.delete(workspaceLinks).where(eq(workspaceLinks.id, linkId));
    return true;
  } catch (error) {
    console.error('Failed to delete workspace link:', error);
    throw new Error('Unable to remove link right now.', { cause: error });
  }
}

export async function recordWorkspaceActivityForUid(params: {
  uid: string;
  email: string;
  displayName?: string;
  serviceName: string;
  action: string;
  summary: string;
  externalId?: string;
}) {
  try {
    const user = await getOrCreateUser(params.uid, params.email, params.displayName || '');
    const rows = await db
      .insert(workspaceActivityLogs)
      .values({
        userId: user.id,
        serviceName: params.serviceName,
        action: params.action,
        summary: params.summary,
        externalId: params.externalId || '',
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed to log workspace activity:', error);
    throw new Error('Unable to save activity entry right now.', { cause: error });
  }
}

export async function listWorkspaceActivityForUid(uid: string) {
  try {
    return await db
      .select({
        id: workspaceActivityLogs.id,
        serviceName: workspaceActivityLogs.serviceName,
        action: workspaceActivityLogs.action,
        summary: workspaceActivityLogs.summary,
        externalId: workspaceActivityLogs.externalId,
        createdAt: workspaceActivityLogs.createdAt,
      })
      .from(workspaceActivityLogs)
      .innerJoin(users, eq(workspaceActivityLogs.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(workspaceActivityLogs.createdAt))
      .limit(20);
  } catch (error) {
    console.error('Failed to list workspace activity:', error);
    throw new Error('Unable to load activity log right now.', { cause: error });
  }
}
