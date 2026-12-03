import { customType } from 'drizzle-orm/pg-core';

/** A Postgres `bytea` column read and written as a Node `Buffer`; drizzle-orm 0.45 ships no built-in one. */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea'
});
