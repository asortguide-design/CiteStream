import { sql } from "drizzle-orm";
import {
	type AnyPgColumn,
	bigint,
	boolean,
	check,
	date,
	doublePrecision,
	index,
	integer,
	json,
	jsonb,
	numeric,
	pgEnum,
	pgTable,
	primaryKey,
	smallint,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";
import type { RunMentionAssessments } from "../mentions";
import { organization, user } from "./schema-auth";

// Re-exported so `import * as schema` sees the auth tables. That file is
// generated: run `pnpm run generate:auth-schema` to refresh it.
export * from "./schema-auth";

export const reportStatusEnum = pgEnum("report_status", ["pending", "processing", "completed", "failed"]);

export const brands = pgTable(
	"brands",
	{
		id: text("id").primaryKey().notNull(),
		name: text("name").notNull(),
		slug: text("slug"),
		website: text("website").notNull(),
		additionalDomains: text("additional_domains").array().notNull().default([]),
		aliases: text("aliases").array().notNull().default([]),
		enabled: boolean("enabled").default(true).notNull(),
		onboarded: boolean("onboarded").default(false).notNull(),
		delayOverrideHours: integer("delay_override_hours"),
		enabledModels: text("enabled_models").array(),
		country: text("country").notNull().default("US"),
		language: text("language").notNull().default("en"),
		/**
		 * Analysis name -> the stamp this brand's run history was last reprocessed to.
		 * Null for brands that predate stamping until the worker adopts today's stamps.
		 */
		analysisVersions: jsonb("analysis_versions").$type<Record<string, string>>().default({}),
		// The tenancy scope. Brand and organization ids are independent, so billing
		// and entitlement joins must use this key.
		organizationId: text("organization_id")
			.references(() => organization.id)
			.notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => ({
		organizationIdIdx: index("brands_organization_id_idx").on(table.organizationId),
		// Postgres treats nulls as distinct here, which is what lets every
		// un-slugged brand in an organization coexist. NULLS NOT DISTINCT would
		// allow only one.
		organizationSlugIdx: uniqueIndex("brands_organization_id_slug_idx").on(table.organizationId, table.slug),
	}),
).enableRLS();

export const prompts = pgTable(
	"prompts",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		value: text("value").notNull(),
		parentId: uuid("parent_id").references((): AnyPgColumn => prompts.id, { onDelete: "set null" }),
		country: text("country"),
		/** Free text, within `country`; null asks from the whole country. */
		city: text("city"),
		language: text("language"),
		enabled: boolean("enabled").default(true).notNull(),
		/** Tracked grounded, one org premium slot per entry. */
		premiumModels: text("premium_models").array().notNull().default([]),
		tags: text("tags").array().notNull().default([]),
		systemTags: text("system_tags").array().notNull().default([]),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => ({
		brandIdIdx: index("prompts_brand_id_idx").on(table.brandId),
		brandIdEnabledIdx: index("prompts_brand_id_enabled_idx").on(table.brandId, table.enabled),
		parentIdIdx: index("prompts_parent_id_idx").on(table.parentId),
	}),
).enableRLS();

export const competitors = pgTable(
	"competitors",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		name: text("name").notNull(),
		domains: text("domains").array().notNull().default([]),
		aliases: text("aliases").array().notNull().default([]),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [index("competitors_brand_id_idx").on(table.brandId)],
).enableRLS();

/**
 * Append-only: what was asked and what the provider returned, never rewritten (a
 * trigger rejects updates). Everything derived from it lives in `run_extractions`,
 * `run_mentions` and `citations`, which can be thrown away and re-derived.
 */
export const promptRuns = pgTable(
	"prompt_runs",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		promptId: uuid("prompt_id")
			.references(() => prompts.id)
			.notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		model: text("model").notNull(),
		provider: text("provider"),
		version: text("version").notNull(),
		webSearchEnabled: boolean("web_search_enabled").notNull(),
		/**
		 * The prompt's country as the provider was told it: null where it wasn't,
		 * so a run never claims a country it wasn't asked from.
		 */
		country: text("country"),
		/** The same promise as `country`: null unless the provider was told it. */
		city: text("city"),
		rawOutput: json("raw_output").notNull(),
		/**
		 * The searches the provider reported running. Kept with the raw response
		 * because nothing can re-derive it from `raw_output` yet.
		 */
		webQueries: text("web_queries").array().notNull().default([]),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => ({
		promptIdCreatedAtIdx: index("prompt_runs_prompt_id_created_at_idx").on(table.promptId, table.createdAt),
		createdAtIdx: index("prompt_runs_created_at_idx").on(table.createdAt),
	}),
).enableRLS();

/**
 * What a run's answer says, derived from `raw_output` and replaced wholesale when
 * the extractor changes (with the run's `citations`). One row per run.
 */
export const runExtractions = pgTable("run_extractions", {
	runId: uuid("run_id")
		.primaryKey()
		.references(() => promptRuns.id, { onDelete: "cascade" }),
	/** Null when the answer had no text, or the run predates stored text. */
	textContent: text("text_content"),
	/** The `extraction` stamp it was derived with; null for runs that predate stamping. */
	stamp: text("stamp"),
}).enableRLS();

/** Which tracked brands a run's answer mentions, under the brand config in `stamp`. One row per run. */
export const runMentions = pgTable("run_mentions", {
	runId: uuid("run_id")
		.primaryKey()
		.references(() => promptRuns.id, { onDelete: "cascade" }),
	brandMentioned: boolean("brand_mentioned").notNull(),
	competitorsMentioned: text("competitors_mentioned").array().notNull().default([]),
	/** The mention judge's assessments behind the columns above; null for mentions matched by name, before the judge. */
	assessments: jsonb("assessments").$type<RunMentionAssessments>(),
	/** The `mentions` stamp it was derived with; null for runs that predate stamping. */
	stamp: text("stamp"),
}).enableRLS();

export const citations = pgTable(
	"citations",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		promptRunId: uuid("prompt_run_id")
			.references(() => promptRuns.id)
			.notNull(),
		promptId: uuid("prompt_id")
			.references(() => prompts.id)
			.notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		model: text("model").notNull(),
		url: text("url").notNull(),
		domain: text("domain").notNull(),
		title: text("title"),
		citationIndex: smallint("citation_index").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
		/** The normalized page this URL is; null only until a backfill resolves citations stored before pages were. */
		pageId: bigint("page_id", { mode: "number" }).references((): AnyPgColumn => citedPages.id),
	},
	(table) => ({
		promptCreatedIdx: index("citations_prompt_id_created_at_idx").on(table.promptId, table.createdAt),
		// Replay, run detail and rollup rebuilds all reach a run's citations by its id.
		runIdx: index("citations_prompt_run_id_idx").on(table.promptRunId),
	}),
).enableRLS();

export const reports = pgTable(
	"reports",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandName: text("brand_name").notNull(),
		// Other names the brand goes by; any of them counts as a brand mention.
		brandAliases: text("brand_aliases").array().notNull().default([]),
		brandWebsite: text("brand_website").notNull(),
		status: reportStatusEnum().notNull().default("pending"),
		progress: integer("progress").notNull().default(0),
		rawOutput: json("raw_output"),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		completedAt: timestamp("completed_at", { withTimezone: true }),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => ({
		createdAtIdx: index("reports_created_at_idx").on(table.createdAt),
	}),
).enableRLS();

// Every generation is kept; the page reads the latest row and regenerates only
// when it's stale.
export const brandOpportunities = pgTable(
	"brand_opportunities",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		/** The full enriched opportunities report the page renders (OpportunitiesReport JSON). */
		report: json("report").notNull(),
		/** Model/provider that generated it, when known. */
		model: text("model"),
		/** Library points behind each opportunity, by its key. Kept out of `report`, which clients and the API read. */
		libraryPoints: jsonb("library_points").$type<Record<string, string[]>>(),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => ({
		brandCreatedIdx: index("brand_opportunities_brand_id_created_at_idx").on(table.brandId, table.createdAt),
	}),
).enableRLS();

export const promptTranslations = pgTable(
	"prompt_translations",
	{
		brandId: text("brand_id")
			.notNull()
			.references(() => brands.id, { onDelete: "cascade" }),
		market: text("market").notNull(),
		sourceHash: text("source_hash").notNull(),
		translation: text("translation").notNull(),
		model: text("model"),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [primaryKey({ name: "prompt_translations_pk", columns: [table.brandId, table.market, table.sourceHash] })],
).enableRLS();

export type BrandOpportunity = typeof brandOpportunities.$inferSelect;
export type NewBrandOpportunity = typeof brandOpportunities.$inferInsert;

export type Brand = typeof brands.$inferSelect;
export type NewBrand = typeof brands.$inferInsert;

export type Prompt = typeof prompts.$inferSelect;
export type NewPrompt = typeof prompts.$inferInsert;

export type Competitor = typeof competitors.$inferSelect;
export type NewCompetitor = typeof competitors.$inferInsert;

export type PromptRun = typeof promptRuns.$inferSelect;
export type NewPromptRun = typeof promptRuns.$inferInsert;

export type BrandWithPrompts = Brand & {
	prompts: Prompt[];
	competitors: Competitor[];
};

export type CitationRecord = typeof citations.$inferSelect;
export type NewCitationRecord = typeof citations.$inferInsert;

export type Report = typeof reports.$inferSelect;
export type NewReport = typeof reports.$inferInsert;

export const SYSTEM_TAGS = {
	BRANDED: "branded",
	UNBRANDED: "unbranded",
} as const;

export type SystemTag = (typeof SYSTEM_TAGS)[keyof typeof SYSTEM_TAGS];

/**
 * Cloud billing state Elmo owns, beside the better-auth-managed `subscription`
 * table. An org without a row has no overrides and no add-on; unused outside cloud.
 */
export const organizationSettings = pgTable("organization_settings", {
	organizationId: text("organization_id")
		.primaryKey()
		.notNull()
		.references(() => organization.id),
	/** Sparse custom-plan overrides, shaped by `entitlementOverridesSchema`. */
	entitlementOverrides: jsonb("entitlement_overrides"),
	/** Extra premium slots, synced from Stripe subscription items by the billing webhook. */
	premiumAddonQuantity: integer("premium_addon_quantity").notNull().default(0),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
}).enableRLS();

export type OrganizationSettings = typeof organizationSettings.$inferSelect;

/** One row per provider call, in every mode. Costs are estimates (src/usage/cost.ts), not ground truth. */
export const usageEvents = pgTable(
	"usage_events",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		organizationId: text("organization_id").notNull(),
		brandId: text("brand_id").notNull(),
		promptId: uuid("prompt_id"),
		eventType: text("event_type").notNull(),
		provider: text("provider"),
		model: text("model"),
		webSearchEnabled: boolean("web_search_enabled").notNull().default(false),
		units: integer("units").notNull().default(1),
		estimatedCostUsd: numeric("estimated_cost_usd", { precision: 12, scale: 6 }),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => ({
		orgCreatedIdx: index("usage_events_org_created_idx").on(table.organizationId, table.createdAt),
	}),
).enableRLS();

export type UsageEvent = typeof usageEvents.$inferSelect;

// Encrypted overrides for credential environment variables, keyed by the env-var
// name they stand in for. Separate table, strictest access.
export const secrets = pgTable("secrets", {
	name: text("name").primaryKey().notNull(),
	encryptedValue: text("encrypted_value").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
}).enableRLS();

/**
 * A function so each table gets its own column builders. `provider` is '' rather
 * than null because null key parts never compare equal, which would let a bucket
 * rebuild insert duplicates. Deleting a prompt cascades here, so no read has to
 * guard against rows that outlived theirs.
 */
const rollupKeyColumns = () => ({
	brandId: text("brand_id").notNull(),
	bucket: timestamp("bucket", { withTimezone: true }).notNull(),
	promptId: uuid("prompt_id")
		.notNull()
		.references(() => prompts.id, { onDelete: "cascade" }),
	model: text("model").notNull(),
	provider: text("provider").notNull().default(""),
	webSearchEnabled: boolean("web_search_enabled").notNull(),
});

export const rollupPromptRuns = pgTable(
	"rollup_prompt_runs",
	{
		...rollupKeyColumns(),
		runs: integer("runs").notNull(),
		brandMentionedRuns: integer("brand_mentioned_runs").notNull(),
		/** Runs mentioning at least one competitor. */
		competitorRuns: integer("competitor_runs").notNull(),
		/** Total competitor mentions across the bucket's runs. */
		competitorMentions: integer("competitor_mentions").notNull(),
		/** Runs mentioning neither the brand nor any competitor. */
		noMentionRuns: integer("no_mention_runs").notNull(),
		/**
		 * Runs mentioning the brand, by the judge's sentiment toward it.
		 * No default on these: a worker still on the previous release fails its rebuild, keeping the range marked
		 * for the new one, rather than writing zeros over it.
		 */
		positiveRuns: integer("positive_runs").notNull(),
		neutralRuns: integer("neutral_runs").notNull(),
		negativeRuns: integer("negative_runs").notNull(),
		mixedRuns: integer("mixed_runs").notNull(),
		/** The brand's position summed over the runs that rank it; divide by `positionedRuns` for the average. */
		positionSum: integer("position_sum").notNull(),
		positionedRuns: integer("positioned_runs").notNull(),
		/** Runs with at least one genuine fan-out query (see `isFanoutQuery`). */
		fanoutRuns: integer("fanout_runs").notNull(),
		/** Distinct genuine fan-out queries summed over runs. */
		fanoutQueries: integer("fanout_queries").notNull(),
		firstRunAt: timestamp("first_run_at", { withTimezone: true }).notNull(),
		lastRunAt: timestamp("last_run_at", { withTimezone: true }).notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_prompt_runs_pk",
			columns: [table.brandId, table.bucket, table.promptId, table.model, table.provider, table.webSearchEnabled],
		}),
		index("rollup_prompt_runs_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

export const rollupCompetitorMentions = pgTable(
	"rollup_competitor_mentions",
	{
		...rollupKeyColumns(),
		/** Keyed by name, not competitor id: a bulk competitor save reinserts rows with new ids. */
		competitorName: text("competitor_name").notNull(),
		runs: integer("runs").notNull(),
		/** The same sentiment and position measures as `rollup_prompt_runs` has for the brand. */
		positiveRuns: integer("positive_runs").notNull(),
		neutralRuns: integer("neutral_runs").notNull(),
		negativeRuns: integer("negative_runs").notNull(),
		mixedRuns: integer("mixed_runs").notNull(),
		positionSum: integer("position_sum").notNull(),
		positionedRuns: integer("positioned_runs").notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_competitor_mentions_pk",
			columns: [
				table.brandId,
				table.bucket,
				table.promptId,
				table.model,
				table.provider,
				table.webSearchEnabled,
				table.competitorName,
			],
		}),
		index("rollup_competitor_mentions_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

/**
 * Shared by every tenant, so classification here is the tenant-independent half;
 * brand and competitor domains are applied at read time.
 */
export const citedPages = pgTable("cited_pages", {
	id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey().notNull(),
	url: text("url").notNull().unique(),
	domain: text("domain").notNull(),
	/** Most recently seen non-null title. */
	title: text("title"),
	pageType: text("page_type").notNull(),
	staticCategory: text("static_category").notNull(),
	classifierVersion: integer("classifier_version").notNull(),
	firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
	lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
}).enableRLS();

export const rollupCitationUrls = pgTable(
	"rollup_citation_urls",
	{
		...rollupKeyColumns(),
		pageId: bigint("page_id", { mode: "number" })
			.notNull()
			.references(() => citedPages.id),
		/** Denormalized from cited_pages so domain reads need no join. */
		domain: text("domain").notNull(),
		citations: integer("citations").notNull(),
		/** Over `citations`, so the mean position can be re-aggregated across buckets. */
		positionSum: integer("position_sum").notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_citation_urls_pk",
			columns: [
				table.brandId,
				table.bucket,
				table.promptId,
				table.model,
				table.provider,
				table.webSearchEnabled,
				table.pageId,
			],
		}),
		index("rollup_citation_urls_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

/**
 * Copied from `cited_pages` so a brand's reads find its pages together. A page's
 * change reaches a brand when it next cites it; reclassification updates every copy.
 */
export const rollupCitationPages = pgTable(
	"rollup_citation_pages",
	{
		brandId: text("brand_id")
			.notNull()
			.references(() => brands.id, { onDelete: "cascade" }),
		pageId: bigint("page_id", { mode: "number" }).notNull(),
		url: text("url").notNull(),
		domain: text("domain").notNull(),
		title: text("title"),
		pageType: text("page_type").notNull(),
		staticCategory: text("static_category").notNull(),
	},
	(table) => [
		primaryKey({ name: "rollup_citation_pages_pk", columns: [table.brandId, table.pageId] }),
		index("rollup_citation_pages_page_id_idx").on(table.pageId),
	],
).enableRLS();

/** Genuine fan-out queries, each counted once per run that searched it. */
export const rollupWebQueries = pgTable(
	"rollup_web_queries",
	{
		...rollupKeyColumns(),
		/** Normalized; see `normalizedWebQuery`. */
		query: text("query").notNull(),
		runs: integer("runs").notNull(),
		brandMentionedRuns: integer("brand_mentioned_runs").notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_web_queries_pk",
			columns: [
				table.brandId,
				table.bucket,
				table.promptId,
				table.model,
				table.provider,
				table.webSearchEnabled,
				table.query,
			],
		}),
		index("rollup_web_queries_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

/**
 * For each sentiment, the run that best shows it: the one the judge is most
 * confident about, with a passage and answer text to quote from.
 */
export const rollupSentimentQuotes = pgTable(
	"rollup_sentiment_quotes",
	{
		...rollupKeyColumns(),
		sentiment: text("sentiment").notNull(),
		runId: uuid("run_id").notNull(),
		confidence: doublePrecision("confidence").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_sentiment_quotes_pk",
			columns: [
				table.brandId,
				table.bucket,
				table.promptId,
				table.model,
				table.provider,
				table.webSearchEnabled,
				table.sentiment,
			],
		}),
		index("rollup_sentiment_quotes_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

/**
 * Invalidation outbox. Whoever changes raw data or interpretation marks the
 * affected buckets in the same transaction; the refresh job deletes marks in
 * the transaction that rebuilds them, so a rebuild that fails leaves its marks
 * behind and a write that lands mid-rebuild leaves a fresh one.
 */
export const rollupDirty = pgTable(
	"rollup_dirty",
	{
		brandId: text("brand_id").notNull(),
		bucket: timestamp("bucket", { withTimezone: true }).notNull(),
		firstMarkedAt: timestamp("first_marked_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [
		primaryKey({ name: "rollup_dirty_pk", columns: [table.brandId, table.bucket] }),
		index("rollup_dirty_bucket_idx").on(table.bucket),
	],
).enableRLS();

/**
 * Single row recording which `ROLLUP_VERSION` the stored rollups were built
 * with. The worker compares it on startup and marks everything for a rebuild
 * when the code has moved on.
 */
export const pipelineState = pgTable(
	"pipeline_state",
	{
		id: smallint("id").primaryKey().default(1),
		rollupVersion: integer("rollup_version").notNull().default(0),
	},
	() => [check("pipeline_state_singleton", sql`id = 1`)],
).enableRLS();

export type CitedPage = typeof citedPages.$inferSelect;

export type PipelineState = typeof pipelineState.$inferSelect;

/**
 * Data migrations that need application code, so they run in the worker rather
 * than as SQL migrations: one row per migration, with where it has got to so a
 * restart resumes it, and when it finished so later starts skip it.
 */
export const backgroundMigrations = pgTable("background_migrations", {
	name: text("name").primaryKey(),
	startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
	finishedAt: timestamp("finished_at", { withTimezone: true }),
	/** The migration's own resume position. */
	progress: jsonb("progress"),
	rowsDone: bigint("rows_done", { mode: "number" }).notNull().default(0),
	lastError: text("last_error"),
}).enableRLS();

export type BackgroundMigration = typeof backgroundMigrations.$inferSelect;

const brandKey = () =>
	text("brand_id")
		.notNull()
		.references(() => brands.id, { onDelete: "cascade" });
const createdAtColumn = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAtColumn = () =>
	timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull();

export const personas = pgTable(
	"personas",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		name: text("name").notNull(),
		role: text("role").notNull(),
		priorities: text("priorities").array().notNull().default([]),
		createdAt: createdAtColumn(),
		updatedAt: updatedAtColumn(),
	},
	(table) => [uniqueIndex("personas_brand_id_name_idx").on(table.brandId, table.name)],
).enableRLS();

/** A persona's wording of a tracked prompt is a prompt of its own, so it runs and reports like any other. */
export const personaPrompts = pgTable(
	"persona_prompts",
	{
		personaId: uuid("persona_id")
			.notNull()
			.references(() => personas.id, { onDelete: "cascade" }),
		sourcePromptId: uuid("source_prompt_id")
			.notNull()
			.references(() => prompts.id, { onDelete: "cascade" }),
		promptId: uuid("prompt_id")
			.notNull()
			.references(() => prompts.id, { onDelete: "cascade" }),
	},
	(table) => [
		primaryKey({ name: "persona_prompts_pk", columns: [table.personaId, table.sourcePromptId] }),
		uniqueIndex("persona_prompts_prompt_id_idx").on(table.promptId),
	],
).enableRLS();

export const brandActions = pgTable(
	"brand_actions",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		title: text("title").notNull(),
		detail: text("detail").notNull().default(""),
		/** creation | existing-content | outreach | social | technical | accuracy */
		category: text("category").notNull(),
		/** manual | opportunity | site-health | fact-check | outreach | change | search | signal */
		source: text("source").notNull().default("manual"),
		/** Identifies the finding an action came from, so adding it twice is a no-op. */
		sourceKey: text("source_key"),
		/** todo | doing | done | dismissed */
		status: text("status").notNull().default("todo"),
		/** high | medium | low */
		priority: text("priority").notNull().default("medium"),
		assigneeId: text("assignee_id").references(() => user.id, { onDelete: "set null" }),
		dueOn: date("due_on"),
		promptIds: uuid("prompt_ids").array().notNull().default([]),
		/** The brand's mention rate on `promptIds` when work started; what the lift is measured from. */
		baselineVisibility: doublePrecision("baseline_visibility"),
		baselineRuns: integer("baseline_runs"),
		startedAt: timestamp("started_at", { withTimezone: true }),
		completedAt: timestamp("completed_at", { withTimezone: true }),
		createdAt: createdAtColumn(),
		updatedAt: updatedAtColumn(),
	},
	(table) => [
		index("brand_actions_brand_id_status_idx").on(table.brandId, table.status),
		uniqueIndex("brand_actions_brand_id_source_key_idx").on(table.brandId, table.sourceKey),
	],
).enableRLS();

export const contentDrafts = pgTable(
	"content_drafts",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		actionId: uuid("action_id").references(() => brandActions.id, { onDelete: "set null" }),
		title: text("title").notNull(),
		/** comparison | guide | faq | landing-page | listicle */
		format: text("format").notNull(),
		promptIds: uuid("prompt_ids").array().notNull().default([]),
		brief: jsonb("brief"),
		/** Markdown. */
		body: text("body").notNull().default(""),
		/** draft | review | published */
		status: text("status").notNull().default("draft"),
		publishedUrl: text("published_url"),
		/** The copy in the brand's connected WordPress, and whether it's among its "posts" or "pages". */
		wordpressId: integer("wordpress_id"),
		wordpressType: text("wordpress_type"),
		model: text("model"),
		createdAt: createdAtColumn(),
		updatedAt: updatedAtColumn(),
	},
	(table) => [index("content_drafts_brand_id_updated_at_idx").on(table.brandId, table.updatedAt)],
).enableRLS();

export const wordpressSites = pgTable("wordpress_sites", {
	brandId: text("brand_id")
		.primaryKey()
		.references(() => brands.id, { onDelete: "cascade" }),
	siteUrl: text("site_url").notNull(),
	/** Where its REST API answers: under /wp-json, or behind ?rest_route= on a site with plain permalinks. */
	apiUrl: text("api_url").notNull(),
	username: text("username").notNull(),
	encryptedPassword: text("encrypted_password").notNull(),
	/** posts | pages: what a new draft arrives as. */
	postType: text("post_type").notNull().default("posts"),
	createdAt: createdAtColumn(),
	updatedAt: updatedAtColumn(),
}).enableRLS();

export const autopilotSettings = pgTable("autopilot_settings", {
	brandId: text("brand_id")
		.primaryKey()
		.references(() => brands.id, { onDelete: "cascade" }),
	planOn: boolean("plan_on").notNull().default(true),
	pagesPerDay: integer("pages_per_day").notNull().default(2),
	signalsOn: boolean("signals_on").notNull().default(true),
	/** Off until someone turns it on, because each draft costs a model call. */
	signalDrafts: boolean("signal_drafts").notNull().default(false),
	signalsCheckedAt: timestamp("signals_checked_at", { withTimezone: true }),
	createdAt: createdAtColumn(),
	updatedAt: updatedAtColumn(),
}).enableRLS();

/** Which emails a person wants. One row each, covering every brand they can open. */
export const emailPreferences = pgTable("email_preferences", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** The part of the link in each email that opens these choices without signing in. */
	token: uuid("token").notNull().unique().defaultRandom(),
	weekly: boolean("weekly").notNull().default(true),
	rivalAlerts: boolean("rival_alerts").notNull().default(true),
	weeklySentAt: timestamp("weekly_sent_at", { withTimezone: true }),
	alertedAt: timestamp("alerted_at", { withTimezone: true }),
	createdAt: createdAtColumn(),
	updatedAt: updatedAtColumn(),
}).enableRLS();

/** Pages waiting for the worker to write them, a few a day. */
export const plannedPages = pgTable(
	"planned_pages",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		promptIds: uuid("prompt_ids").array().notNull(),
		format: text("format").notNull(),
		note: text("note").notNull().default(""),
		actionId: uuid("action_id").references(() => brandActions.id, { onDelete: "set null" }),
		/** queued | writing | done | failed */
		status: text("status").notNull().default("queued"),
		attempts: integer("attempts").notNull().default(0),
		draftId: uuid("draft_id").references(() => contentDrafts.id, { onDelete: "set null" }),
		startedAt: timestamp("started_at", { withTimezone: true }),
		createdAt: createdAtColumn(),
		updatedAt: updatedAtColumn(),
	},
	(table) => [index("planned_pages_brand_id_status_idx").on(table.brandId, table.status)],
).enableRLS();

/** Research the admin collected. It belongs to the deployment, not to a brand, and only admins may read it. */
export const libraryDocuments = pgTable(
	"library_documents",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		title: text("title").notNull(),
		/** Set for a link, whose text the worker fetches. */
		url: text("url"),
		text: text("text").notNull().default(""),
		/** waiting | reading | ready | failed */
		status: text("status").notNull().default("waiting"),
		/** unreachable | empty | model: why reading it failed. */
		failure: text("failure"),
		startedAt: timestamp("started_at", { withTimezone: true }),
		createdAt: createdAtColumn(),
		updatedAt: updatedAtColumn(),
	},
	(table) => [index("library_documents_status_idx").on(table.status)],
).enableRLS();

export const libraryPoints = pgTable(
	"library_points",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		documentId: uuid("document_id")
			.notNull()
			.references(() => libraryDocuments.id, { onDelete: "cascade" }),
		/** Most useful first within its document. */
		rank: integer("rank").notNull(),
		point: text("point").notNull(),
		/** The document's own words that back it up. */
		quote: text("quote").notNull(),
	},
	(table) => [index("library_points_document_id_idx").on(table.documentId)],
).enableRLS();

export const outreachTargets = pgTable(
	"outreach_targets",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		url: text("url").notNull(),
		domain: text("domain").notNull(),
		pageTitle: text("page_title"),
		/** shortlisted | contacted | replied | won | declined */
		status: text("status").notNull().default("shortlisted"),
		contactName: text("contact_name"),
		contactEmail: text("contact_email"),
		notes: text("notes").notNull().default(""),
		pitchSubject: text("pitch_subject"),
		pitchBody: text("pitch_body"),
		lastContactedAt: timestamp("last_contacted_at", { withTimezone: true }),
		createdAt: createdAtColumn(),
		updatedAt: updatedAtColumn(),
	},
	(table) => [uniqueIndex("outreach_targets_brand_id_url_idx").on(table.brandId, table.url)],
).enableRLS();

