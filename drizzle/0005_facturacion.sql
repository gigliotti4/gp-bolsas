CREATE TABLE "articulos" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo" text NOT NULL,
	"descripcion" text NOT NULL,
	"categoria_id" integer,
	"cliente_id" integer,
	"marca" text,
	"precio_lista" double precision,
	"precio_lista_2" double precision,
	"id_externo" integer,
	"atributos" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"actualizado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categorias" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"id_externo" integer,
	"activo" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comprobantes" (
	"id" serial PRIMARY KEY NOT NULL,
	"presupuesto_id" integer NOT NULL,
	"cliente_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"punto_venta" integer NOT NULL,
	"numero" integer NOT NULL,
	"fecha" date NOT NULL,
	"neto" double precision NOT NULL,
	"alicuota" double precision DEFAULT 0.21 NOT NULL,
	"iva" double precision NOT NULL,
	"total" double precision NOT NULL,
	"cae" text,
	"cae_vence" date,
	"detalle" text,
	"origen" text DEFAULT 'ipn' NOT NULL,
	"creado_por" integer NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "remitos" (
	"id" serial PRIMARY KEY NOT NULL,
	"orden_id" integer NOT NULL,
	"cliente_id" integer NOT NULL,
	"numero" text NOT NULL,
	"fecha" date NOT NULL,
	"cantidad" double precision,
	"kg" double precision,
	"bultos" integer,
	"transporte" text,
	"observaciones" text,
	"creado_por" integer NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "articulos" ADD CONSTRAINT "articulos_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "articulos" ADD CONSTRAINT "articulos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprobantes" ADD CONSTRAINT "comprobantes_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprobantes" ADD CONSTRAINT "comprobantes_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comprobantes" ADD CONSTRAINT "comprobantes_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remitos" ADD CONSTRAINT "remitos_orden_id_ordenes_trabajo_id_fk" FOREIGN KEY ("orden_id") REFERENCES "public"."ordenes_trabajo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remitos" ADD CONSTRAINT "remitos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remitos" ADD CONSTRAINT "remitos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "articulos_codigo_uq" ON "articulos" USING btree ("codigo");--> statement-breakpoint
CREATE INDEX "articulos_cliente_idx" ON "articulos" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "articulos_categoria_idx" ON "articulos" USING btree ("categoria_id");--> statement-breakpoint
CREATE UNIQUE INDEX "categorias_nombre_uq" ON "categorias" USING btree ("nombre");--> statement-breakpoint
CREATE UNIQUE INDEX "comprobantes_numero_uq" ON "comprobantes" USING btree ("tipo","punto_venta","numero");--> statement-breakpoint
CREATE INDEX "comprobantes_presupuesto_idx" ON "comprobantes" USING btree ("presupuesto_id");--> statement-breakpoint
CREATE INDEX "remitos_orden_idx" ON "remitos" USING btree ("orden_id");