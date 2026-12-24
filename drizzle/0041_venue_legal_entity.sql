CREATE TABLE "legal_entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"vat_status" text DEFAULT 'licensed' NOT NULL,
	"number" text NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"logo_url" text,
	"bank_details" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "venue_billing_entities" (
	"organization_id" uuid NOT NULL,
	"venue_id" uuid NOT NULL,
	"entity_id" uuid NOT NULL,
	CONSTRAINT "venue_billing_entities_organization_id_venue_id_pk" PRIMARY KEY("organization_id","venue_id")
);
--> statement-breakpoint
ALTER TABLE "billing_documents" ADD COLUMN "issuer" jsonb;--> statement-breakpoint
ALTER TABLE "venue_billing_entities" ADD CONSTRAINT "venue_billing_entities_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_billing_entities" ADD CONSTRAINT "venue_billing_entities_entity_id_legal_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."legal_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "legal_entities_org_number_key" ON "legal_entities" USING btree ("organization_id","number");--> statement-breakpoint
CREATE INDEX "venue_billing_entities_entity_idx" ON "venue_billing_entities" USING btree ("entity_id");--> statement-breakpoint
CREATE OR REPLACE FUNCTION billing_documents_frozen() RETURNS trigger AS $$
BEGIN
  -- A billing document may not change after it has a number (הוראות ניהול ספרים s.18, s.23א).
  -- Only the columns the law lets move after issue are open: the allocation number, the status
  -- stamps (original / sent / cancelled) with their details, and the superseding link.
  --
  -- 0030 (EVE-22): `issued_by` may become NULL, and nothing else (a person may be erased).
  -- 0041 (EVE-136): `issuer` — the seller as printed, the organisation's own details or a legal
  -- entity's — is frozen with the rest. It is the one column that says whose books the document is in.
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.event_id IS DISTINCT FROM OLD.event_id
     OR NEW.kind IS DISTINCT FROM OLD.kind
     OR NEW.series IS DISTINCT FROM OLD.series
     OR NEW.number IS DISTINCT FROM OLD.number
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR (NEW.issued_by IS DISTINCT FROM OLD.issued_by AND NEW.issued_by IS NOT NULL)
     OR NEW.document_date IS DISTINCT FROM OLD.document_date
     OR NEW.follows_id IS DISTINCT FROM OLD.follows_id
     OR NEW.design_document_id IS DISTINCT FROM OLD.design_document_id
     OR NEW.document_version IS DISTINCT FROM OLD.document_version
     OR NEW.customer IS DISTINCT FROM OLD.customer
     OR NEW.lines IS DISTINCT FROM OLD.lines
     OR NEW.totals IS DISTINCT FROM OLD.totals
     OR NEW.schedule IS DISTINCT FROM OLD.schedule
     OR NEW.payment IS DISTINCT FROM OLD.payment
     OR NEW.credit IS DISTINCT FROM OLD.credit
     OR NEW.issuer IS DISTINCT FROM OLD.issuer
     OR NEW.note IS DISTINCT FROM OLD.note
     OR NEW.content_hash IS DISTINCT FROM OLD.content_hash
  THEN
    RAISE EXCEPTION 'billing_documents are frozen after issue (document % % )', OLD.series, OLD.number
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
