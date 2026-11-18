import type { SQLiteDatabase } from 'expo-sqlite';
import { LATEST_SCHEMA_VERSION, runMigrations } from './migrations';

export type SQLitePrimitive = string | number | null;

export interface SQLiteRunResultInfo {
  changes: number;
  lastInsertRowId: number;
}

export interface DatabaseConnection {
  execAsync(sql: string): Promise<void>;
  runAsync(
    sql: string,
    params?: ReadonlyArray<SQLitePrimitive>
  ): Promise<SQLiteRunResultInfo>;
  getFirstAsync<T>(
    sql: string,
    params?: ReadonlyArray<SQLitePrimitive>
  ): Promise<T | null>;
  getAllAsync<T>(
    sql: string,
    params?: ReadonlyArray<SQLitePrimitive>
  ): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  closeAsync(): Promise<void>;
}

export const DATABASE_CONFIG = {
  dbName: 'subtrack.db',
  schemaVersion: LATEST_SCHEMA_VERSION,
  tables: {
    subscriptions: 'subscriptions',
    notificationJobs: 'notification_jobs',
    notificationSettings: 'notification_settings',
    pendingNotificationCancellations: 'pending_notification_cancellations',
  },
} as const;

export class DatabaseInitializationError extends Error {
  public readonly causeError?: unknown;

  constructor(message: string, causeError?: unknown) {
    super(message);
    this.name = 'DatabaseInitializationError';
    this.causeError = causeError;
  }
}

/**
 * Wraps an `expo-sqlite` SQLiteDatabase instance in the standard DatabaseConnection interface.
 */
export function createExpoSQLiteConnection(db: SQLiteDatabase): DatabaseConnection {
  let inTransaction = false;

  return {
    async execAsync(sql: string): Promise<void> {
      await db.execAsync(sql);
    },
    async runAsync(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<SQLiteRunResultInfo> {
      const result = await db.runAsync(sql, [...params]);
      return {
        changes: result.changes,
        lastInsertRowId: result.lastInsertRowId,
      };
    },
    async getFirstAsync<T>(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<T | null> {
      return db.getFirstAsync<T>(sql, [...params]);
    },
    async getAllAsync<T>(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<T[]> {
      return db.getAllAsync<T>(sql, [...params]);
    },
    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      if (inTransaction) {
        await db.execAsync('SAVEPOINT subtrack_nested_tx;');
        try {
          await task();
          await db.execAsync('RELEASE SAVEPOINT subtrack_nested_tx;');
        } catch (err) {
          await db.execAsync('ROLLBACK TO SAVEPOINT subtrack_nested_tx;');
          await db.execAsync('RELEASE SAVEPOINT subtrack_nested_tx;');
          throw err;
        }
        return;
      }

      inTransaction = true;
      try {
        await db.withTransactionAsync(task);
      } finally {
        inTransaction = false;
      }
    },
    async closeAsync(): Promise<void> {
      await db.closeAsync();
    },
  };
}

type ConnectionFactory = () => Promise<DatabaseConnection>;

const defaultExpoConnectionFactory: ConnectionFactory = async () => {
  const ExpoSQLite = await import('expo-sqlite');
  const rawDb = await ExpoSQLite.openDatabaseAsync(DATABASE_CONFIG.dbName);
  return createExpoSQLiteConnection(rawDb);
};

let activeConnectionFactory: ConnectionFactory = defaultExpoConnectionFactory;
let activeConnection: DatabaseConnection | null = null;
let initializationPromise: Promise<DatabaseConnection> | null = null;

/**
 * Configures a custom database connection factory (used by automated integration tests).
 * Resets any cached connection state so subsequent calls use the new factory.
 */
export function setDatabaseConnectionFactory(
  factory: ConnectionFactory | null
): void {
  activeConnectionFactory = factory ?? defaultExpoConnectionFactory;
  activeConnection = null;
  initializationPromise = null;
}

/**
 * Idempotently opens the SQLite database, enables foreign keys, and executes pending migrations.
 * Safe against concurrent calls; always resolves to the initialized connection.
 */
export async function initializeDatabase(): Promise<DatabaseConnection> {
  if (activeConnection) {
    return activeConnection;
  }

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    try {
      const connection = await activeConnectionFactory();
      await connection.execAsync('PRAGMA foreign_keys = ON;');
      await runMigrations(connection);
      activeConnection = connection;
      return connection;
    } catch (error) {
      activeConnection = null;
      initializationPromise = null;
      const message =
        error instanceof Error
          ? `Failed to initialize SQLite database: ${error.message}`
          : 'Failed to initialize SQLite database';
      throw new DatabaseInitializationError(message, error);
    }
  })();

  return initializationPromise;
}

/**
 * Returns the initialized database connection, initializing it first if needed.
 */
export async function getDatabase(): Promise<DatabaseConnection> {
  return initializeDatabase();
}

/**
 * Closes the active database connection and clears cached state.
 */
export async function closeDatabase(): Promise<void> {
  const current = activeConnection;
  activeConnection = null;
  initializationPromise = null;
  if (current) {
    await current.closeAsync();
  }
}
