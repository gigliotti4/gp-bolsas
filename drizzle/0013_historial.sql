CREATE TABLE "historial" (
	"id" serial PRIMARY KEY NOT NULL,
	"entidad" text NOT NULL,
	"entidad_id" integer NOT NULL,
	"accion" text NOT NULL,
	"usuario_id" integer NOT NULL,
	"resumen" text NOT NULL,
	"cambios" jsonb,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "historial" ADD CONSTRAINT "historial_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "historial_entidad_idx" ON "historial" USING btree ("entidad","entidad_id","creado_en");--> statement-breakpoint
CREATE INDEX "historial_usuario_idx" ON "historial" USING btree ("usuario_id","creado_en");--> statement-breakpoint
CREATE INDEX "historial_creado_idx" ON "historial" USING btree ("creado_en");