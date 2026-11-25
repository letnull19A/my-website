import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "login_codes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer NOT NULL,
  	"code_hash" varchar NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"attempts" numeric DEFAULT 0 NOT NULL,
  	"consumed_at" timestamp(3) with time zone,
  	"requested_from" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "telegram_sessions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer NOT NULL,
  	"token_hash" varchar NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"last_used_at" timestamp(3) with time zone,
  	"ip" varchar,
  	"user_agent" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "users" ADD COLUMN "telegram_chat_id" varchar;
  ALTER TABLE "users" ADD COLUMN "last_login_at" timestamp(3) with time zone;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "login_codes_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "telegram_sessions_id" integer;
  ALTER TABLE "login_codes" ADD CONSTRAINT "login_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "telegram_sessions" ADD CONSTRAINT "telegram_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "login_codes_user_idx" ON "login_codes" USING btree ("user_id");
  CREATE INDEX "login_codes_code_hash_idx" ON "login_codes" USING btree ("code_hash");
  CREATE INDEX "login_codes_expires_at_idx" ON "login_codes" USING btree ("expires_at");
  CREATE INDEX "login_codes_updated_at_idx" ON "login_codes" USING btree ("updated_at");
  CREATE INDEX "login_codes_created_at_idx" ON "login_codes" USING btree ("created_at");
  CREATE INDEX "telegram_sessions_user_idx" ON "telegram_sessions" USING btree ("user_id");
  CREATE UNIQUE INDEX "telegram_sessions_token_hash_idx" ON "telegram_sessions" USING btree ("token_hash");
  CREATE INDEX "telegram_sessions_expires_at_idx" ON "telegram_sessions" USING btree ("expires_at");
  CREATE INDEX "telegram_sessions_updated_at_idx" ON "telegram_sessions" USING btree ("updated_at");
  CREATE INDEX "telegram_sessions_created_at_idx" ON "telegram_sessions" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_login_codes_fk" FOREIGN KEY ("login_codes_id") REFERENCES "public"."login_codes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_telegram_sessions_fk" FOREIGN KEY ("telegram_sessions_id") REFERENCES "public"."telegram_sessions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_login_codes_id_idx" ON "payload_locked_documents_rels" USING btree ("login_codes_id");
  CREATE INDEX "payload_locked_documents_rels_telegram_sessions_id_idx" ON "payload_locked_documents_rels" USING btree ("telegram_sessions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels"
     DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_login_codes_fk";
  ALTER TABLE "payload_locked_documents_rels"
     DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_telegram_sessions_fk";

  DROP INDEX IF EXISTS "payload_locked_documents_rels_login_codes_id_idx";
  DROP INDEX IF EXISTS "payload_locked_documents_rels_telegram_sessions_id_idx";

  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "login_codes_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "telegram_sessions_id";
  ALTER TABLE "users" DROP COLUMN IF EXISTS "telegram_chat_id";
  ALTER TABLE "users" DROP COLUMN IF EXISTS "last_login_at";

  DROP TABLE IF EXISTS "login_codes" CASCADE;
  DROP TABLE IF EXISTS "telegram_sessions" CASCADE;`)
}
