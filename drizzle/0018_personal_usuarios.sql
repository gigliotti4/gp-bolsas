-- El personal de planta son los usuarios con sector: se deja la tabla operarios
-- y el operario de cada tramo pasa a ser un usuario.
ALTER TABLE "ot_tramos" DROP CONSTRAINT "ot_tramos_operario_id_operarios_id_fk";
--> statement-breakpoint
-- Los ids que hubiera apuntaban a operarios (vacia en Neon): no son usuarios.
UPDATE "ot_tramos" SET "operario_id" = NULL WHERE "operario_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "ot_tramos" ADD CONSTRAINT "ot_tramos_operario_id_usuarios_id_fk" FOREIGN KEY ("operario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
DROP TABLE "operarios";
