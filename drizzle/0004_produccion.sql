CREATE TABLE "ot_etapas" (
	"id" serial PRIMARY KEY NOT NULL,
	"orden_id" integer NOT NULL,
	"sector" text NOT NULL,
	"orden" integer NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"iniciada_en" timestamp,
	"ultimo_inicio_en" timestamp,
	"minutos_trabajados" double precision DEFAULT 0 NOT NULL,
	"terminada_en" timestamp,
	"producido" double precision,
	"unidad_producido" text,
	"merma" double precision,
	"observaciones" text,
	"problema" boolean DEFAULT false NOT NULL,
	"problema_nota" text,
	"actualizado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presupuesto_eventos" (
	"id" serial PRIMARY KEY NOT NULL,
	"presupuesto_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"de" text,
	"a" text,
	"nota" text,
	"usuario_id" integer NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "presupuestos" ADD COLUMN "estado_en" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "presupuestos" SET "estado_en" = "actualizado_en";--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "sector" text;--> statement-breakpoint
ALTER TABLE "ot_etapas" ADD CONSTRAINT "ot_etapas_orden_id_ordenes_trabajo_id_fk" FOREIGN KEY ("orden_id") REFERENCES "public"."ordenes_trabajo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_eventos" ADD CONSTRAINT "presupuesto_eventos_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_eventos" ADD CONSTRAINT "presupuesto_eventos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ot_etapas_orden_sector_uq" ON "ot_etapas" USING btree ("orden_id","sector");--> statement-breakpoint
CREATE INDEX "ot_etapas_sector_estado_idx" ON "ot_etapas" USING btree ("sector","estado");--> statement-breakpoint
CREATE INDEX "presupuesto_eventos_presupuesto_idx" ON "presupuesto_eventos" USING btree ("presupuesto_id","creado_en");