-- CreateEnum
CREATE TYPE "TankTransactionType" AS ENUM ('OPENING', 'DELIVERY', 'DISPENSED');

-- CreateTable
CREATE TABLE "Tank" (
    "id" SERIAL NOT NULL,
    "stationId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fuelId" INTEGER NOT NULL,
    "capacity" DECIMAL(12,2) NOT NULL,
    "currentLevel" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "minThreshold" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Tank_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TankTransaction" (
    "id" SERIAL NOT NULL,
    "stationId" INTEGER NOT NULL,
    "tankId" INTEGER NOT NULL,
    "type" "TankTransactionType" NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "balanceBefore" DECIMAL(12,2) NOT NULL,
    "balanceAfter" DECIMAL(12,2) NOT NULL,
    "dutySessionId" INTEGER,
    "referenceNo" TEXT,
    "supplier" TEXT,
    "notes" TEXT,
    "recordedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TankTransaction_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Nozzle" ADD COLUMN "tankId" INTEGER;

-- CreateIndex
CREATE INDEX "Nozzle_tankId_idx" ON "Nozzle"("tankId");

-- CreateIndex
CREATE INDEX "Tank_stationId_idx" ON "Tank"("stationId");
CREATE INDEX "Tank_stationId_code_idx" ON "Tank"("stationId", "code");
CREATE INDEX "Tank_fuelId_idx" ON "Tank"("fuelId");
CREATE INDEX "Tank_isActive_idx" ON "Tank"("isActive");

-- CreateIndex
CREATE INDEX "TankTransaction_stationId_idx" ON "TankTransaction"("stationId");
CREATE INDEX "TankTransaction_tankId_createdAt_idx" ON "TankTransaction"("tankId", "createdAt");
CREATE INDEX "TankTransaction_dutySessionId_idx" ON "TankTransaction"("dutySessionId");
CREATE INDEX "TankTransaction_type_idx" ON "TankTransaction"("type");

-- AddForeignKey
ALTER TABLE "Nozzle" ADD CONSTRAINT "Nozzle_tankId_fkey" FOREIGN KEY ("tankId") REFERENCES "Tank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tank" ADD CONSTRAINT "Tank_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Tank" ADD CONSTRAINT "Tank_fuelId_fkey" FOREIGN KEY ("fuelId") REFERENCES "Fuel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TankTransaction" ADD CONSTRAINT "TankTransaction_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TankTransaction" ADD CONSTRAINT "TankTransaction_tankId_fkey" FOREIGN KEY ("tankId") REFERENCES "Tank"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TankTransaction" ADD CONSTRAINT "TankTransaction_dutySessionId_fkey" FOREIGN KEY ("dutySessionId") REFERENCES "DutySession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TankTransaction" ADD CONSTRAINT "TankTransaction_recordedByUserId_fkey" FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
