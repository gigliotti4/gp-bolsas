CREATE TABLE "chat_archivos" (
	"id" serial PRIMARY KEY NOT NULL,
	"mensaje_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"mime" text NOT NULL,
	"tamano" integer NOT NULL,
	"datos" text NOT NULL,
	CONSTRAINT "chat_archivos_mensaje_id_unique" UNIQUE("mensaje_id")
);
--> statement-breakpoint
ALTER TABLE "chat_archivos" ADD CONSTRAINT "chat_archivos_mensaje_id_chat_mensajes_id_fk" FOREIGN KEY ("mensaje_id") REFERENCES "public"."chat_mensajes"("id") ON DELETE cascade ON UPDATE no action;