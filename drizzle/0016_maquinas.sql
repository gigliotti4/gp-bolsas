CREATE TABLE "maquinas" (
	"id" serial PRIMARY KEY NOT NULL,
	"sector" text NOT NULL,
	"nombre" text NOT NULL,
	"codigo" text,
	"orden" integer DEFAULT 0 NOT NULL,
	"horas_por_dia" double precision NOT NULL,
	"dias_por_semana" integer DEFAULT 5 NOT NULL,
	"principal" boolean DEFAULT false NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "operarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"sector" text,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ot_etapas" ADD COLUMN "maquina_id" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "maquinas_nombre_uq" ON "maquinas" USING btree ("nombre");--> statement-breakpoint
CREATE UNIQUE INDEX "operarios_nombre_uq" ON "operarios" USING btree ("nombre");--> statement-breakpoint
ALTER TABLE "ot_etapas" ADD CONSTRAINT "ot_etapas_maquina_id_maquinas_id_fk" FOREIGN KEY ("maquina_id") REFERENCES "public"."maquinas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Maquinas de la planta, como en el Excel "Detalle Mensual 2026". Extrusoras 24 h; impresion y confeccion un turno de 9 h; 5 dias por semana.
INSERT INTO "maquinas" ("sector", "nombre", "codigo", "orden", "horas_por_dia", "dias_por_semana", "principal") VALUES
	('extrusion', 'Extrusora 1', '1', 1, 24, 5, false),
	('extrusion', 'Extrusora 2', '2', 2, 24, 5, false),
	('extrusion', 'Extrusora 3', '3', 3, 24, 5, true),
	('impresion', 'Impresora 1 (4 colores)', NULL, 4, 9, 5, false),
	('impresion', 'Impresora 2 (6 colores)', NULL, 5, 9, 5, true),
	('confeccion', 'Fondo 1 (2 pistas)', NULL, 6, 9, 5, false),
	('confeccion', 'Fondo 2 (4 pistas)', NULL, 7, 9, 5, true),
	('confeccion', 'Lateral', NULL, 8, 9, 5, false),
	('confeccion', 'Troqueladora', NULL, 9, 9, 5, false)
ON CONFLICT ("nombre") DO NOTHING;
