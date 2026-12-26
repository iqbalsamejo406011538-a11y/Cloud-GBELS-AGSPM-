import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const schoolCloudSnapshots = pgTable('school_cloud_snapshots', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  schoolName: text('school_name').notNull(),
  semisCode: text('semis_code').notNull().default(''),
  studentCount: integer('student_count').notNull().default(0),
  teacherCount: integer('teacher_count').notNull().default(0),
  snapshotJson: jsonb('snapshot_json').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workspaceLinks = pgTable('workspace_links', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  url: text('url').notNull(),
  category: text('category').notNull().default('custom'),
  description: text('description').notNull().default(''),
  isPinned: boolean('is_pinned').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workspaceActivityLogs = pgTable('workspace_activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  serviceName: text('service_name').notNull(),
  action: text('action').notNull(),
  summary: text('summary').notNull(),
  externalId: text('external_id').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  schoolSnapshots: many(schoolCloudSnapshots),
  workspaceLinks: many(workspaceLinks),
  workspaceActivities: many(workspaceActivityLogs),
}));

export const schoolCloudSnapshotsRelations = relations(schoolCloudSnapshots, ({ one }) => ({
  owner: one(users, {
    fields: [schoolCloudSnapshots.userId],
    references: [users.id],
  }),
}));

export const workspaceLinksRelations = relations(workspaceLinks, ({ one }) => ({
  owner: one(users, {
    fields: [workspaceLinks.userId],
    references: [users.id],
  }),
}));

export const workspaceActivityLogsRelations = relations(workspaceActivityLogs, ({ one }) => ({
  owner: one(users, {
    fields: [workspaceActivityLogs.userId],
    references: [users.id],
  }),
}));
