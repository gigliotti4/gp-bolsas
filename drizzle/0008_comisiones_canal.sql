CREATE TABLE "comisiones_canal" (
	"canal" text PRIMARY KEY NOT NULL,
	"primera" double precision DEFAULT 0 NOT NULL,
	"siguientes" double precision DEFAULT 0 NOT NULL,
	"actualizado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "canal" text;--> statement-breakpoint
ALTER TABLE "vendedores" DROP COLUMN "comision";