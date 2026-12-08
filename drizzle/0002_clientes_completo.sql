CREATE TABLE "vendedores" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"comision" double precision DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "id_externo" integer;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "codigo" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "nombre_fantasia" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "tipo_documento" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "numero_documento" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "sexo" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "fecha_nacimiento" date;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "tipo_relacion" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "sucursal" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "tipo_cliente" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "lista_precios" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "telefono_2" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "email_fiscal" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "sitio_web" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "email_comprobantes" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "fecha_inicio_actividades" date;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "nro_iibb" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "condicion_iibb" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "jurisdiccion" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "pais" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "direccion_fiscal" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "localidad_fiscal" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "cp_fiscal" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "provincia_fiscal" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "localidad" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "codigo_postal" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "provincia" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "vendedor_id" integer;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "condicion_venta" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "condicion_entrega" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "transporte" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "cuenta_imputar" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "credito_maximo" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "credito_maximo_b" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "saldo" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "saldo_b" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "saldo_total" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "pendiente_cobro" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "pendiente_cobro_b" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "pendiente_cobro_total" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "fecha_ultima_venta" date;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "fecha_ultima_venta_b" date;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "cobrador" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "ejecutivo_cuenta" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "tipo_pago" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "metodo_pago" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "banco" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "contacto_adm_nombre" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "contacto_adm_telefono" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "contacto_adm_email" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "contacto_ventas_telefono" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "contacto_ventas_email" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "descuento" double precision;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "calificacion" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "excluido_rg5329" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "motivo_exclusion" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "excluido_desde" date;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "excluido_hasta" date;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "fecha_alta_origen" date;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "usuario_alta_origen" text;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "fecha_edicion_origen" date;--> statement-breakpoint
ALTER TABLE "clientes" ADD COLUMN "usuario_edicion_origen" text;--> statement-breakpoint
CREATE UNIQUE INDEX "vendedores_nombre_uq" ON "vendedores" USING btree ("nombre");--> statement-breakpoint
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_vendedor_id_vendedores_id_fk" FOREIGN KEY ("vendedor_id") REFERENCES "public"."vendedores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clientes_vendedor_idx" ON "clientes" USING btree ("vendedor_id");--> statement-breakpoint
CREATE INDEX "clientes_id_externo_idx" ON "clientes" USING btree ("id_externo");