CREATE TABLE "cotizaciones_dolar" (
	"id" serial PRIMARY KEY NOT NULL,
	"compra" double precision,
	"venta" double precision NOT NULL,
	"fuente" text NOT NULL,
	"fecha_fuente" text,
	"obtenido_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "parametros_costo" ADD COLUMN "dolar_modo" text DEFAULT 'bna' NOT NULL;