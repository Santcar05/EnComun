-- CreateEnum
CREATE TYPE "TipoMovimiento" AS ENUM ('GASTO', 'RENTA', 'REVERSO');

-- CreateTable
CREATE TABLE "movimientos" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "tipo" "TipoMovimiento" NOT NULL,
    "pesos" BIGINT NOT NULL,
    "hecho_por_id" UUID NOT NULL,
    "registrado_por_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "concepto" TEXT NOT NULL,
    "reversa_de_id" UUID,
    "clave_idempotencia" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asientos" (
    "id" UUID NOT NULL,
    "movimiento_id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "pesos" BIGINT NOT NULL,

    CONSTRAINT "asientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "soportes" (
    "id" UUID NOT NULL,
    "movimiento_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "contenido" BYTEA NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "soportes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_reversa_de_id_key" ON "movimientos"("reversa_de_id");

-- CreateIndex
CREATE INDEX "movimientos_bien_id_fecha_idx" ON "movimientos"("bien_id", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_bien_id_clave_idempotencia_key" ON "movimientos"("bien_id", "clave_idempotencia");

-- CreateIndex
CREATE INDEX "asientos_movimiento_id_idx" ON "asientos"("movimiento_id");

-- CreateIndex
CREATE INDEX "asientos_participante_id_idx" ON "asientos"("participante_id");

-- CreateIndex
CREATE INDEX "soportes_movimiento_id_idx" ON "soportes"("movimiento_id");

-- AddForeignKey
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bienes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_hecho_por_id_fkey" FOREIGN KEY ("hecho_por_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_reversa_de_id_fkey" FOREIGN KEY ("reversa_de_id") REFERENCES "movimientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_movimiento_id_fkey" FOREIGN KEY ("movimiento_id") REFERENCES "movimientos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "soportes" ADD CONSTRAINT "soportes_movimiento_id_fkey" FOREIGN KEY ("movimiento_id") REFERENCES "movimientos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- El libro es inmutable: un error se corrige con un movimiento REVERSO, nunca editando ni borrando.
CREATE FUNCTION libro_inmutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'El libro no se modifica: registra un reverso';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER movimientos_inmutables BEFORE UPDATE OR DELETE ON "movimientos"
  FOR EACH ROW EXECUTE FUNCTION libro_inmutable();
CREATE TRIGGER asientos_inmutables BEFORE UPDATE OR DELETE ON "asientos"
  FOR EACH ROW EXECUTE FUNCTION libro_inmutable();

-- Invariante: los asientos de cada movimiento suman cero. Se revisa al confirmar la transacción.
CREATE FUNCTION asientos_suman_cero() RETURNS trigger AS $$
BEGIN
  IF (SELECT COALESCE(SUM(pesos), 0) FROM "asientos" WHERE movimiento_id = NEW.movimiento_id) <> 0 THEN
    RAISE EXCEPTION 'Los asientos del movimiento % no suman cero', NEW.movimiento_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER asientos_suman_cero AFTER INSERT ON "asientos"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION asientos_suman_cero();

-- Un movimiento representa dinero real: el monto es siempre positivo.
ALTER TABLE "movimientos" ADD CONSTRAINT movimientos_pesos_positivos CHECK (pesos > 0);