/** Every audit is kept, so a recheck can say what it fixed. */
export const siteAudits = pgTable(
	"site_audits",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		url: text("url").notNull(),
		score: integer("score").notNull(),
		result: jsonb("result").notNull(),
		createdAt: createdAtColumn(),
	},
	(table) => [index("site_audits_brand_id_created_at_idx").on(table.brandId, table.createdAt)],
).enableRLS();

/** Google rankings or backlinks for one site, as they stood when checked or imported. Every check is kept. */
export const searchSnapshots = pgTable(
	"search_snapshots",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		/** keywords | backlinks */
		kind: text("kind").notNull(),
		/** The brand's own site, or a tracked competitor's. */
		domain: text("domain").notNull(),
		/** search_console | import | dataforseo */
		source: text("source").notNull(),
		country: text("country"),
		result: jsonb("result").notNull(),
		createdAt: createdAtColumn(),
	},
	(table) => [
		index("search_snapshots_brand_id_kind_domain_created_at_idx").on(
			table.brandId,
			table.kind,
			table.domain,
			table.createdAt,
		),
	],
).enableRLS();

/** Which of the two sources a brand shows its rankings and links from. No row means the defaults below. */
export const searchSettings = pgTable("search_settings", {
	brandId: text("brand_id")
		.primaryKey()
		.references(() => brands.id, { onDelete: "cascade" }),
	searchConsoleOn: boolean("search_console_on").notNull().default(true),
	/** Off until someone turns it on, because its checks cost money. */
	dataforseoOn: boolean("dataforseo_on").notNull().default(false),
	/** The Search Console property, its reader's address and key; all null until connected. */
	propertyUrl: text("property_url"),
	accountEmail: text("account_email"),
	encryptedCredentials: text("encrypted_credentials"),
	createdAt: createdAtColumn(),
	updatedAt: updatedAtColumn(),
}).enableRLS();

