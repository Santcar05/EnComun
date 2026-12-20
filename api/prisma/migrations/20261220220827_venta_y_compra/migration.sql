-- CreateEnum
CREATE TYPE "EstadoOferta" AS ENUM ('PROPUESTA', 'ACEPTADA', 'RECHAZADA', 'CANCELADA');

-- CreateTable
CREATE TABLE "ventas" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "propuesta_id" UUID NOT NULL,
    "recibe_id" UUID NOT NULL,
    "precio" BIGINT NOT NULL,
    "gastos" BIGINT NOT NULL,
    "fecha" DATE NOT NULL,
    "registrada_por_id" UUID NOT NULL,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ventas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ofertas_parte" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "vendedor_id" UUID NOT NULL,
    "comprador_id" UUID NOT NULL,
    "numerador" INTEGER NOT NULL,
    "denominador" INTEGER NOT NULL,
    "precio" BIGINT NOT NULL,
    "estado" "EstadoOferta" NOT NULL DEFAULT 'PROPUESTA',
    "creada_por_id" UUID NOT NULL,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resuelta_en" TIMESTAMP(3),

    CONSTRAINT "ofertas_parte_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ventas_bien_id_key" ON "ventas"("bien_id");

-- CreateIndex
CREATE UNIQUE INDEX "ventas_propuesta_id_key" ON "ventas"("propuesta_id");

-- CreateIndex
CREATE INDEX "ofertas_parte_bien_id_idx" ON "ofertas_parte"("bien_id");

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bienes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuestas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_recibe_id_fkey" FOREIGN KEY ("recibe_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ofertas_parte" ADD CONSTRAINT "ofertas_parte_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bienes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ofertas_parte" ADD CONSTRAINT "ofertas_parte_vendedor_id_fkey" FOREIGN KEY ("vendedor_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ofertas_parte" ADD CONSTRAINT "ofertas_parte_comprador_id_fkey" FOREIGN KEY ("comprador_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ventas" ADD CONSTRAINT ventas_montos CHECK (precio > 0 AND gastos >= 0 AND gastos <= precio);
ALTER TABLE "ofertas_parte" ADD CONSTRAINT ofertas_distintas CHECK (vendedor_id <> comprador_id);
ALTER TABLE "ofertas_parte" ADD CONSTRAINT ofertas_fraccion CHECK (numerador > 0 AND denominador > 0 AND numerador <= denominador AND precio > 0);
