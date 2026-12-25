import {sqliteTable,text,integer,index,uniqueIndex,primaryKey} from 'drizzle-orm/sqlite-core'

export const visitors=sqliteTable('visitors',{
  id:text().primaryKey(), expires:integer().notNull()
},t=>[index('expiry').on(t.expires)])
export const workspaces=sqliteTable('workspaces',{
  id:text().primaryKey(),visitor:text().notNull().references(()=>visitors.id,{onDelete:'cascade'}),
  slot:text().notNull(),access:text().notNull(),zone:text().notNull(),created:text().notNull(),
  revision:integer().notNull(),body:text().notNull()
},t=>[uniqueIndex('private_slot').on(t.visitor,t.slot)])
export const undo=sqliteTable('undo_history',{
  workspace:text().notNull().references(()=>workspaces.id,{onDelete:'cascade'}),
  revision:integer().notNull(),label:text().notNull(),body:text().notNull()
},t=>[primaryKey({columns:[t.workspace,t.revision]})])
export const limits=sqliteTable('request_limits',{
  bucket:text().primaryKey(),expires:integer().notNull(),hits:integer().notNull()
},t=>[index('window_end').on(t.expires)])