export const brandFacts = pgTable(
	"brand_facts",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		topic: text("topic").notNull(),
		statement: text("statement").notNull(),
		sourceUrl: text("source_url"),
		createdAt: createdAtColumn(),
		updatedAt: updatedAtColumn(),
	},
	(table) => [index("brand_facts_brand_id_idx").on(table.brandId)],
).enableRLS();

/** Runs already checked, and the facts they were checked against, so a recheck only pays for what changed. */
export const factCheckedRuns = pgTable(
	"fact_checked_runs",
	{
		runId: uuid("run_id")
			.primaryKey()
			.references(() => promptRuns.id, { onDelete: "cascade" }),
		brandId: brandKey(),
		factsStamp: text("facts_stamp").notNull(),
		checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [index("fact_checked_runs_brand_id_idx").on(table.brandId)],
).enableRLS();

export const factFindings = pgTable(
	"fact_findings",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		runId: uuid("run_id")
			.notNull()
			.references(() => promptRuns.id, { onDelete: "cascade" }),
		factId: uuid("fact_id")
			.notNull()
			.references(() => brandFacts.id, { onDelete: "cascade" }),
		/** Verbatim from the answer. */
		claim: text("claim").notNull(),
		explanation: text("explanation").notNull(),
		/** open | confirmed | dismissed */
		status: text("status").notNull().default("open"),
		createdAt: createdAtColumn(),
		updatedAt: updatedAtColumn(),
	},
	(table) => [
		uniqueIndex("fact_findings_run_id_fact_id_idx").on(table.runId, table.factId),
		index("fact_findings_brand_id_status_idx").on(table.brandId, table.status),
	],
).enableRLS();

