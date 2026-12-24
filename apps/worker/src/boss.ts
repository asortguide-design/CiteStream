import { PgBoss } from "pg-boss";

/** pg-boss keeps its own pool, beside the DATABASE_POOL_MAX one jobs use, and would open 10 by default. */
const BOSS_POOL_MAX = 2;

let boss: PgBoss | undefined;

// Built on first use rather than at import so startup env validation runs first.
export function getBoss(): PgBoss {
	boss ??= new PgBoss({
		connectionString: process.env.DATABASE_URL,
		schema: "pgboss",
		max: BOSS_POOL_MAX,
		maintenanceIntervalSeconds: 30,
	});
	return boss;
}
