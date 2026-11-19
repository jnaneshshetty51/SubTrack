import type { DatabaseConnection } from './database';

export interface Migration {
  version: number;
  name: string;
  up: (db: DatabaseConnection) => Promise<void>;
}

export const LATEST_SCHEMA_VERSION = 4;

/**
 * Ordered, non-destructive database migrations.
 * Never drops existing user tables during upgrades.
 */
export const MIGRATIONS: ReadonlyArray<Migration> = [
  {
    version: 1,
    name: '001_initial_subscriptions_and_notification_jobs',
    up: async (db: DatabaseConnection): Promise<void> => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS subscriptions (
          id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
          name TEXT NOT NULL CHECK (length(trim(name)) > 0),
          amount_minor INTEGER NOT NULL CHECK (typeof(amount_minor) = 'integer' AND amount_minor > 0),
          currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR')),
          category TEXT NOT NULL CHECK (category IN (
            'entertainment',
            'music',
            'productivity',
            'cloud_storage',
            'education',
            'fitness',
            'shopping',
            'utilities',
            'other'
          )),
          billing_interval INTEGER NOT NULL DEFAULT 1 CHECK (typeof(billing_interval) = 'integer' AND billing_interval > 0),
          billing_unit TEXT NOT NULL CHECK (billing_unit IN ('week', 'month', 'year')),
          next_renewal_date TEXT NOT NULL CHECK (
            length(next_renewal_date) = 10 AND
            next_renewal_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
          ),
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
          reminder_days INTEGER NOT NULL DEFAULT 3 CHECK (typeof(reminder_days) = 'integer' AND reminder_days >= 0),
          cancellation_notes TEXT,
          cancellation_url TEXT,
          created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0),
          updated_at TEXT NOT NULL CHECK (length(trim(updated_at)) > 0)
        );

        CREATE INDEX IF NOT EXISTS idx_subscriptions_status_next_renewal_date
          ON subscriptions (status, next_renewal_date);

        CREATE TABLE IF NOT EXISTS notification_jobs (
          id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
          subscription_id TEXT NOT NULL,
          occurrence_date TEXT NOT NULL CHECK (
            length(occurrence_date) = 10 AND
            occurrence_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
          ),
          notification_id TEXT NOT NULL CHECK (length(trim(notification_id)) > 0),
          scheduled_at TEXT NOT NULL CHECK (length(trim(scheduled_at)) > 0),
          FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE,
          UNIQUE (subscription_id, occurrence_date)
        );

        CREATE INDEX IF NOT EXISTS idx_notification_jobs_subscription_id
          ON notification_jobs (subscription_id);
      `);
    },
  },
  {
    version: 2,
    name: '002_add_billing_anchor_date',
    up: async (db: DatabaseConnection): Promise<void> => {
      const columns = await db.getAllAsync<{ name: string }>(
        'PRAGMA table_info(subscriptions);'
      );
      const hasAnchorColumn = columns.some(
        (col) => col.name === 'billing_anchor_date'
      );

      if (!hasAnchorColumn) {
        await db.execAsync(
          'ALTER TABLE subscriptions ADD COLUMN billing_anchor_date TEXT;'
        );
      }

      await db.execAsync(`
        UPDATE subscriptions
        SET billing_anchor_date = next_renewal_date
        WHERE billing_anchor_date IS NULL OR length(trim(billing_anchor_date)) = 0;
      `);
    },
  },
  {
    version: 3,
    name: '003_add_notification_settings_and_cancellation_queue',
    up: async (db: DatabaseConnection): Promise<void> => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS notification_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          reminders_enabled INTEGER NOT NULL DEFAULT 1 CHECK (reminders_enabled IN (0, 1)),
          default_reminder_days INTEGER NOT NULL DEFAULT 3 CHECK (default_reminder_days >= 0),
          notification_hour INTEGER NOT NULL DEFAULT 9 CHECK (notification_hour >= 0 AND notification_hour <= 23),
          notification_minute INTEGER NOT NULL DEFAULT 0 CHECK (notification_minute >= 0 AND notification_minute <= 59),
          permission_prompted INTEGER NOT NULL DEFAULT 0 CHECK (permission_prompted IN (0, 1)),
          updated_at TEXT NOT NULL
        );

        INSERT OR IGNORE INTO notification_settings (
          id,
          reminders_enabled,
          default_reminder_days,
          notification_hour,
          notification_minute,
          permission_prompted,
          updated_at
        ) VALUES (1, 1, 3, 9, 0, 0, '2026-11-18T00:00:00.000Z');

        CREATE TABLE IF NOT EXISTS pending_notification_cancellations (
          notification_id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(notification_id)) > 0),
          subscription_id TEXT,
          created_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 4,
    name: '004_add_app_preferences',
    up: async (db: DatabaseConnection): Promise<void> => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS app_preferences (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          theme_preference TEXT NOT NULL DEFAULT 'system' CHECK (theme_preference IN ('system', 'light', 'dark')),
          monthly_budget_minor INTEGER CHECK (monthly_budget_minor IS NULL OR (typeof(monthly_budget_minor) = 'integer' AND monthly_budget_minor > 0)),
          updated_at TEXT NOT NULL
        );

        INSERT OR IGNORE INTO app_preferences (
          id,
          theme_preference,
          monthly_budget_minor,
          updated_at
        ) VALUES (1, 'system', NULL, '2026-11-19T00:00:00.000Z');
      `);
    },
  },
];

/**
 * Reads the current `PRAGMA user_version` from SQLite.
 */
export async function getDatabaseSchemaVersion(db: DatabaseConnection): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  return row && typeof row.user_version === 'number' ? row.user_version : 0;
}

/**
 * Runs all pending migrations inside transactions and updates `PRAGMA user_version`
 * only after each migration succeeds. Idempotent and safe to call repeatedly.
 */
export async function runMigrations(
  db: DatabaseConnection,
  migrations: ReadonlyArray<Migration> = MIGRATIONS
): Promise<number> {
  await db.execAsync('PRAGMA foreign_keys = ON;');

  let currentVersion = await getDatabaseSchemaVersion(db);
  const sortedMigrations = [...migrations].sort((a, b) => a.version - b.version);

  for (const migration of sortedMigrations) {
    if (migration.version <= currentVersion) {
      continue;
    }

    await db.withTransactionAsync(async () => {
      await migration.up(db);
      if (!Number.isSafeInteger(migration.version) || migration.version < 0) {
        throw new Error(`Invalid migration version: ${String(migration.version)}`);
      }
      await db.execAsync(`PRAGMA user_version = ${migration.version};`);
    });

    currentVersion = await getDatabaseSchemaVersion(db);
  }

  return currentVersion;
}
