ALTER TABLE "articulos" ADD COLUMN "pendiente_ipn" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Los que ya creo el sistema (al emitir notas de venta) no vinieron del export de iPN: sin atributos, precios ni ID.
UPDATE "articulos" SET "pendiente_ipn" = true
WHERE "atributos" = '{}'::jsonb AND "precio_lista" IS NULL AND "precio_lista_2" IS NULL
  AND "precio_proveedores" IS NULL AND "id_externo" IS NULL;
