CREATE TABLE "pedidos_web" (
	"id" serial PRIMARY KEY NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"estado" text DEFAULT 'nuevo' NOT NULL,
	"pedido" jsonb NOT NULL,
	"entrada" jsonb NOT NULL,
	"descripcion" text NOT NULL,
	"resumen" text NOT NULL,
	"precio" double precision NOT NULL,
	"unidad_venta" text NOT NULL,
	"cantidad" double precision NOT NULL,
	"subtotal" double precision NOT NULL,
	"polimero" double precision DEFAULT 0 NOT NULL,
	"dolar" double precision NOT NULL,
	"parametros_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"telefono" text NOT NULL,
	"empresa" text,
	"email" text,
	"cuit" text,
	"comentario" text,
	"presupuesto_id" integer,
	"atendido_por" integer,
	"atendido_en" timestamp
);
--> statement-breakpoint
ALTER TABLE "pedidos_web" ADD CONSTRAINT "pedidos_web_parametros_id_parametros_costo_id_fk" FOREIGN KEY ("parametros_id") REFERENCES "public"."parametros_costo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_web" ADD CONSTRAINT "pedidos_web_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_web" ADD CONSTRAINT "pedidos_web_atendido_por_usuarios_id_fk" FOREIGN KEY ("atendido_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pedidos_web_estado_idx" ON "pedidos_web" USING btree ("estado","creado_en");