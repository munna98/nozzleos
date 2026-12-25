import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { router, adminProcedure, tenantProcedure, TRPCError } from '../trpc/init'
import prisma from '@/lib/prisma'

function serializeTank<T extends {
    capacity: Prisma.Decimal | number
    currentLevel: Prisma.Decimal | number
    minThreshold: Prisma.Decimal | number
}>(tank: T) {
    return {
        ...tank,
        capacity: Number(tank.capacity),
        currentLevel: Number(tank.currentLevel),
        minThreshold: Number(tank.minThreshold),
    }
}

async function recalculateTankLedger(tx: Prisma.TransactionClient, tankId: number) {
    const transactions = await tx.tankTransaction.findMany({
        where: { tankId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })

    let runningBalance = 0
    for (const item of transactions) {
        const qty = Number(item.quantity)
        const balanceBefore = runningBalance
        const balanceAfter =
            item.type === 'DISPENSED' ? balanceBefore - qty : balanceBefore + qty
        runningBalance = balanceAfter

        if (
            Number(item.balanceBefore) !== balanceBefore ||
            Number(item.balanceAfter) !== balanceAfter
        ) {
            await tx.tankTransaction.update({
                where: { id: item.id },
                data: {
                    balanceBefore: new Prisma.Decimal(balanceBefore),
                    balanceAfter: new Prisma.Decimal(balanceAfter),
                },
            })
        }
    }

    await tx.tank.update({
        where: { id: tankId },
        data: { currentLevel: new Prisma.Decimal(runningBalance) },
    })

    return runningBalance
}

export const tankRouter = router({
    /**
     * Get all tanks for the current station with fuel & linked nozzles
     */
    getAll: tenantProcedure.query(async ({ ctx }) => {
        const tanks = await prisma.tank.findMany({
            where: {
                stationId: ctx.stationId,
                deletedAt: null,
            },
            include: {
                fuel: true,
                nozzles: {
                    where: { deletedAt: null },
                    include: { dispenser: true },
                    orderBy: { code: 'asc' },
                },
            },
            orderBy: { code: 'asc' },
        })

        return tanks.map(serializeTank)
    }),

    /**
     * Get a single tank by ID with recent transactions
     */
    getById: tenantProcedure
        .input(z.object({ id: z.number() }))
        .query(async ({ ctx, input }) => {
            const tank = await prisma.tank.findFirst({
                where: {
                    id: input.id,
                    stationId: ctx.stationId,
                    deletedAt: null,
                },
                include: {
                    fuel: true,
                    nozzles: {
                        where: { deletedAt: null },
                        include: { dispenser: true },
                        orderBy: { code: 'asc' },
                    },
                    transactions: {
                        orderBy: { createdAt: 'desc' },
                        take: 25,
                        include: {
                            recordedBy: { select: { id: true, name: true, username: true } },
                            dutySession: { select: { id: true, type: true, startTime: true, endTime: true } },
                        },
                    },
                },
            })

            if (!tank) return null

            return {
                ...serializeTank(tank),
                transactions: tank.transactions.map((tx) => ({
                    ...tx,
                    quantity: Number(tx.quantity),
                    balanceBefore: Number(tx.balanceBefore),
                    balanceAfter: Number(tx.balanceAfter),
                })),
            }
        }),

    /**
     * Create a new tank (Admin / Manager)
     */
    create: adminProcedure
        .input(z.object({
            code: z.string().trim().min(1, 'Tank code is required'),
            name: z.string().trim().min(1, 'Tank name is required'),
            fuelId: z.number(),
            capacity: z.number().positive('Capacity must be greater than 0'),
            currentLevel: z.number().min(0, 'Opening stock cannot be negative').default(0),
            minThreshold: z.number().min(0, 'Minimum threshold cannot be negative').default(0),
            isActive: z.boolean().default(true),
        }))
        .mutation(async ({ ctx, input }) => {
            if (input.currentLevel > input.capacity) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: 'Opening stock cannot exceed tank capacity',
                })
            }

            const existing = await prisma.tank.findFirst({
                where: {
                    stationId: ctx.stationId,
                    code: input.code,
                    deletedAt: null,
                },
            })
            if (existing) {
                throw new TRPCError({
                    code: 'CONFLICT',
                    message: `Tank code "${input.code}" already exists`,
                })
            }

            const fuel = await prisma.fuel.findFirst({
                where: {
                    id: input.fuelId,
                    stationId: ctx.stationId,
                    deletedAt: null,
                },
            })
            if (!fuel) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Selected fuel not found for this station',
                })
            }

            const created = await prisma.$transaction(async (tx) => {
                const tank = await tx.tank.create({
                    data: {
                        stationId: ctx.stationId,
                        code: input.code,
                        name: input.name,
                        fuelId: input.fuelId,
                        capacity: new Prisma.Decimal(input.capacity),
                        currentLevel: new Prisma.Decimal(input.currentLevel),
                        minThreshold: new Prisma.Decimal(input.minThreshold),
                        isActive: input.isActive,
                    },
                    include: { fuel: true },
                })

                if (input.currentLevel > 0) {
                    await tx.tankTransaction.create({
                        data: {
                            stationId: ctx.stationId,
                            tankId: tank.id,
                            type: 'OPENING',
                            quantity: new Prisma.Decimal(input.currentLevel),
                            balanceBefore: new Prisma.Decimal(0),
                            balanceAfter: new Prisma.Decimal(input.currentLevel),
                            notes: 'Initial opening stock',
                            recordedByUserId: ctx.user.id,
                        },
                    })
                }

                return tank
            })

            return serializeTank(created)
        }),

    /**
     * Update tank details (Admin / Manager)
     */
    update: adminProcedure
        .input(z.object({
            id: z.number(),
            data: z.object({
                code: z.string().trim().min(1).optional(),
                name: z.string().trim().min(1).optional(),
                fuelId: z.number().optional(),
                capacity: z.number().positive().optional(),
                minThreshold: z.number().min(0).optional(),
                isActive: z.boolean().optional(),
            }),
        }))
        .mutation(async ({ ctx, input }) => {
            const existing = await prisma.tank.findFirst({
                where: {
                    id: input.id,
                    stationId: ctx.stationId,
                    deletedAt: null,
                },
                include: {
                    nozzles: { where: { deletedAt: null } },
                },
            })

            if (!existing) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Tank not found',
                })
            }

            if (input.data.code && input.data.code !== existing.code) {
                const duplicate = await prisma.tank.findFirst({
                    where: {
                        stationId: ctx.stationId,
                        code: input.data.code,
                        deletedAt: null,
                        id: { not: input.id },
                    },
                })
                if (duplicate) {
                    throw new TRPCError({
                        code: 'CONFLICT',
                        message: `Tank code "${input.data.code}" already exists`,
                    })
                }
            }

            if (input.data.fuelId !== undefined && input.data.fuelId !== existing.fuelId) {
                const mismatchedNozzles = existing.nozzles.filter(n => n.fuelId !== input.data.fuelId)
                if (mismatchedNozzles.length > 0) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: 'Cannot change fuel type while nozzles with a different fuel are linked to this tank',
                    })
                }

                const fuel = await prisma.fuel.findFirst({
                    where: {
                        id: input.data.fuelId,
                        stationId: ctx.stationId,
                        deletedAt: null,
                    },
                })
                if (!fuel) {
                    throw new TRPCError({
                        code: 'NOT_FOUND',
                        message: 'Selected fuel not found',
                    })
                }
            }

            if (input.data.capacity !== undefined && input.data.capacity < Number(existing.currentLevel)) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: `Capacity cannot be less than current stock (${Number(existing.currentLevel).toLocaleString()} L)`,
                })
            }

            const updated = await prisma.tank.update({
                where: { id: input.id },
                data: {
                    ...(input.data.code !== undefined && { code: input.data.code }),
                    ...(input.data.name !== undefined && { name: input.data.name }),
                    ...(input.data.fuelId !== undefined && { fuelId: input.data.fuelId }),
                    ...(input.data.capacity !== undefined && { capacity: new Prisma.Decimal(input.data.capacity) }),
                    ...(input.data.minThreshold !== undefined && { minThreshold: new Prisma.Decimal(input.data.minThreshold) }),
                    ...(input.data.isActive !== undefined && { isActive: input.data.isActive }),
                },
                include: { fuel: true },
            })

            return serializeTank(updated)
        }),

    /**
     * Soft-delete a tank (Admin / Manager)
     */
    delete: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ ctx, input }) => {
            const tank = await prisma.tank.findFirst({
                where: {
                    id: input.id,
                    stationId: ctx.stationId,
                    deletedAt: null,
                },
                include: {
                    nozzles: { where: { deletedAt: null } },
                },
            })

            if (!tank) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Tank not found',
                })
            }

            if (tank.nozzles.length > 0) {
                throw new TRPCError({
                    code: 'BAD_REQUEST',
                    message: `Cannot delete tank with ${tank.nozzles.length} linked nozzle(s). Unlink them first.`,
                })
            }

            await prisma.tank.update({
                where: { id: input.id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            return { success: true }
        }),

    /**
     * Record a tanker fuel delivery / refill (Admin / Manager)
     */
    recordDelivery: adminProcedure
        .input(z.object({
            tankId: z.number(),
            quantity: z.number().positive('Delivery quantity must be greater than 0'),
            referenceNo: z.string().trim().optional(),
            supplier: z.string().trim().optional(),
            notes: z.string().trim().optional(),
        }))
        .mutation(async ({ ctx, input }) => {
            return prisma.$transaction(async (tx) => {
                const tank = await tx.tank.findFirst({
                    where: {
                        id: input.tankId,
                        stationId: ctx.stationId,
                        deletedAt: null,
                    },
                })

                if (!tank) {
                    throw new TRPCError({
                        code: 'NOT_FOUND',
                        message: 'Tank not found',
                    })
                }

                const balanceBefore = Number(tank.currentLevel)
                const balanceAfter = balanceBefore + input.quantity
                const capacity = Number(tank.capacity)

                if (balanceAfter > capacity) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: `Delivery of ${input.quantity.toLocaleString()} L exceeds available tank space (${(capacity - balanceBefore).toLocaleString()} L remaining)`,
                    })
                }

                const updatedTank = await tx.tank.update({
                    where: { id: tank.id },
                    data: {
                        currentLevel: new Prisma.Decimal(balanceAfter),
                    },
                    include: { fuel: true },
                })

                const transaction = await tx.tankTransaction.create({
                    data: {
                        stationId: ctx.stationId,
                        tankId: tank.id,
                        type: 'DELIVERY',
                        quantity: new Prisma.Decimal(input.quantity),
                        balanceBefore: new Prisma.Decimal(balanceBefore),
                        balanceAfter: new Prisma.Decimal(balanceAfter),
                        referenceNo: input.referenceNo || null,
                        supplier: input.supplier || null,
                        notes: input.notes || null,
                        recordedByUserId: ctx.user.id,
                    },
                })

                return {
                    tank: serializeTank(updatedTank),
                    transaction: {
                        ...transaction,
                        quantity: Number(transaction.quantity),
                        balanceBefore: Number(transaction.balanceBefore),
                        balanceAfter: Number(transaction.balanceAfter),
                    },
                }
            })
        }),

    /**
     * Edit a recorded fuel delivery (Admin / Manager)
     * Supports changing the target tank, quantity, supplier, referenceNo, or notes,
     * and recalculates affected tank ledger balances.
     */
    editDelivery: adminProcedure
        .input(z.object({
            transactionId: z.number(),
            tankId: z.number(),
            quantity: z.number().positive('Delivery quantity must be greater than 0'),
            referenceNo: z.string().trim().optional(),
            supplier: z.string().trim().optional(),
            notes: z.string().trim().optional(),
        }))
        .mutation(async ({ ctx, input }) => {
            return prisma.$transaction(async (tx) => {
                const existing = await tx.tankTransaction.findFirst({
                    where: {
                        id: input.transactionId,
                        stationId: ctx.stationId,
                    },
                })

                if (!existing) {
                    throw new TRPCError({
                        code: 'NOT_FOUND',
                        message: 'Delivery transaction not found',
                    })
                }

                if (existing.type !== 'DELIVERY') {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: 'Only delivery transactions can be edited',
                    })
                }

                const targetTank = await tx.tank.findFirst({
                    where: {
                        id: input.tankId,
                        stationId: ctx.stationId,
                        deletedAt: null,
                    },
                })

                if (!targetTank) {
                    throw new TRPCError({
                        code: 'NOT_FOUND',
                        message: 'Selected tank not found',
                    })
                }

                const oldTankId = existing.tankId

                const updatedTx = await tx.tankTransaction.update({
                    where: { id: existing.id },
                    data: {
                        tankId: input.tankId,
                        quantity: new Prisma.Decimal(input.quantity),
                        referenceNo: input.referenceNo || null,
                        supplier: input.supplier || null,
                        notes: input.notes || null,
                    },
                })

                const newBalance = await recalculateTankLedger(tx, input.tankId)
                const capacity = Number(targetTank.capacity)
                if (newBalance > capacity) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: `Updated delivery causes ${targetTank.code} stock (${newBalance.toLocaleString()} L) to exceed capacity (${capacity.toLocaleString()} L)`,
                    })
                }

                if (oldTankId !== input.tankId) {
                    await recalculateTankLedger(tx, oldTankId)
                }

                return {
                    ...updatedTx,
                    quantity: Number(updatedTx.quantity),
                    balanceBefore: Number(updatedTx.balanceBefore),
                    balanceAfter: Number(updatedTx.balanceAfter),
                }
            })
        }),

    /**
     * Get recent tank transactions for the station
     */
    getTransactions: tenantProcedure
        .input(z.object({
            tankId: z.number().optional(),
            type: z.enum(['OPENING', 'DELIVERY', 'DISPENSED']).optional(),
            limit: z.number().min(1).max(200).default(50),
        }).optional())
        .query(async ({ ctx, input }) => {
            const transactions = await prisma.tankTransaction.findMany({
                where: {
                    stationId: ctx.stationId,
                    ...(input?.tankId ? { tankId: input.tankId } : {}),
                    ...(input?.type ? { type: input.type } : {}),
                },
                include: {
                    tank: {
                        select: {
                            id: true,
                            code: true,
                            name: true,
                            fuel: { select: { id: true, name: true } },
                        },
                    },
                    recordedBy: { select: { id: true, name: true, username: true } },
                    dutySession: { select: { id: true, type: true, startTime: true, endTime: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: input?.limit ?? 50,
            })

            return transactions.map((tx) => ({
                ...tx,
                quantity: Number(tx.quantity),
                balanceBefore: Number(tx.balanceBefore),
                balanceAfter: Number(tx.balanceAfter),
            }))
        }),
})
