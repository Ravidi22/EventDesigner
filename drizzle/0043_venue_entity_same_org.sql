-- EVE-163: a venue may be billed only under its OWN organisation's legal entity, in the database
-- too. The single-column key (entity_id → legal_entities.id) let a row name another business's
-- entity; only the app (setVenueEntity, issuerFor) kept it out.
--
-- ⚠ Ordered by hand: drizzle-kit wrote the foreign key before the UNIQUE it points at, and Postgres
-- refuses that (42830, "there is no unique constraint matching given keys"). The UNIQUE comes first.
-- `id` is the primary key, so the UNIQUE cannot fail on existing rows. The foreign key fails if any
-- row maps a venue to another organisation's entity: count them first (the query in the PR body):
--   SELECT count(*) FROM venue_billing_entities vbe JOIN legal_entities le ON le.id = vbe.entity_id
--   WHERE le.organization_id <> vbe.organization_id;   -- must be 0
-- ON DELETE CASCADE / ON UPDATE NO ACTION, as 0041's key had it.
ALTER TABLE "legal_entities" ADD CONSTRAINT "legal_entities_org_id_key" UNIQUE("organization_id","id");--> statement-breakpoint
ALTER TABLE "venue_billing_entities" DROP CONSTRAINT "venue_billing_entities_entity_id_legal_entities_id_fk";
--> statement-breakpoint
ALTER TABLE "venue_billing_entities" ADD CONSTRAINT "venue_billing_entities_entity_fk" FOREIGN KEY ("organization_id","entity_id") REFERENCES "public"."legal_entities"("organization_id","id") ON DELETE cascade ON UPDATE no action;
