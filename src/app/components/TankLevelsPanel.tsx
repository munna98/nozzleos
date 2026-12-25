"use client"

import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { trpc } from "@/lib/trpc"
import { HugeiconsIcon } from "@hugeicons/react"
import { PolyTankIcon, Alert02Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"

export function TankLevelsPanel() {
    const { data: tanks, isLoading } = trpc.tank.getAll.useQuery()

    if (isLoading) {
        return (
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-lg">
                        <HugeiconsIcon icon={PolyTankIcon} className="h-5 w-5 text-muted-foreground" />
                        Tank Levels
                    </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-center py-8">
                    <Spinner className="size-6" />
                </CardContent>
            </Card>
        )
    }

    const activeTanks = (tanks || []).filter((t) => t.isActive)
    const lowCount = activeTanks.filter(
        (t) => t.currentLevel < 0 || (t.minThreshold > 0 && t.currentLevel <= t.minThreshold)
    ).length

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-lg">
                        <HugeiconsIcon icon={PolyTankIcon} className="h-5 w-5 text-muted-foreground" />
                        Tank Levels
                        {lowCount > 0 && (
                            <Badge variant="outline" className="border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs">
                                {lowCount} low
                            </Badge>
                        )}
                    </CardTitle>
                    <Link
                        href="/tanks"
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary transition-colors"
                    >
                        Manage
                        <HugeiconsIcon icon={ArrowRight01Icon} className="h-3.5 w-3.5" />
                    </Link>
                </div>
            </CardHeader>
            <CardContent>
                {activeTanks.length === 0 ? (
                    <div className="text-center py-4 space-y-1">
                        <p className="text-sm text-muted-foreground">No active tanks configured</p>
                        <Link href="/tanks" className="text-xs font-medium text-primary hover:underline">
                            Set up tanks →
                        </Link>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {activeTanks.map((tank) => {
                            const pct = tank.capacity > 0 ? (tank.currentLevel / tank.capacity) * 100 : 0
                            const clampedPct = Math.max(0, Math.min(100, pct))
                            const isNegative = tank.currentLevel < 0
                            const isLow =
                                isNegative ||
                                (tank.minThreshold > 0 && tank.currentLevel <= tank.minThreshold)

                            const barColor = isNegative
                                ? "bg-destructive"
                                : isLow
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"

                            return (
                                <Link
                                    key={tank.id}
                                    href="/tanks"
                                    className="block rounded-lg border p-2.5 hover:bg-accent/50 transition-colors space-y-1.5"
                                >
                                    <div className="flex items-center justify-between gap-2 text-sm">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="font-semibold">{tank.code}</span>
                                            {tank.fuel && (
                                                <span className="text-xs text-muted-foreground truncate">
                                                    · {tank.fuel.name}
                                                </span>
                                            )}
                                            {isLow && (
                                                <HugeiconsIcon
                                                    icon={Alert02Icon}
                                                    className="h-3.5 w-3.5 text-amber-500 shrink-0"
                                                />
                                            )}
                                        </div>
                                        <span className={`text-xs font-medium whitespace-nowrap ${isNegative ? "text-destructive" : ""}`}>
                                            {tank.currentLevel.toLocaleString()} / {tank.capacity.toLocaleString()} L ({pct.toFixed(0)}%)
                                        </span>
                                    </div>
                                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                                        <div
                                            className={`h-full transition-all duration-300 ${barColor}`}
                                            style={{ width: `${clampedPct}%` }}
                                        />
                                    </div>
                                </Link>
                            )
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
