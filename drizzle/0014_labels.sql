CREATE TABLE "label" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "label_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"colour" text NOT NULL,
	"is_kind" boolean DEFAULT false NOT NULL,
	"in_freeze" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "label_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "post_label" (
	"post_id" integer NOT NULL,
	"label_id" integer NOT NULL,
	CONSTRAINT "post_label_post_id_label_id_pk" PRIMARY KEY("post_id","label_id")
);
--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "labels" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "issue" ADD COLUMN "anyway" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "post_label" ADD CONSTRAINT "post_label_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_label" ADD CONSTRAINT "post_label_label_id_label_id_fk" FOREIGN KEY ("label_id") REFERENCES "public"."label"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_label_label_idx" ON "post_label" USING btree ("label_id");--> statement-breakpoint
INSERT INTO "label" ("name", "colour", "is_kind", "in_freeze") VALUES
	('fix', 'danger', true, true),
	('performance', 'warn', true, true),
	('feature', 'success', true, false),
	('docs', 'text-3', true, false),
	('audio-voice', 'warn', false, false),
	('avatar', 'violet', false, false),
	('build-tools', 'amber', false, false),
	('chat', 'indigo', false, false),
	('contact-group', 'amber', false, false),
	('inventory', 'teal', false, false),
	('macos', 'text-3', false, false),
	('nameplate', 'violet', false, false),
	('network', 'teal', false, false),
	('opensim', 'text-3', false, false),
	('render', 'violet', false, false),
	('tooling', 'text-3', false, false),
	('ui', 'indigo', false, false),
	('world', 'success', false, false);
