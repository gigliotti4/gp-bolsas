CREATE TABLE "ventas_ipn" (
	"id" serial PRIMARY KEY NOT NULL,
	"id_operacion" integer NOT NULL,
	"id_transaccion" integer,
	"sucursal" text,
	"fecha" date NOT NULL,
	"fecha_carga" timestamp,
	"tipo" text NOT NULL,
	"punto_venta" integer NOT NULL,
	"numero" integer NOT NULL,
	"tipo_asociado" text,
	"numero_asociado" text,
	"nota_venta" text,
	"cliente_id" integer,
	"cliente_id_ipn" integer,
	"cliente_codigo" text,
	"razon_social" text,
	"documento" text,
	"condicion_iva" text,
	"vendedor" text,
	"condicion_venta" text,
	"condicion_entrega" text,
	"lista_precios" text,
	"vencimiento" date,
	"cae" text,
	"neto" double precision NOT NULL,
	"iva_105" double precision DEFAULT 0 NOT NULL,
	"iva_21" double precision DEFAULT 0 NOT NULL,
	"otros" double precision DEFAULT 0 NOT NULL,
	"total" double precision NOT NULL,
	"moneda" text,
	"tipo_cambio" double precision,
	"usuario" text,
	"observaciones" text,
	"importado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ventas_ipn_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"venta_id" integer NOT NULL,
	"id_fila" integer NOT NULL,
	"articulo_id" integer,
	"id_articulo_ipn" integer,
	"codigo" text,
	"descripcion" text,
	"costo" double precision,
	"cantidad" double precision,
	"precio_unitario" double precision,
	"descuento_unitario" double precision,
	"subtotal" double precision,
	"alicuota" double precision
);
--> statement-breakpoint
ALTER TABLE "ventas_ipn" ADD CONSTRAINT "ventas_ipn_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_ipn_items" ADD CONSTRAINT "ventas_ipn_items_venta_id_ventas_ipn_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."ventas_ipn"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas_ipn_items" ADD CONSTRAINT "ventas_ipn_items_articulo_id_articulos_id_fk" FOREIGN KEY ("articulo_id") REFERENCES "public"."articulos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ventas_ipn_operacion_uq" ON "ventas_ipn" USING btree ("id_operacion");--> statement-breakpoint
CREATE INDEX "ventas_ipn_fecha_idx" ON "ventas_ipn" USING btree ("fecha");--> statement-breakpoint
CREATE INDEX "ventas_ipn_cliente_idx" ON "ventas_ipn" USING btree ("cliente_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ventas_ipn_items_fila_uq" ON "ventas_ipn_items" USING btree ("id_fila");--> statement-breakpoint
CREATE INDEX "ventas_ipn_items_venta_idx" ON "ventas_ipn_items" USING btree ("venta_id");--> statement-breakpoint
CREATE INDEX "ventas_ipn_items_articulo_idx" ON "ventas_ipn_items" USING btree ("articulo_id");