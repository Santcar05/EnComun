-- CreateEnum
CREATE TYPE "TipoPropuesta" AS ENUM ('ARRENDAR', 'REPARAR', 'VENDER', 'USO_EXCLUSIVO', 'OTRO');

-- CreateEnum
CREATE TYPE "Mayoria" AS ENUM ('SIMPLE', 'DOS_TERCIOS', 'UNANIMIDAD');

-- CreateEnum
CREATE TYPE "TipoVoto" AS ENUM ('SI', 'NO', 'ABSTENCION');

-- CreateTable
CREATE TABLE "propuestas" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "tipo" "TipoPropuesta" NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "mayoria" "Mayoria" NOT NULL,
    "cierra" DATE NOT NULL,
    "creada_por_id" UUID NOT NULL,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uso_ocupante_id" UUID,
    "uso_canon" BIGINT,
    "uso_desde" DATE,

    CONSTRAINT "propuestas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pesos_propuesta" (
    "propuesta_id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "numerador" INTEGER NOT NULL,
    "denominador" INTEGER NOT NULL,

    CONSTRAINT "pesos_propuesta_pkey" PRIMARY KEY ("propuesta_id","participante_id")
);

-- CreateTable
CREATE TABLE "votos_propuesta" (
    "propuesta_id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "voto" "TipoVoto" NOT NULL,
    "emitido_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "votos_propuesta_pkey" PRIMARY KEY ("propuesta_id","participante_id")
);

-- CreateTable
CREATE TABLE "usos_exclusivos" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "propuesta_id" UUID NOT NULL,
    "ocupante_id" UUID NOT NULL,
    "canon" BIGINT NOT NULL,
    "desde" DATE NOT NULL,
    "hasta" DATE,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usos_exclusivos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "propuestas_bien_id_creada_en_idx" ON "propuestas"("bien_id", "creada_en");

-- CreateIndex
CREATE UNIQUE INDEX "usos_exclusivos_propuesta_id_key" ON "usos_exclusivos"("propuesta_id");

-- CreateIndex
CREATE INDEX "usos_exclusivos_bien_id_idx" ON "usos_exclusivos"("bien_id");

-- AddForeignKey
ALTER TABLE "propuestas" ADD CONSTRAINT "propuestas_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bienes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propuestas" ADD CONSTRAINT "propuestas_creada_por_id_fkey" FOREIGN KEY ("creada_por_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pesos_propuesta" ADD CONSTRAINT "pesos_propuesta_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuestas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pesos_propuesta" ADD CONSTRAINT "pesos_propuesta_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votos_propuesta" ADD CONSTRAINT "votos_propuesta_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuestas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votos_propuesta" ADD CONSTRAINT "votos_propuesta_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usos_exclusivos" ADD CONSTRAINT "usos_exclusivos_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bienes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usos_exclusivos" ADD CONSTRAINT "usos_exclusivos_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuestas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usos_exclusivos" ADD CONSTRAINT "usos_exclusivos_ocupante_id_fkey" FOREIGN KEY ("ocupante_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Una propuesta de uso exclusivo trae sus tres datos; las demás no traen ninguno.
ALTER TABLE "propuestas" ADD CONSTRAINT propuestas_uso_completo CHECK (
  (tipo::text = 'USO_EXCLUSIVO') = (uso_ocupante_id IS NOT NULL AND uso_canon IS NOT NULL AND uso_desde IS NOT NULL)
);
ALTER TABLE "propuestas" ADD CONSTRAINT propuestas_canon_positivo CHECK (uso_canon IS NULL OR uso_canon > 0);
ALTER TABLE "usos_exclusivos" ADD CONSTRAINT usos_canon_positivo CHECK (canon > 0);
ALTER TABLE "usos_exclusivos" ADD CONSTRAINT usos_fechas CHECK (hasta IS NULL OR hasta >= desde);
-- Los pesos son partes válidas: entre 0 (sin incluir) y 1.
ALTER TABLE "pesos_propuesta" ADD CONSTRAINT pesos_validos CHECK (numerador > 0 AND denominador > 0 AND numerador <= denominador);
