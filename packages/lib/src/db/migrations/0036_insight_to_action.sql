CREATE TABLE "activity_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"user_id" text,
	"actor_name" text NOT NULL,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "brand_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"source_key" text,
	"status" text DEFAULT 'todo' NOT NULL,
	"priority" text DEFAULT 'medium' NOT NULL,
	"assignee_id" text,
	"due_on" date,
	"prompt_ids" uuid[] DEFAULT '{}' NOT NULL,
	"baseline_visibility" double precision,
	"baseline_runs" integer,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "brand_actions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "brand_facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"topic" text NOT NULL,
	"statement" text NOT NULL,
	"source_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "brand_facts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "brand_value_settings" (
	"brand_id" text PRIMARY KEY NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"click_rate" double precision DEFAULT 0.05 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "brand_value_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "content_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"action_id" uuid,
	"title" text NOT NULL,
	"format" text NOT NULL,
	"prompt_ids" uuid[] DEFAULT '{}' NOT NULL,
	"brief" jsonb,
	"body" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"published_url" text,
	"model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_drafts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fact_checked_runs" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"brand_id" text NOT NULL,
	"facts_stamp" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fact_checked_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fact_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"run_id" uuid NOT NULL,
	"fact_id" uuid NOT NULL,
	"claim" text NOT NULL,
	"explanation" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fact_findings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "outreach_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"url" text NOT NULL,
	"domain" text NOT NULL,
	"page_title" text,
	"status" text DEFAULT 'shortlisted' NOT NULL,
	"contact_name" text,
	"contact_email" text,
	"notes" text DEFAULT '' NOT NULL,
	"pitch_subject" text,
	"pitch_body" text,
	"last_contacted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "outreach_targets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "persona_prompts" (
	"persona_id" uuid NOT NULL,
	"source_prompt_id" uuid NOT NULL,
	"prompt_id" uuid NOT NULL,
	CONSTRAINT "persona_prompts_pk" PRIMARY KEY("persona_id","source_prompt_id")
);
--> statement-breakpoint
ALTER TABLE "persona_prompts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "personas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"priorities" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "personas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "prompt_values" (
	"prompt_id" uuid PRIMARY KEY NOT NULL,
	"brand_id" text NOT NULL,
	"monthly_searches" integer NOT NULL,
	"value_per_visit" double precision NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "prompt_values" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "shared_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"token" text NOT NULL,
	"title" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_by" text,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"views" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shared_reports_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "shared_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "site_audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"url" text NOT NULL,
	"score" integer NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_audits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "traffic_connections" (
	"brand_id" text PRIMARY KEY NOT NULL,
	"property_id" text NOT NULL,
	"account_email" text NOT NULL,
	"encrypted_credentials" text NOT NULL,
	"last_synced_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "traffic_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "traffic_daily" (
	"brand_id" text NOT NULL,
	"day" date NOT NULL,
	"assistant" text NOT NULL,
	"landing_page" text DEFAULT '' NOT NULL,
	"origin" text NOT NULL,
	"sessions" integer NOT NULL,
	"conversions" double precision DEFAULT 0 NOT NULL,
	"revenue" double precision DEFAULT 0 NOT NULL,
	CONSTRAINT "traffic_daily_pk" PRIMARY KEY("brand_id","day","assistant","landing_page","origin")
);
--> statement-breakpoint
ALTER TABLE "traffic_daily" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_actions" ADD CONSTRAINT "brand_actions_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_actions" ADD CONSTRAINT "brand_actions_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_facts" ADD CONSTRAINT "brand_facts_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_value_settings" ADD CONSTRAINT "brand_value_settings_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_drafts" ADD CONSTRAINT "content_drafts_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_drafts" ADD CONSTRAINT "content_drafts_action_id_brand_actions_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."brand_actions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fact_checked_runs" ADD CONSTRAINT "fact_checked_runs_run_id_prompt_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."prompt_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fact_checked_runs" ADD CONSTRAINT "fact_checked_runs_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fact_findings" ADD CONSTRAINT "fact_findings_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fact_findings" ADD CONSTRAINT "fact_findings_run_id_prompt_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."prompt_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fact_findings" ADD CONSTRAINT "fact_findings_fact_id_brand_facts_id_fk" FOREIGN KEY ("fact_id") REFERENCES "public"."brand_facts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_targets" ADD CONSTRAINT "outreach_targets_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persona_prompts" ADD CONSTRAINT "persona_prompts_persona_id_personas_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."personas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persona_prompts" ADD CONSTRAINT "persona_prompts_source_prompt_id_prompts_id_fk" FOREIGN KEY ("source_prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persona_prompts" ADD CONSTRAINT "persona_prompts_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personas" ADD CONSTRAINT "personas_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prompt_values" ADD CONSTRAINT "prompt_values_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prompt_values" ADD CONSTRAINT "prompt_values_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_reports" ADD CONSTRAINT "shared_reports_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_reports" ADD CONSTRAINT "shared_reports_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_audits" ADD CONSTRAINT "site_audits_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traffic_connections" ADD CONSTRAINT "traffic_connections_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traffic_daily" ADD CONSTRAINT "traffic_daily_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_log_brand_id_created_at_idx" ON "activity_log" USING btree ("brand_id","created_at");--> statement-breakpoint
CREATE INDEX "brand_actions_brand_id_status_idx" ON "brand_actions" USING btree ("brand_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_actions_brand_id_source_key_idx" ON "brand_actions" USING btree ("brand_id","source_key");--> statement-breakpoint
CREATE INDEX "brand_facts_brand_id_idx" ON "brand_facts" USING btree ("brand_id");--> statement-breakpoint
CREATE INDEX "content_drafts_brand_id_updated_at_idx" ON "content_drafts" USING btree ("brand_id","updated_at");--> statement-breakpoint
CREATE INDEX "fact_checked_runs_brand_id_idx" ON "fact_checked_runs" USING btree ("brand_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fact_findings_run_id_fact_id_idx" ON "fact_findings" USING btree ("run_id","fact_id");--> statement-breakpoint
CREATE INDEX "fact_findings_brand_id_status_idx" ON "fact_findings" USING btree ("brand_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "outreach_targets_brand_id_url_idx" ON "outreach_targets" USING btree ("brand_id","url");--> statement-breakpoint
CREATE UNIQUE INDEX "persona_prompts_prompt_id_idx" ON "persona_prompts" USING btree ("prompt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "personas_brand_id_name_idx" ON "personas" USING btree ("brand_id","name");--> statement-breakpoint
CREATE INDEX "prompt_values_brand_id_idx" ON "prompt_values" USING btree ("brand_id");--> statement-breakpoint
CREATE INDEX "shared_reports_brand_id_created_at_idx" ON "shared_reports" USING btree ("brand_id","created_at");--> statement-breakpoint
CREATE INDEX "site_audits_brand_id_created_at_idx" ON "site_audits" USING btree ("brand_id","created_at");