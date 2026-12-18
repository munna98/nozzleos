import { z } from 'zod'
import { Tank as PrismaTank } from '@prisma/client'
import { router, adminProcedure, tenantProcedure, TRPCError } from '../trpc/init'
import prisma from '@/lib/prisma'

function serializeTank(tank: PrismaTank) {
    return {
        ...tank,
        capacity: Number(tank.capacity),
        currentLevel: Number(tank.currentLevel),
        minThreshold: Number(tank.minThreshold),
    }
}

function serializeNozzle<T extends { tank: PrismaTank | null }>(nozzle: T) {
    return {
        ...nozzle,
        tank: nozzle.tank ? serializeTank(nozzle.tank) : null,
    }
}

export const nozzleRouter = router({
    /**
     * Get all nozzles with dispenser and fuel info for the current station
     */
    getAll: tenantProcedure.query(async ({ ctx }) => {
        const nozzles = await prisma.nozzle.findMany({
            where: {
                stationId: ctx.stationId,
                deletedAt: null
            },
            include: {
                dispenser: true,
                fuel: true,
                tank: true,
            },
            orderBy: { code: 'asc' },
        })
        return nozzles.map(serializeNozzle)
    }),

    /**
     * Get available nozzles for shift
     */
    getAvailable: tenantProcedure.query(async ({ ctx }) => {
        const nozzles = await prisma.nozzle.findMany({
            where: {
                stationId: ctx.stationId,
                deletedAt: null,
                isActive: true,
                isAvailable: true,
            },
            include: {
                dispenser: true,
                fuel: true,
                tank: true,
            },
            orderBy: { code: 'asc' },
        })
        return nozzles.map(serializeNozzle)
    }),

    /**
     * Get nozzle by ID (tenant-scoped)
     */
    getById: tenantProcedure
        .input(z.object({ id: z.number() }))
        .query(async ({ ctx, input }) => {
            const nozzle = await prisma.nozzle.findFirst({
                where: {
                    id: input.id,
                    stationId: ctx.stationId
                },
                include: {
                    dispenser: true,
                    fuel: true,
                    tank: true,
                },
            })
            return nozzle ? serializeNozzle(nozzle) : null
        }),

    /**
     * Create nozzle (admin only)
     */
    create: adminProcedure
        .input(z.object({
            code: z.string().min(1),
            dispenserId: z.number(),
            fuelId: z.number(),
            tankId: z.number().nullable().optional(),
            price: z.number().min(0),
            currentreading: z.number().min(0).optional(),
        }))
        .mutation(async ({ ctx, input }) => {
            // Check for duplicate nozzle code within the station
            const existing = await prisma.nozzle.findFirst({
                where: {
                    stationId: ctx.stationId,
                    code: input.code,
                    deletedAt: null
                }
            })
            if (existing) {
                throw new TRPCError({
                    code: 'CONFLICT',
                    message: `Nozzle code "${input.code}" already exists`
                })
            }

            if (input.tankId) {
                const tank = await prisma.tank.findFirst({
                    where: {
                        id: input.tankId,
                        stationId: ctx.stationId,
                        deletedAt: null,
                    },
                })
                if (!tank) {
                    throw new TRPCError({ code: 'NOT_FOUND', message: 'Selected tank not found' })
                }
                if (tank.fuelId !== input.fuelId) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: 'Selected tank holds a different fuel than the nozzle',
                    })
                }
            }

            const created = await prisma.nozzle.create({
                data: {
                    ...input,
                    stationId: ctx.stationId,
                },
                include: { dispenser: true, fuel: true, tank: true },
            })
            return serializeNozzle(created)
        }),

    /**
     * Update nozzle (admin only)
     */
    update: adminProcedure
        .input(z.object({
            id: z.number(),
            code: z.string().min(1).optional(),
            dispenserId: z.number().optional(),
            fuelId: z.number().optional(),
            tankId: z.number().nullable().optional(),
            price: z.number().min(0).optional(),
            currentreading: z.number().min(0).optional(),
            isActive: z.boolean().optional(),
            isAvailable: z.boolean().optional(),
        }))
        .mutation(async ({ ctx, input }) => {
            const { id, ...data } = input

            // Verify nozzle belongs to this station
            const existing = await prisma.nozzle.findFirst({
                where: { id, stationId: ctx.stationId }
            })
            if (!existing) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Nozzle not found'
                })
            }

            const effectiveFuelId = data.fuelId ?? existing.fuelId
            const effectiveTankId = data.tankId !== undefined ? data.tankId : existing.tankId

            if (effectiveTankId) {
                const tank = await prisma.tank.findFirst({
                    where: {
                        id: effectiveTankId,
                        stationId: ctx.stationId,
                        deletedAt: null,
                    },
                })
                if (!tank) {
                    throw new TRPCError({ code: 'NOT_FOUND', message: 'Selected tank not found' })
                }
                if (tank.fuelId !== effectiveFuelId) {
                    throw new TRPCError({
                        code: 'BAD_REQUEST',
                        message: 'Selected tank holds a different fuel than the nozzle',
                    })
                }
            }

            const updated = await prisma.nozzle.update({
                where: { id },
                data,
                include: { dispenser: true, fuel: true, tank: true },
            })
            return serializeNozzle(updated)
        }),

    /**
     * Delete nozzle (admin only)
     */
    delete: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ ctx, input }) => {
            // Check for references (tenant-scoped)
            const nozzle = await prisma.nozzle.findFirst({
                where: {
                    id: input.id,
                    stationId: ctx.stationId
                },
                include: {
                    _count: {
                        select: { nozzleSessionReadings: true }
                    }
                }
            })

            if (!nozzle) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Nozzle not found'
                })
            }

            if (nozzle._count.nozzleSessionReadings > 0) {
                throw new TRPCError({
                    code: 'PRECONDITION_FAILED',
                    message: 'Cannot delete this nozzle because it has historical readings. Try deactivating it instead.'
                })
            }

            await prisma.nozzle.delete({
                where: { id: input.id }
            })

            return { success: true }
        }),
})
