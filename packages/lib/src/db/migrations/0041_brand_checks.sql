CREATE TABLE "brand_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"request_key" text NOT NULL,
	"website" text NOT NULL,
	"city" text,
	"rival" text,
	"visitor" text NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "brand_checks_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "brand_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "brand_checks_request_key_idx" ON "brand_checks" USING btree ("request_key","created_at");--> statement-breakpoint
CREATE INDEX "brand_checks_created_at_idx" ON "brand_checks" USING btree ("created_at");