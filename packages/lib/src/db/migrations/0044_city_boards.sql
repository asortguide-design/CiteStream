CREATE TABLE "city_boards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"city" text NOT NULL,
	"category" text NOT NULL,
	"questions" text[] DEFAULT '{}' NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"started_at" timestamp with time zone,
	"published" boolean DEFAULT false NOT NULL,
	"hidden" text[] DEFAULT '{}' NOT NULL,
	"result" jsonb,
	"ran_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "city_boards_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "city_boards" ENABLE ROW LEVEL SECURITY;