CREATE TABLE "event_client_access" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"open_categories" text[] DEFAULT '{}' NOT NULL,
	"open_items" uuid[] DEFAULT '{}' NOT NULL,
	"closed_items" uuid[] DEFAULT '{}' NOT NULL,
	"prices" text DEFAULT 'off' NOT NULL,
	"start" jsonb,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_client_access_prices_check" CHECK ("event_client_access"."prices" in ('off', 'quote', 'items'))
);
--> statement-breakpoint
CREATE TABLE "sketch_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"thread_id" uuid,
	"anchor" jsonb,
	"body" text NOT NULL,
	"author_id" uuid,
	"author_side" text NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sketch_comments_side_check" CHECK ("sketch_comments"."author_side" in ('studio', 'client')),
	CONSTRAINT "sketch_comments_pin_check" CHECK (("sketch_comments"."thread_id" is null) = ("sketch_comments"."anchor" is not null))
);
--> statement-breakpoint
ALTER TABLE "studio_settings" ADD COLUMN "client_access_default" jsonb;--> statement-breakpoint
ALTER TABLE "event_client_access" ADD CONSTRAINT "event_client_access_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_client_access" ADD CONSTRAINT "event_client_access_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sketch_comments" ADD CONSTRAINT "sketch_comments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sketch_comments" ADD CONSTRAINT "sketch_comments_thread_id_sketch_comments_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."sketch_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sketch_comments" ADD CONSTRAINT "sketch_comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sketch_comments" ADD CONSTRAINT "sketch_comments_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_client_access_org_idx" ON "event_client_access" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "sketch_comments_org_idx" ON "sketch_comments" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "sketch_comments_event_idx" ON "sketch_comments" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "sketch_comments_thread_idx" ON "sketch_comments" USING btree ("thread_id");