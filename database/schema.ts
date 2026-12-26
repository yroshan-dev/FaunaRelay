import { sqliteTable, text, integer, index, uniqueIndex, primaryKey } from 'drizzle-orm/sqlite-core'

export const visitors = sqliteTable(
  'visitors',
  {
    id: text().primaryKey(),
    expires: integer().notNull(),
  },
  (t) => [index('expiry').on(t.expires)]
)
export const workspaces = sqliteTable(
  'workspaces',
  {
    id: text().primaryKey(),
    visitor: text()
      .notNull()
      .references(() => visitors.id, { onDelete: 'cascade' }),
    slot: text().notNull(),
    access: text().notNull(),
    zone: text().notNull(),
    created: text().notNull(),
    revision: integer().notNull(),
    body: text().notNull(),
  },
  (t) => [uniqueIndex('private_slot').on(t.visitor, t.slot)]
)
export const undo = sqliteTable(
  'undo_history',
  {
    workspace: text()
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    revision: integer().notNull(),
    label: text().notNull(),
    body: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspace, t.revision] })]
)
export const limits = sqliteTable(
  'request_limits',
  {
    bucket: text().primaryKey(),
    expires: integer().notNull(),
    hits: integer().notNull(),
  },
  (t) => [index('window_end').on(t.expires)]
)
// The workspace creator stays in workspaces.visitor. This table lists only
// people who joined by invite, so a rollback to the private version is safe.
export const members = sqliteTable(
  'members',
  {
    workspace: text()
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    visitor: text()
      .notNull()
      .references(() => visitors.id, { onDelete: 'cascade' }),
    caregiver: text().notNull(),
    joined: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workspace, t.visitor] }),
    uniqueIndex('one_seat').on(t.workspace, t.caregiver),
    index('member_visitor').on(t.visitor),
  ]
)
// When each person in a shared workspace last had it open. Written at most once a minute.
export const presence = sqliteTable(
  'presence',
  {
    workspace: text()
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    caregiver: text().notNull(),
    seen: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspace, t.caregiver] })]
)
// Only a hash of the invite token is stored. One live link per workspace.
export const invites = sqliteTable(
  'invites',
  {
    token: text().primaryKey(),
    workspace: text()
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    nonce: text().notNull(),
    created: integer().notNull(),
  },
  (t) => [uniqueIndex('one_invite').on(t.workspace)]
)
