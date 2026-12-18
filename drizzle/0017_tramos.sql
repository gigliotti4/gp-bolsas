CREATE TABLE "ot_tramos" (
	"id" serial PRIMARY KEY NOT NULL,
	"etapa_id" integer NOT NULL,
	"maquina_id" integer,
	"operario_id" integer,
	"inicio" timestamp NOT NULL,
	"fin" timestamp,
	"producido" double precision,
	"unidad" text,
	"scrap" double precision,
	"cierre" text,
	"motivo" text,
	"nota" text,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ot_tramos" ADD CONSTRAINT "ot_tramos_etapa_id_ot_etapas_id_fk" FOREIGN KEY ("etapa_id") REFERENCES "public"."ot_etapas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_tramos" ADD CONSTRAINT "ot_tramos_maquina_id_maquinas_id_fk" FOREIGN KEY ("maquina_id") REFERENCES "public"."maquinas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_tramos" ADD CONSTRAINT "ot_tramos_operario_id_operarios_id_fk" FOREIGN KEY ("operario_id") REFERENCES "public"."operarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ot_tramos_etapa_idx" ON "ot_tramos" USING btree ("etapa_id");--> statement-breakpoint
CREATE INDEX "ot_tramos_inicio_idx" ON "ot_tramos" USING btree ("inicio");--> statement-breakpoint
CREATE UNIQUE INDEX "ot_tramos_abierto_uq" ON "ot_tramos" USING btree ("etapa_id") WHERE "ot_tramos"."fin" is null;