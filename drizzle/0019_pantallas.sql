CREATE TABLE "pantallas" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"sector" text NOT NULL,
	"codigo" text NOT NULL,
	"ultimo_acceso_en" timestamp,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "pantallas_codigo_uq" ON "pantallas" USING btree ("codigo");