CREATE TABLE "pedidos_web_archivos" (
	"id" serial PRIMARY KEY NOT NULL,
	"pedido_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"nombre" text NOT NULL,
	"mime" text NOT NULL,
	"tamano" integer NOT NULL,
	"datos" text NOT NULL,
	"detalle" text,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pedidos_web_archivos" ADD CONSTRAINT "pedidos_web_archivos_pedido_id_pedidos_web_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos_web"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pedidos_web_archivos_pedido_idx" ON "pedidos_web_archivos" USING btree ("pedido_id");--> statement-breakpoint
CREATE INDEX "pedidos_web_archivos_creado_idx" ON "pedidos_web_archivos" USING btree ("creado_en");