export const brandValueSettings = pgTable("brand_value_settings", {
	brandId: text("brand_id")
		.primaryKey()
		.references(() => brands.id, { onDelete: "cascade" }),
	currency: text("currency").notNull().default("USD"),
	/** Share of people asking a question who act on a named brand; 0 to 1. */
	clickRate: doublePrecision("click_rate").notNull().default(0.05),
	updatedAt: updatedAtColumn(),
}).enableRLS();

export const promptValues = pgTable(
	"prompt_values",
	{
		promptId: uuid("prompt_id")
			.primaryKey()
			.references(() => prompts.id, { onDelete: "cascade" }),
		brandId: brandKey(),
		monthlySearches: integer("monthly_searches").notNull(),
		valuePerVisit: doublePrecision("value_per_visit").notNull(),
		/** manual | estimate */
		source: text("source").notNull().default("manual"),
		updatedAt: updatedAtColumn(),
	},
	(table) => [index("prompt_values_brand_id_idx").on(table.brandId)],
).enableRLS();

/** A frozen copy of the figures, so a link keeps showing what was sent. */
export const sharedReports = pgTable(
	"shared_reports",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		token: text("token").notNull().unique(),
		title: text("title").notNull(),
		snapshot: jsonb("snapshot").notNull(),
		createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
		expiresAt: timestamp("expires_at", { withTimezone: true }),
		revokedAt: timestamp("revoked_at", { withTimezone: true }),
		views: integer("views").notNull().default(0),
		createdAt: createdAtColumn(),
	},
	(table) => [index("shared_reports_brand_id_created_at_idx").on(table.brandId, table.createdAt)],
).enableRLS();

