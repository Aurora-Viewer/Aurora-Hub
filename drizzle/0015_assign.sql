CREATE TABLE "work" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "work_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"post_id" integer NOT NULL,
	"what" text NOT NULL,
	"about_id" uuid,
	"why" text,
	"came_from" integer,
	"step_id" integer,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone,
	CONSTRAINT "work_why_only_when_highlighted" CHECK ("work"."why" is null or "work"."what" = 'highlighted')
);
--> statement-breakpoint
ALTER TABLE "work" ADD CONSTRAINT "work_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work" ADD CONSTRAINT "work_about_id_person_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work" ADD CONSTRAINT "work_came_from_post_id_fk" FOREIGN KEY ("came_from") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work" ADD CONSTRAINT "work_step_id_post_step_id_fk" FOREIGN KEY ("step_id") REFERENCES "public"."post_step"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work" ADD CONSTRAINT "work_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "work_post_idx" ON "work" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "work_about_idx" ON "work" USING btree ("about_id");--> statement-breakpoint
CREATE INDEX "work_came_from_idx" ON "work" USING btree ("came_from");--> statement-breakpoint
CREATE INDEX "work_step_idx" ON "work" USING btree ("step_id");--> statement-breakpoint
CREATE INDEX "work_person_idx" ON "work" USING btree ("person_id");