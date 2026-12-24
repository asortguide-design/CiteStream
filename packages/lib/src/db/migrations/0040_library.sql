CREATE TABLE "library_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"url" text,
	"text" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"failure" text,
	"started_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "library_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "library_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"rank" integer NOT NULL,
	"point" text NOT NULL,
	"quote" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "library_points" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "brand_opportunities" ADD COLUMN "library_points" jsonb;--> statement-breakpoint
ALTER TABLE "library_points" ADD CONSTRAINT "library_points_document_id_library_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."library_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "library_documents_status_idx" ON "library_documents" USING btree ("status");--> statement-breakpoint
CREATE INDEX "library_points_document_id_idx" ON "library_points" USING btree ("document_id");