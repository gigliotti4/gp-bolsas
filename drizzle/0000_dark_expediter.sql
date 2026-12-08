CREATE TABLE "clientes" (
	"id" serial PRIMARY KEY NOT NULL,
	"razon_social" text NOT NULL,
	"cuit" text,
	"condicion_iva" text,
	"contacto" text,
	"telefono" text,
	"email" text,
	"direccion" text,
	"notas" text,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parametros_costo" (
	"id" serial PRIMARY KEY NOT NULL,
	"dolar" double precision NOT NULL,
	"datos" jsonb NOT NULL,
	"motivo" text,
	"creado_por" integer,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presupuesto_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"presupuesto_id" integer NOT NULL,
	"orden" integer NOT NULL,
	"descripcion" text,
	"codigo_interno" text,
	"entrada" jsonb NOT NULL,
	"resultado" jsonb NOT NULL,
	"cantidad" double precision,
	"precio" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presupuestos" (
	"id" serial PRIMARY KEY NOT NULL,
	"numero" text NOT NULL,
	"cliente_id" integer NOT NULL,
	"vendedor_id" integer NOT NULL,
	"parametros_id" integer NOT NULL,
	"estado" text DEFAULT 'borrador' NOT NULL,
	"condicion" text DEFAULT '30 dias' NOT NULL,
	"con_factura" boolean DEFAULT false NOT NULL,
	"dolar" double precision NOT NULL,
	"validez_dias" integer DEFAULT 7 NOT NULL,
	"notas" text,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"actualizado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"rol" text DEFAULT 'vendedor' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "parametros_costo" ADD CONSTRAINT "parametros_costo_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_items" ADD CONSTRAINT "presupuesto_items_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_vendedor_id_usuarios_id_fk" FOREIGN KEY ("vendedor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_parametros_id_parametros_costo_id_fk" FOREIGN KEY ("parametros_id") REFERENCES "public"."parametros_costo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clientes_razon_social_idx" ON "clientes" USING btree ("razon_social");--> statement-breakpoint
CREATE INDEX "items_presupuesto_idx" ON "presupuesto_items" USING btree ("presupuesto_id");--> statement-breakpoint
CREATE UNIQUE INDEX "presupuestos_numero_uq" ON "presupuestos" USING btree ("numero");--> statement-breakpoint
CREATE INDEX "presupuestos_cliente_idx" ON "presupuestos" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "presupuestos_estado_idx" ON "presupuestos" USING btree ("estado");--> statement-breakpoint
CREATE UNIQUE INDEX "usuarios_email_uq" ON "usuarios" USING btree ("email");