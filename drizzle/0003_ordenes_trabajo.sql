CREATE TABLE "ordenes_trabajo" (
	"id" serial PRIMARY KEY NOT NULL,
	"numero" text NOT NULL,
	"cliente_id" integer NOT NULL,
	"presupuesto_id" integer,
	"presupuesto_item_id" integer,
	"creado_por" integer NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"oc" text,
	"trabajo" text NOT NULL,
	"codigo_interno" text,
	"fecha_entrega" date NOT NULL,
	"datos" jsonb NOT NULL,
	"calculo" jsonb NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"actualizado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_presupuesto_item_id_presupuesto_items_id_fk" FOREIGN KEY ("presupuesto_item_id") REFERENCES "public"."presupuesto_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ordenes_numero_uq" ON "ordenes_trabajo" USING btree ("numero");--> statement-breakpoint
CREATE INDEX "ordenes_cliente_idx" ON "ordenes_trabajo" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "ordenes_estado_idx" ON "ordenes_trabajo" USING btree ("estado");--> statement-breakpoint
CREATE INDEX "ordenes_presupuesto_idx" ON "ordenes_trabajo" USING btree ("presupuesto_id");