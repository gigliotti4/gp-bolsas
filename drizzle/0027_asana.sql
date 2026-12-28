CREATE TABLE "asana_sincronizacion" (
	"id" integer PRIMARY KEY NOT NULL,
	"desde" timestamp with time zone NOT NULL,
	"corrida_en" timestamp with time zone,
	"ok" boolean,
	"resumen" text
);
--> statement-breakpoint
CREATE TABLE "asana_tareas" (
	"gid" text PRIMARY KEY NOT NULL,
	"orden_id" integer,
	"nombre" text NOT NULL,
	"ubicacion" text NOT NULL,
	"modificada_en" timestamp with time zone NOT NULL,
	"lectura" jsonb,
	"adjuntos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"estado" text NOT NULL,
	"mensaje" text,
	"sincronizada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asana_tareas_orden_id_unique" UNIQUE("orden_id")
);
--> statement-breakpoint
ALTER TABLE "asana_tareas" ADD CONSTRAINT "asana_tareas_orden_id_ordenes_trabajo_id_fk" FOREIGN KEY ("orden_id") REFERENCES "public"."ordenes_trabajo"("id") ON DELETE set null ON UPDATE no action;