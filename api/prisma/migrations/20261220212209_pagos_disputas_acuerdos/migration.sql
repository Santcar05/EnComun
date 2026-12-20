-- CreateEnum
CREATE TYPE "EstadoDisputa" AS ENUM ('ABIERTA', 'RESUELTA', 'RETIRADA');

-- CreateEnum
CREATE TYPE "EstadoAcuerdo" AS ENUM ('PROPUESTO', 'VIGENTE', 'CANCELADO');

-- AlterEnum
ALTER TYPE "TipoMovimiento" ADD VALUE 'PAGO';

-- AlterTable
ALTER TABLE "movimientos" ADD COLUMN     "para_id" UUID;

-- CreateTable
CREATE TABLE "disputas" (
    "id" UUID NOT NULL,
    "movimiento_id" UUID NOT NULL,
    "abierta_por_id" UUID NOT NULL,
    "motivo" TEXT NOT NULL,
    "estado" "EstadoDisputa" NOT NULL DEFAULT 'ABIERTA',
    "resolucion" TEXT,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerrada_en" TIMESTAMP(3),

    CONSTRAINT "disputas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acuerdos_pago" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "deudor_id" UUID NOT NULL,
    "acreedor_id" UUID NOT NULL,
    "creado_por_id" UUID NOT NULL,
    "pesos" BIGINT NOT NULL,
    "estado" "EstadoAcuerdo" NOT NULL DEFAULT 'PROPUESTO',
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aceptado_en" TIMESTAMP(3),

    CONSTRAINT "acuerdos_pago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cuotas" (
    "id" UUID NOT NULL,
    "acuerdo_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "vence" DATE NOT NULL,
    "pesos" BIGINT NOT NULL,
    "pago_id" UUID,

    CONSTRAINT "cuotas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "disputas_movimiento_id_idx" ON "disputas"("movimiento_id");

-- CreateIndex
CREATE INDEX "acuerdos_pago_bien_id_idx" ON "acuerdos_pago"("bien_id");

-- CreateIndex
CREATE UNIQUE INDEX "cuotas_pago_id_key" ON "cuotas"("pago_id");

-- CreateIndex
CREATE UNIQUE INDEX "cuotas_acuerdo_id_numero_key" ON "cuotas"("acuerdo_id", "numero");

-- AddForeignKey
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_para_id_fkey" FOREIGN KEY ("para_id") REFERENCES "participantes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputas" ADD CONSTRAINT "disputas_movimiento_id_fkey" FOREIGN KEY ("movimiento_id") REFERENCES "movimientos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputas" ADD CONSTRAINT "disputas_abierta_por_id_fkey" FOREIGN KEY ("abierta_por_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acuerdos_pago" ADD CONSTRAINT "acuerdos_pago_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bienes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acuerdos_pago" ADD CONSTRAINT "acuerdos_pago_deudor_id_fkey" FOREIGN KEY ("deudor_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acuerdos_pago" ADD CONSTRAINT "acuerdos_pago_acreedor_id_fkey" FOREIGN KEY ("acreedor_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_acuerdo_id_fkey" FOREIGN KEY ("acuerdo_id") REFERENCES "acuerdos_pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_pago_id_fkey" FOREIGN KEY ("pago_id") REFERENCES "movimientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Un PAGO siempre tiene destinatario y nunca es a uno mismo; GASTO y RENTA no lo tienen.
-- Se compara como texto porque un valor de enum recién agregado no se puede usar en la misma transacción.
ALTER TABLE "movimientos" ADD CONSTRAINT movimientos_destinatario CHECK (
  tipo::text = 'REVERSO' OR ((tipo::text = 'PAGO') = (para_id IS NOT NULL))
);
ALTER TABLE "movimientos" ADD CONSTRAINT movimientos_no_a_si_mismo CHECK (para_id IS NULL OR para_id <> hecho_por_id);

-- Una persona no puede tener dos disputas abiertas sobre el mismo movimiento.
CREATE UNIQUE INDEX disputas_una_abierta ON "disputas" (movimiento_id, abierta_por_id) WHERE estado = 'ABIERTA';

-- Un acuerdo es entre dos personas distintas y por un monto positivo.
ALTER TABLE "acuerdos_pago" ADD CONSTRAINT acuerdos_distintos CHECK (deudor_id <> acreedor_id AND pesos > 0);
ALTER TABLE "cuotas" ADD CONSTRAINT cuotas_positivas CHECK (pesos > 0);
