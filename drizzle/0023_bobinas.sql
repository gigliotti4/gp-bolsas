CREATE TABLE "ot_bobinas" (
	"id" serial PRIMARY KEY NOT NULL,
	"orden_id" integer NOT NULL,
	"numero" integer NOT NULL,
	"metros" double precision NOT NULL,
	"kg" double precision NOT NULL,
	"extruida_en" timestamp NOT NULL,
	"extruida_por" integer,
	"extrusion_tramo_id" integer,
	"impresa_en" timestamp,
	"impresa_por" integer,
	"impresion_tramo_id" integer,
	"consumida_en" timestamp,
	"consumida_por" integer,
	"confeccion_tramo_id" integer
);
--> statement-breakpoint
ALTER TABLE "ot_bobinas" ADD CONSTRAINT "ot_bobinas_orden_id_ordenes_trabajo_id_fk" FOREIGN KEY ("orden_id") REFERENCES "public"."ordenes_trabajo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_bobinas" ADD CONSTRAINT "ot_bobinas_extruida_por_usuarios_id_fk" FOREIGN KEY ("extruida_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_bobinas" ADD CONSTRAINT "ot_bobinas_extrusion_tramo_id_ot_tramos_id_fk" FOREIGN KEY ("extrusion_tramo_id") REFERENCES "public"."ot_tramos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_bobinas" ADD CONSTRAINT "ot_bobinas_impresa_por_usuarios_id_fk" FOREIGN KEY ("impresa_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_bobinas" ADD CONSTRAINT "ot_bobinas_impresion_tramo_id_ot_tramos_id_fk" FOREIGN KEY ("impresion_tramo_id") REFERENCES "public"."ot_tramos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_bobinas" ADD CONSTRAINT "ot_bobinas_consumida_por_usuarios_id_fk" FOREIGN KEY ("consumida_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_bobinas" ADD CONSTRAINT "ot_bobinas_confeccion_tramo_id_ot_tramos_id_fk" FOREIGN KEY ("confeccion_tramo_id") REFERENCES "public"."ot_tramos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ot_bobinas_orden_numero_uq" ON "ot_bobinas" USING btree ("orden_id","numero");