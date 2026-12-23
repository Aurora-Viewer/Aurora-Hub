CREATE TABLE "crash" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "crash_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"signature" text NOT NULL,
	"kind" text NOT NULL,
	"place" text,
	"keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"whole" boolean DEFAULT true NOT NULL,
	"first_at" timestamp with time zone NOT NULL,
	"last_at" timestamp with time zone NOT NULL,
	"ai_title" text,
	"ai_says" text,
	"tries" integer DEFAULT 0 NOT NULL,
	"tried_at" timestamp with time zone,
	CONSTRAINT "crash_signature_unique" UNIQUE("signature")
);
--> statement-breakpoint
CREATE TABLE "crash_count" (
	"crash_id" integer NOT NULL,
	"what" text NOT NULL,
	"name" text NOT NULL,
	"reports" integer NOT NULL,
	CONSTRAINT "crash_count_crash_id_what_name_pk" PRIMARY KEY("crash_id","what","name")
);
--> statement-breakpoint
CREATE TABLE "crash_decision" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "crash_decision_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"crash_id" integer NOT NULL,
	"what" text NOT NULL,
	"post_id" integer,
	"text" text,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "crash_report" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "crash_report_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"crash_id" integer NOT NULL,
	"digest" text NOT NULL,
	"version" text NOT NULL,
	"system" text NOT NULL,
	"card" text NOT NULL,
	"family" text NOT NULL,
	"driver" text,
	"settings" text[] DEFAULT '{}'::text[] NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crash_report_digest_unique" UNIQUE("digest")
);
--> statement-breakpoint
ALTER TABLE "crash_count" ADD CONSTRAINT "crash_count_crash_id_crash_id_fk" FOREIGN KEY ("crash_id") REFERENCES "public"."crash"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crash_decision" ADD CONSTRAINT "crash_decision_crash_id_crash_id_fk" FOREIGN KEY ("crash_id") REFERENCES "public"."crash"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crash_decision" ADD CONSTRAINT "crash_decision_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crash_decision" ADD CONSTRAINT "crash_decision_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crash_report" ADD CONSTRAINT "crash_report_crash_id_crash_id_fk" FOREIGN KEY ("crash_id") REFERENCES "public"."crash"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crash_first_idx" ON "crash" USING btree ("first_at");--> statement-breakpoint
CREATE INDEX "crash_decision_crash_idx" ON "crash_decision" USING btree ("crash_id");--> statement-breakpoint
CREATE INDEX "crash_decision_post_idx" ON "crash_decision" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "crash_decision_person_idx" ON "crash_decision" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "crash_report_crash_idx" ON "crash_report" USING btree ("crash_id","created_at");--> statement-breakpoint
CREATE INDEX "crash_report_created_idx" ON "crash_report" USING btree ("created_at");