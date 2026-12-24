CREATE TABLE "autopilot_settings" (
	"brand_id" text PRIMARY KEY NOT NULL,
	"plan_on" boolean DEFAULT true NOT NULL,
	"pages_per_day" integer DEFAULT 2 NOT NULL,
	"signals_on" boolean DEFAULT true NOT NULL,
	"signal_drafts" boolean DEFAULT false NOT NULL,
	"signals_checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "autopilot_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "planned_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" text NOT NULL,
	"prompt_ids" uuid[] NOT NULL,
	"format" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"action_id" uuid,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"draft_id" uuid,
	"started_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "planned_pages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "wordpress_sites" (
	"brand_id" text PRIMARY KEY NOT NULL,
	"site_url" text NOT NULL,
	"api_url" text NOT NULL,
	"username" text NOT NULL,
	"encrypted_password" text NOT NULL,
	"post_type" text DEFAULT 'posts' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wordpress_sites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_drafts" ADD COLUMN "wordpress_id" integer;--> statement-breakpoint
ALTER TABLE "content_drafts" ADD COLUMN "wordpress_type" text;--> statement-breakpoint
ALTER TABLE "prompt_runs" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "prompts" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "autopilot_settings" ADD CONSTRAINT "autopilot_settings_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_pages" ADD CONSTRAINT "planned_pages_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_pages" ADD CONSTRAINT "planned_pages_action_id_brand_actions_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."brand_actions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_pages" ADD CONSTRAINT "planned_pages_draft_id_content_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."content_drafts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wordpress_sites" ADD CONSTRAINT "wordpress_sites_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planned_pages_brand_id_status_idx" ON "planned_pages" USING btree ("brand_id","status");