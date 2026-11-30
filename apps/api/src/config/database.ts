import { createPool } from 'mysql2/promise';

export type DatabaseHealth = {
  isAvailable(): Promise<boolean>;
  close(): Promise<void>;
};

export function createDatabaseHealth(databaseUrl: string): DatabaseHealth {
  const pool = createPool({
    uri: databaseUrl,
    connectionLimit: 1,
    waitForConnections: false,
    connectTimeout: 2_000,
  });
  let availabilityCheck: Promise<boolean> | undefined;

  async function checkAvailability() {
    try {
      await pool.query({ sql: 'SELECT 1', timeout: 2_000 });
      return true;
    } catch {
      return false;
    }
  }

  return {
    isAvailable() {
      if (!availabilityCheck) {
        const check = checkAvailability();
        availabilityCheck = check;
        void check.finally(() => {
          if (availabilityCheck === check) {
            availabilityCheck = undefined;
          }
        });
      }

      return availabilityCheck!;
    },
    async close() {
      await pool.end();
    },
  };
}
