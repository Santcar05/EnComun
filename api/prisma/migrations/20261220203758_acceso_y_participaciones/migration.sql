-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('HEREDERO', 'ADMINISTRADOR', 'ASESOR');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "correo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "hash_clave" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participantes" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "usuario_id" UUID,
    "nombre" TEXT NOT NULL,
    "rol" "Rol" NOT NULL,
    "orden" INTEGER NOT NULL,
    "hash_invitacion" TEXT,
    "invitacion_vence" TIMESTAMP(3),

    CONSTRAINT "participantes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participaciones" (
    "id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "numerador" INTEGER NOT NULL,
    "denominador" INTEGER NOT NULL,
    "desde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hasta" TIMESTAMP(3),

    CONSTRAINT "participaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_correo_key" ON "usuarios"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "participantes_hash_invitacion_key" ON "participantes"("hash_invitacion");

-- CreateIndex
CREATE UNIQUE INDEX "participantes_bien_id_usuario_id_key" ON "participantes"("bien_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "participantes_bien_id_orden_key" ON "participantes"("bien_id", "orden");

-- CreateIndex
CREATE INDEX "participaciones_participante_id_hasta_idx" ON "participaciones"("participante_id", "hasta");

-- AddForeignKey
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bienes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participaciones" ADD CONSTRAINT "participaciones_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
