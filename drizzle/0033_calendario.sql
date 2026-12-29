CREATE TABLE "calendario_planta" (
	"id" serial PRIMARY KEY NOT NULL,
	"desde" date NOT NULL,
	"hasta" date NOT NULL,
	"maquina_id" integer,
	"motivo" text NOT NULL,
	"detalle" text,
	"creado_por" integer NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "control_ajustes" (
	"id" integer PRIMARY KEY NOT NULL,
	"medicion_desde" date,
	"actualizado_por" integer,
	"actualizado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "metas_extrusion" (
	"mes" text PRIMARY KEY NOT NULL,
	"kg" double precision NOT NULL,
	"actualizado_por" integer NOT NULL,
	"actualizado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "calendario_planta" ADD CONSTRAINT "calendario_planta_maquina_id_maquinas_id_fk" FOREIGN KEY ("maquina_id") REFERENCES "public"."maquinas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendario_planta" ADD CONSTRAINT "calendario_planta_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "control_ajustes" ADD CONSTRAINT "control_ajustes_actualizado_por_usuarios_id_fk" FOREIGN KEY ("actualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "metas_extrusion" ADD CONSTRAINT "metas_extrusion_actualizado_por_usuarios_id_fk" FOREIGN KEY ("actualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;