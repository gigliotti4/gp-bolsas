CREATE TABLE "asistente_conversaciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"sesion_id" text,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"actualizado_en" timestamp DEFAULT now() NOT NULL,
	"mensajes" integer DEFAULT 0 NOT NULL,
	"pagina" text,
	"cierre" text
);
--> statement-breakpoint
CREATE TABLE "asistente_mensajes" (
	"id" serial PRIMARY KEY NOT NULL,
	"conversacion_id" integer NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"rol" text NOT NULL,
	"texto" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pedidos_web" ADD COLUMN "origen" text DEFAULT 'cotizador' NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos_web" ADD COLUMN "conversacion_id" integer;--> statement-breakpoint
ALTER TABLE "pedidos_web" ADD COLUMN "evento_asistente" text;--> statement-breakpoint
ALTER TABLE "asistente_mensajes" ADD CONSTRAINT "asistente_mensajes_conversacion_id_asistente_conversaciones_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."asistente_conversaciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asistente_conversaciones_token_idx" ON "asistente_conversaciones" USING btree ("token");--> statement-breakpoint
CREATE INDEX "asistente_conversaciones_fecha_idx" ON "asistente_conversaciones" USING btree ("actualizado_en");--> statement-breakpoint
CREATE INDEX "asistente_mensajes_conversacion_idx" ON "asistente_mensajes" USING btree ("conversacion_id","id");--> statement-breakpoint
ALTER TABLE "pedidos_web" ADD CONSTRAINT "pedidos_web_conversacion_id_asistente_conversaciones_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."asistente_conversaciones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pedidos_web_evento_asistente_idx" ON "pedidos_web" USING btree ("evento_asistente");