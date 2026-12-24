CREATE TABLE "pitches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"check_id" uuid NOT NULL,
	"token" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pitches_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "pitches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "report_looks" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"logo" text,
	"contact" text,
	"hide_credit" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "report_looks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pitches" ADD CONSTRAINT "pitches_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pitches" ADD CONSTRAINT "pitches_check_id_brand_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."brand_checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pitches" ADD CONSTRAINT "pitches_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_looks" ADD CONSTRAINT "report_looks_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pitches_organization_id_created_at_idx" ON "pitches" USING btree ("organization_id","created_at");