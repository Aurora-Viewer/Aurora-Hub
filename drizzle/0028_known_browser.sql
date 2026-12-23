CREATE TABLE "known_browser" (
	"browser_hash" text PRIMARY KEY NOT NULL,
	"person_id" uuid NOT NULL,
	"last_used_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sign_in_code" ADD COLUMN "browser_hash" text;--> statement-breakpoint
ALTER TABLE "known_browser" ADD CONSTRAINT "known_browser_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "known_browser_person_idx" ON "known_browser" USING btree ("person_id");