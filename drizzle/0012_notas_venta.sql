CREATE TABLE "notas_venta" (
	"id" serial PRIMARY KEY NOT NULL,
	"punto_venta" integer DEFAULT 1 NOT NULL,
	"numero" integer NOT NULL,
	"presupuesto_id" integer NOT NULL,
	"cliente_id" integer NOT NULL,
	"fecha" date NOT NULL,
	"vendedor" text,
	"condicion_venta" text NOT NULL,
	"condicion_entrega" text NOT NULL,
	"observaciones" text,
	"total" double precision NOT NULL,
	"estado" text DEFAULT 'emitida' NOT NULL,
	"creado_por" integer NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"anulada_en" timestamp
);
--> statement-breakpoint
CREATE TABLE "notas_venta_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"nota_id" integer NOT NULL,
	"orden" integer NOT NULL,
	"presupuesto_item_id" integer,
	"codigo" text,
	"descripcion" text NOT NULL,
	"cantidad" double precision NOT NULL,
	"unidad" text DEFAULT 'Unid' NOT NULL,
	"precio" double precision NOT NULL,
	"subtotal" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notas_venta" ADD CONSTRAINT "notas_venta_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_venta" ADD CONSTRAINT "notas_venta_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_venta" ADD CONSTRAINT "notas_venta_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_venta_items" ADD CONSTRAINT "notas_venta_items_nota_id_notas_venta_id_fk" FOREIGN KEY ("nota_id") REFERENCES "public"."notas_venta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_venta_items" ADD CONSTRAINT "notas_venta_items_presupuesto_item_id_presupuesto_items_id_fk" FOREIGN KEY ("presupuesto_item_id") REFERENCES "public"."presupuesto_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "notas_venta_numero_uq" ON "notas_venta" USING btree ("punto_venta","numero");--> statement-breakpoint
CREATE INDEX "notas_venta_presupuesto_idx" ON "notas_venta" USING btree ("presupuesto_id");--> statement-breakpoint
CREATE INDEX "notas_venta_cliente_idx" ON "notas_venta" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "notas_venta_items_nota_idx" ON "notas_venta_items" USING btree ("nota_id");