/** How an organization's reports and pitches look to its clients: its own name and logo in place of the app's. */
export const reportLooks = pgTable("report_looks", {
	organizationId: text("organization_id")
		.primaryKey()
		.references(() => organization.id, { onDelete: "cascade" }),
	name: text("name").notNull(),
	/** A small picture as a data: address, so no file storage is needed. */
	logo: text("logo"),
	/** An email address, a phone number for WhatsApp, or a web address. */
	contact: text("contact"),
	/** Leaves out the app's own name and its free check link. */
	hideCredit: boolean("hide_credit").notNull().default(false),
	createdAt: createdAtColumn(),
	updatedAt: updatedAtColumn(),
}).enableRLS();

/** One free AI Check, run from the public /check page by someone who may have no account. */
export const brandChecks = pgTable(
	"brand_checks",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		/** The part of the share link that finds this check. */
		token: text("token").notNull().unique(),
		/** Website, city and rival joined, so the same request isn't paid for twice in a day. */
		requestKey: text("request_key").notNull(),
		website: text("website").notNull(),
		city: text("city"),
		rival: text("rival"),
		/** A keyed hash of the visitor's address and the date: enough to count, not to identify. */
		visitor: text("visitor").notNull(),
		/** waiting | running | done | failed */
		status: text("status").notNull().default("waiting"),
		result: jsonb("result"),
		createdAt: createdAtColumn(),
		finishedAt: timestamp("finished_at", { withTimezone: true }),
	},
	(table) => [
		index("brand_checks_request_key_idx").on(table.requestKey, table.createdAt),
		index("brand_checks_created_at_idx").on(table.createdAt),
	],
).enableRLS();

