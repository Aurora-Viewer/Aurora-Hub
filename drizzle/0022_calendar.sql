CREATE TABLE "calendar_event" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "calendar_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"title" text,
	"text" text,
	"day" date NOT NULL,
	"time" text,
	"zone" text NOT NULL,
	"minutes" integer,
	"days" integer DEFAULT 1 NOT NULL,
	"repeat" jsonb,
	"skipped" text[] DEFAULT '{}'::text[] NOT NULL,
	"part_of" integer,
	"instead_of" date,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "calendar_link" (
	"person_id" uuid PRIMARY KEY NOT NULL,
	"fingerprint" text NOT NULL,
	"locale" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_link_fingerprint_unique" UNIQUE("fingerprint")
);
--> statement-breakpoint
ALTER TABLE "calendar_event" ADD CONSTRAINT "calendar_event_part_of_calendar_event_id_fk" FOREIGN KEY ("part_of") REFERENCES "public"."calendar_event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_event" ADD CONSTRAINT "calendar_event_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_link" ADD CONSTRAINT "calendar_link_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_event_day_idx" ON "calendar_event" USING btree ("day");--> statement-breakpoint
CREATE INDEX "calendar_event_part_of_idx" ON "calendar_event" USING btree ("part_of");--> statement-breakpoint
CREATE INDEX "calendar_event_person_idx" ON "calendar_event" USING btree ("person_id");