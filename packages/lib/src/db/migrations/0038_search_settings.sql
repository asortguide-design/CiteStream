CREATE TABLE "search_settings" (
	"brand_id" text PRIMARY KEY NOT NULL,
	"search_console_on" boolean DEFAULT true NOT NULL,
	"dataforseo_on" boolean DEFAULT false NOT NULL,
	"property_url" text,
	"account_email" text,
	"encrypted_credentials" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "search_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "search_settings" ADD CONSTRAINT "search_settings_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;