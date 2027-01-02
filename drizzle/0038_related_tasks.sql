CREATE TABLE "task_link" (
	"one_id" integer NOT NULL,
	"other_id" integer NOT NULL,
	CONSTRAINT "task_link_one_id_other_id_pk" PRIMARY KEY("one_id","other_id"),
	CONSTRAINT "task_link_has_one_way" CHECK ("task_link"."one_id" < "task_link"."other_id")
);
--> statement-breakpoint
ALTER TABLE "task_link" ADD CONSTRAINT "task_link_one_id_task_id_fk" FOREIGN KEY ("one_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_link" ADD CONSTRAINT "task_link_other_id_task_id_fk" FOREIGN KEY ("other_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_link_other_idx" ON "task_link" USING btree ("other_id");