export const trafficConnections = pgTable("traffic_connections", {
	brandId: text("brand_id")
		.primaryKey()
		.references(() => brands.id, { onDelete: "cascade" }),
	propertyId: text("property_id").notNull(),
	/** The service account's email, shown so its owner can tell which one is connected. */
	accountEmail: text("account_email").notNull(),
	encryptedCredentials: text("encrypted_credentials").notNull(),
	lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
	lastError: text("last_error"),
	createdAt: createdAtColumn(),
	updatedAt: updatedAtColumn(),
}).enableRLS();

export const trafficDaily = pgTable(
	"traffic_daily",
	{
		brandId: brandKey(),
		day: date("day").notNull(),
		/** The assistant that sent the visit, e.g. chatgpt. */
		assistant: text("assistant").notNull(),
		landingPage: text("landing_page").notNull().default(""),
		/** ga4 | csv */
		origin: text("origin").notNull(),
		sessions: integer("sessions").notNull(),
		conversions: doublePrecision("conversions").notNull().default(0),
		revenue: doublePrecision("revenue").notNull().default(0),
	},
	(table) => [
		primaryKey({
			name: "traffic_daily_pk",
			columns: [table.brandId, table.day, table.assistant, table.landingPage, table.origin],
		}),
	],
).enableRLS();

