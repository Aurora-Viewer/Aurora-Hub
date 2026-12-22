CREATE TABLE "change" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"what" text NOT NULL,
	"about_id" uuid,
	"role" "person_role",
	"name" text,
	"before" text NOT NULL,
	"after" text NOT NULL,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role_right" (
	"role" "person_role" NOT NULL,
	"right" text NOT NULL,
	"has" boolean NOT NULL,
	CONSTRAINT "role_right_role_right_pk" PRIMARY KEY("role","right")
);
--> statement-breakpoint
ALTER TABLE "change" ADD CONSTRAINT "change_about_id_person_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change" ADD CONSTRAINT "change_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "change_about_idx" ON "change" USING btree ("about_id");--> statement-breakpoint
CREATE INDEX "change_person_idx" ON "change" USING btree ("person_id");