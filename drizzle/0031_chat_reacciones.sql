CREATE TABLE "chat_reacciones" (
	"mensaje_id" integer NOT NULL,
	"usuario_id" integer NOT NULL,
	"emoji" text NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chat_reacciones_mensaje_id_usuario_id_pk" PRIMARY KEY("mensaje_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "chat_reacciones" ADD CONSTRAINT "chat_reacciones_mensaje_id_chat_mensajes_id_fk" FOREIGN KEY ("mensaje_id") REFERENCES "public"."chat_mensajes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_reacciones" ADD CONSTRAINT "chat_reacciones_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;