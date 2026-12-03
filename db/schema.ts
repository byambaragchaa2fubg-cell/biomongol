import { pgTable, text, jsonb, bigint, primaryKey, index } from "drizzle-orm/pg-core";

// Login accounts. Passwords and recovery keys are stored only as hashes and never leave the server.
export const appUsers = pgTable("app_users", {
  id: text().primaryKey(),
  username: text().notNull().unique(), // stored lower-cased
  role: text().notNull(), // 'teacher' | 'student'
  passwordHash: text("password_hash").notNull(),
  secretHash: text("secret_hash").notNull(),
  profile: jsonb().notNull().$type<Record<string, unknown>>(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => appUsers.id, { onDelete: "cascade" }),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
});

// Every other collection (lessons, videos, labs3d, exams, worklogs, results, trash).
// owner_id is set for student-owned records (exam results) so they can be scoped to that student.
export const records = pgTable(
  "records",
  {
    collection: text().notNull(),
    id: text().notNull(),
    ownerId: text("owner_id"),
    data: jsonb().notNull().$type<Record<string, unknown>>(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.collection, t.id] }), index("records_owner_idx").on(t.collection, t.ownerId)],
);
