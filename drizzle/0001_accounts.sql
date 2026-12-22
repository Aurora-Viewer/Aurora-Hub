CREATE TYPE "public"."person_role" AS ENUM('resident', 'tester', 'qa', 'moderator', 'community', 'developer', 'manager', 'founder');--> statement-breakpoint
CREATE TABLE "session" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"person_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "setting" (
	"name" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sign_in_code" (
	"ticket_hash" text PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"avatar_key" uuid NOT NULL,
	"username" text NOT NULL,
	"tries_left" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "person" DROP CONSTRAINT "person_username_unique";--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "avatar_key" uuid;--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "role" "person_role" DEFAULT 'resident' NOT NULL;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_person_idx" ON "session" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "sign_in_code_avatar_idx" ON "sign_in_code" USING btree ("avatar_key","created_at");--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_avatar_key_unique" UNIQUE("avatar_key");