export const activityLog = pgTable(
	"activity_log",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: brandKey(),
		userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
		/** Kept beside the id so an entry still reads after the account is gone. */
		actorName: text("actor_name").notNull(),
		/** Dotted, e.g. action.created; see `ACTIVITY_KINDS`. */
		kind: text("kind").notNull(),
		subject: text("subject").notNull(),
		createdAt: createdAtColumn(),
	},
	(table) => [index("activity_log_brand_id_created_at_idx").on(table.brandId, table.createdAt)],
).enableRLS();

export type Persona = typeof personas.$inferSelect;
export type BrandAction = typeof brandActions.$inferSelect;
export type ContentDraft = typeof contentDrafts.$inferSelect;
export type OutreachTarget = typeof outreachTargets.$inferSelect;
export type SiteAudit = typeof siteAudits.$inferSelect;
export type SearchSnapshot = typeof searchSnapshots.$inferSelect;
export type BrandFact = typeof brandFacts.$inferSelect;
export type FactFinding = typeof factFindings.$inferSelect;
/** A check of a business an agency wants to win, shown under the agency's own name at /p/<token>. */
export const pitches = pgTable(
	"pitches",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		checkId: uuid("check_id")
			.notNull()
			.references(() => brandChecks.id, { onDelete: "cascade" }),
		token: text("token").notNull().unique(),
		note: text("note").notNull().default(""),
		createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
		createdAt: createdAtColumn(),
	},
	(table) => [index("pitches_organization_id_created_at_idx").on(table.organizationId, table.createdAt)],
).enableRLS();

/** Which businesses AI names for one kind of business in one city. Public at /top/<slug> once an admin publishes it. */
export const cityBoards = pgTable("city_boards", {
	id: uuid("id").defaultRandom().primaryKey().notNull(),
	slug: text("slug").notNull().unique(),
	city: text("city").notNull(),
	/** In the plural, as it reads in a sentence: "skin clinics". */
	category: text("category").notNull(),
	/** Written once and asked again each time, so months can be compared. */
	questions: text("questions").array().notNull().default([]),
	/** waiting | running | ready | failed */
	status: text("status").notNull().default("waiting"),
	startedAt: timestamp("started_at", { withTimezone: true }),
	published: boolean("published").notNull().default(false),
	/** Businesses an admin took off the page. */
	hidden: text("hidden").array().notNull().default([]),
	result: jsonb("result"),
	ranAt: timestamp("ran_at", { withTimezone: true }),
	createdAt: createdAtColumn(),
	updatedAt: updatedAtColumn(),
}).enableRLS();

export type SharedReport = typeof sharedReports.$inferSelect;
export type ActivityEntry = typeof activityLog.$inferSelect;
