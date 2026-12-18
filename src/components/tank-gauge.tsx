"use client"

import { cn } from "@/lib/utils"

interface TankGaugeProps {
    currentLevel: number
    capacity: number
    minThreshold?: number
    className?: string
}

export function TankGauge({
    currentLevel,
    capacity,
    minThreshold = 0,
    className,
}: TankGaugeProps) {
    const pct = capacity > 0 ? (currentLevel / capacity) * 100 : 0
    const clampedPct = Math.max(0, Math.min(100, pct))
    const thresholdPct =
        capacity > 0 && minThreshold > 0
            ? Math.max(0, Math.min(100, (minThreshold / capacity) * 100))
            : null

    const isNegative = currentLevel < 0
    const isLow = isNegative || (minThreshold > 0 && currentLevel <= minThreshold)

    const fillGradient = isNegative
        ? "from-red-600 to-red-500"
        : isLow
          ? "from-amber-600 to-amber-400"
          : "from-emerald-600 to-emerald-400"

    const surfaceColor = isNegative
        ? "bg-red-300/70"
        : isLow
          ? "bg-amber-200/80"
          : "bg-emerald-200/80"

    return (
        <div className={cn("flex flex-col items-center select-none", className)}>
            {/* Top manhole / filler cap */}
            <div className="h-1.5 w-8 rounded-t-sm border border-b-0 border-border bg-muted/80" />

            {/* Tank cylinder body */}
            <div className="relative h-28 w-20 rounded-xl border-2 border-border bg-muted/30 overflow-hidden shadow-inner">
                {/* Liquid fill from bottom */}
                <div
                    className={cn(
                        "absolute inset-x-0 bottom-0 bg-gradient-to-t transition-all duration-500 ease-out",
                        fillGradient
                    )}
                    style={{ height: `${clampedPct}%` }}
                >
                    {/* Top liquid meniscus */}
                    {clampedPct > 2 && (
                        <div className={cn("h-1 w-full", surfaceColor)} />
                    )}
                </div>

                {/* Low-stock threshold marker */}
                {thresholdPct !== null && thresholdPct > 0 && thresholdPct < 100 && (
                    <div
                        className="absolute inset-x-0 border-t border-dashed border-amber-500/80 z-10 pointer-events-none"
                        style={{ bottom: `${thresholdPct}%` }}
                        title={`Low alert: ${minThreshold.toLocaleString()} L`}
                    />
                )}

                {/* Measurement tick marks */}
                <div className="absolute inset-y-2 left-1 flex flex-col justify-between z-10 pointer-events-none">
                    <span className="h-px w-2 bg-foreground/25" />
                    <span className="h-px w-3 bg-foreground/30" />
                    <span className="h-px w-2 bg-foreground/25" />
                </div>

                {/* Subtle vertical glass highlight */}
                <div className="absolute inset-y-1.5 right-1.5 w-1.5 rounded-full bg-white/20 dark:bg-white/10 pointer-events-none z-10" />

                {/* Percentage readout */}
                <div className="relative z-20 flex h-full items-center justify-center">
                    <span
                        className={cn(
                            "rounded px-1.5 py-0.5 text-xs font-bold tracking-tight backdrop-blur-[2px]",
                            clampedPct >= 45
                                ? "bg-background/70 text-foreground"
                                : "bg-background/80 text-foreground"
                        )}
                    >
                        {pct.toFixed(0)}%
                    </span>
                </div>
            </div>

            {/* Tank base stand */}
            <div className="h-1 w-16 rounded-b-sm bg-border/80" />
        </div>
    )
}

interface HorizontalTankBarProps {
    currentLevel: number
    capacity: number
    hasLowStock?: boolean
    hasNegative?: boolean
    className?: string
}

export function HorizontalTankBar({
    currentLevel,
    capacity,
    hasLowStock = false,
    hasNegative = false,
    className,
}: HorizontalTankBarProps) {
    const pct = capacity > 0 ? (currentLevel / capacity) * 100 : 0
    const clampedPct = Math.max(0, Math.min(100, pct))

    const fillGradient = hasNegative
        ? "from-red-600 to-red-500"
        : hasLowStock
          ? "from-amber-600 to-amber-400"
          : "from-emerald-600 to-emerald-400"

    return (
        <div className={cn("relative flex items-center", className)}>
            {/* Left end cap */}
            <div className="h-3 w-1 rounded-l-full bg-border" />
            {/* Cylindrical body */}
            <div className="relative h-5 flex-1 rounded-full border border-border bg-muted/40 overflow-hidden shadow-inner">
                <div
                    className={cn(
                        "h-full bg-gradient-to-r transition-all duration-500 ease-out",
                        fillGradient
                    )}
                    style={{ width: `${clampedPct}%` }}
                />
                {/* Tank rib / weld lines */}
                <div className="pointer-events-none absolute inset-0 flex justify-evenly">
                    <span className="h-full w-px bg-foreground/10" />
                    <span className="h-full w-px bg-foreground/10" />
                    <span className="h-full w-px bg-foreground/10" />
                </div>
                {/* Top cylindrical shine */}
                <div className="pointer-events-none absolute inset-x-2 top-0.5 h-1 rounded-full bg-white/25 dark:bg-white/10" />
            </div>
            {/* Right end cap */}
            <div className="h-3 w-1 rounded-r-full bg-border" />
        </div>
    )
}
