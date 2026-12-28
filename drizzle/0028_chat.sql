CREATE TABLE "chat_lecturas" (
	"usuario_id" integer NOT NULL,
	"con" integer NOT NULL,
	"ultimo_id" integer NOT NULL,
	CONSTRAINT "chat_lecturas_usuario_id_con_pk" PRIMARY KEY("usuario_id","con")
);
--> statement-breakpoint
CREATE TABLE "chat_mensajes" (
	"id" serial PRIMARY KEY NOT NULL,
	"autor_id" integer NOT NULL,
	"para_id" integer,
	"texto" text NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chat_lecturas" ADD CONSTRAINT "chat_lecturas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_mensajes" ADD CONSTRAINT "chat_mensajes_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_mensajes" ADD CONSTRAINT "chat_mensajes_para_id_usuarios_id_fk" FOREIGN KEY ("para_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_mensajes_para_idx" ON "chat_mensajes" USING btree ("para_id","id");--> statement-breakpoint
CREATE INDEX "chat_mensajes_autor_idx" ON "chat_mensajes" USING btree ("autor_id","para_id","id");