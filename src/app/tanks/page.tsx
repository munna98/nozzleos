"use client"

import { useState } from "react"
import { trpc } from "@/lib/trpc"
import { Tank, TankTransaction } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { HugeiconsIcon } from "@hugeicons/react"
import {
    PlusSignIcon,
    PencilEdit01Icon,
    Delete02Icon,
    PolyTankIcon,
    Alert02Icon,
} from "@hugeicons/core-free-icons"
import { AddTankDialog } from "@/components/add-tank-dialog"
import { RecordTankDeliveryDialog } from "@/components/record-tank-delivery-dialog"
import { TankGauge } from "@/components/tank-gauge"
import { toast } from "sonner"
import { format } from "date-fns"

export default function TanksPage() {
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
    const [selectedTankToEdit, setSelectedTankToEdit] = useState<Tank | undefined>(undefined)

    const [isDeliveryDialogOpen, setIsDeliveryDialogOpen] = useState(false)
    const [selectedTankForDelivery, setSelectedTankForDelivery] = useState<Tank | null>(null)
    const [selectedDeliveryToEdit, setSelectedDeliveryToEdit] = useState<TankTransaction | null>(null)

    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
    const [tankIdToDelete, setTankIdToDelete] = useState<number | null>(null)

    const [filterTankId, setFilterTankId] = useState<string>("all")
    const [filterType, setFilterType] = useState<string>("all")

    const utils = trpc.useUtils()
    const tanksQuery = trpc.tank.getAll.useQuery()
    const transactionsQuery = trpc.tank.getTransactions.useQuery({
        ...(filterTankId !== "all" ? { tankId: parseInt(filterTankId) } : {}),
        ...(filterType !== "all" ? { type: filterType as "OPENING" | "DELIVERY" | "DISPENSED" } : {}),
        limit: 100,
    })

    const deleteMutation = trpc.tank.delete.useMutation({
        onSuccess: () => {
            utils.tank.getAll.invalidate()
            toast.success("Tank deleted successfully")
            setIsDeleteDialogOpen(false)
            setTankIdToDelete(null)
        },
        onError: (error) => {
            toast.error(error.message || "Failed to delete tank")
        },
    })

    const tanks = tanksQuery.data || []
    const transactions = transactionsQuery.data || []

    const activeTanks = tanks.filter((t) => t.isActive)
    const lowStockTanks = activeTanks.filter(
        (t) => t.currentLevel < 0 || (t.minThreshold > 0 && t.currentLevel <= t.minThreshold)
    )

    const fuelSummaries = Array.from(
        activeTanks.reduce((map, tank) => {
            const key = tank.fuelId
            const existing = map.get(key) || {
                fuelId: key,
                fuelName: tank.fuel?.name || `Fuel #${key}`,
                tankCount: 0,
                stock: 0,
                capacity: 0,
                hasLowStock: false,
                hasNegative: false,
            }
            existing.tankCount += 1
            existing.stock += tank.currentLevel
            existing.capacity += tank.capacity
            if (tank.currentLevel < 0) existing.hasNegative = true
            if (tank.currentLevel < 0 || (tank.minThreshold > 0 && tank.currentLevel <= tank.minThreshold)) {
                existing.hasLowStock = true
            }
            map.set(key, existing)
            return map
        }, new Map<number, {
            fuelId: number
            fuelName: string
            tankCount: number
            stock: number
            capacity: number
            hasLowStock: boolean
            hasNegative: boolean
        }>()).values()
    ).sort((a, b) => a.fuelName.localeCompare(b.fuelName))

    const handleAddClick = () => {
        setSelectedTankToEdit(undefined)
        setIsAddDialogOpen(true)
    }

    const handleEditClick = (tank: Tank) => {
        setSelectedTankToEdit(tank)
        setIsAddDialogOpen(true)
    }

    const handleDeliveryClick = (tank: Tank) => {
        setSelectedDeliveryToEdit(null)
        setSelectedTankForDelivery(tank)
        setIsDeliveryDialogOpen(true)
    }

    const handleEditDeliveryClick = (tx: TankTransaction) => {
        setSelectedTankForDelivery(null)
        setSelectedDeliveryToEdit(tx)
        setIsDeliveryDialogOpen(true)
    }

    const handleDeleteClick = (id: number) => {
        setTankIdToDelete(id)
        setIsDeleteDialogOpen(true)
    }

    const confirmDelete = () => {
        if (tankIdToDelete) {
            deleteMutation.mutate({ id: tankIdToDelete })
        }
    }

    return (
        <div className="container mx-auto py-8 space-y-6 px-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-bold tracking-tight">Tanks</h2>
                    <p className="text-sm text-muted-foreground">
                        Monitor underground fuel storage, record tanker deliveries, and track shift deductions.
                    </p>
                </div>
                <Button onClick={handleAddClick}>
                    <HugeiconsIcon icon={PlusSignIcon} className="mr-2 h-4 w-4" /> Add Tank
                </Button>
            </div>

            {/* Fuel-Specific KPI Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {fuelSummaries.map((summary) => {
                    const pct = summary.capacity > 0 ? (summary.stock / summary.capacity) * 100 : 0
                    const clampedPct = Math.max(0, Math.min(100, pct))
                    const barColor = summary.hasNegative
                        ? "bg-destructive"
                        : summary.hasLowStock
                          ? "bg-amber-500"
                          : "bg-emerald-500"

                    return (
                        <Card key={summary.fuelId}>
                            <CardHeader className="pb-2">
                                <div className="flex items-center justify-between gap-2">
                                    <CardDescription className="font-medium text-foreground">
                                        {summary.fuelName}
                                    </CardDescription>
                                    <Badge variant="outline" className="text-xs font-normal">
                                        {summary.tankCount} {summary.tankCount === 1 ? "tank" : "tanks"}
                                    </Badge>
                                </div>
                                <CardTitle className={`text-2xl ${summary.hasNegative ? "text-destructive" : ""}`}>
                                    {summary.stock.toLocaleString()} L
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                                    <div
                                        className={`h-full transition-all duration-300 ${barColor}`}
                                        style={{ width: `${clampedPct}%` }}
                                    />
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    of {summary.capacity.toLocaleString()} L ({pct.toFixed(1)}%)
                                </p>
                            </CardContent>
                        </Card>
                    )
                })}

                <Card className={lowStockTanks.length > 0 ? "border-amber-500/50 bg-amber-500/5" : ""}>
                    <CardHeader className="pb-2">
                        <CardDescription>Low Stock Alerts</CardDescription>
                        <CardTitle className={`text-2xl ${lowStockTanks.length > 0 ? "text-amber-600 dark:text-amber-400" : ""}`}>
                            {lowStockTanks.length}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-xs text-muted-foreground">
                            {lowStockTanks.length > 0
                                ? lowStockTanks.map((t) => `${t.code} (${t.fuel?.name || ""})`).join(", ")
                                : `All ${activeTanks.length} active tank(s) above threshold`}
                        </p>
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="tanks" className="space-y-4">
                <TabsList>
                    <TabsTrigger value="tanks">Tanks ({tanks.length})</TabsTrigger>
                    <TabsTrigger value="ledger">Stock Ledger</TabsTrigger>
                </TabsList>

                <TabsContent value="tanks" className="space-y-4">
                    {tanksQuery.isLoading ? (
                        <div className="flex justify-center py-12">
                            <Spinner />
                        </div>
                    ) : tanks.length === 0 ? (
                        <Card>
                            <CardContent className="flex flex-col items-center justify-center py-12 text-center space-y-3">
                                <HugeiconsIcon icon={PolyTankIcon} className="h-10 w-10 text-muted-foreground" />
                                <div>
                                    <p className="font-medium">No tanks configured yet</p>
                                    <p className="text-sm text-muted-foreground">
                                        Add your first storage tank and link nozzles to track fuel stock automatically.
                                    </p>
                                </div>
                                <Button onClick={handleAddClick}>
                                    <HugeiconsIcon icon={PlusSignIcon} className="mr-2 h-4 w-4" /> Add Tank
                                </Button>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                            {tanks.map((tank) => {
                                const isLow =
                                    tank.currentLevel < 0 ||
                                    (tank.minThreshold > 0 && tank.currentLevel <= tank.minThreshold)
                                const isNegative = tank.currentLevel < 0

                                return (
                                    <Card key={tank.id} className={!tank.isActive ? "opacity-70" : ""}>
                                        <CardHeader className="pb-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <CardTitle className="text-lg">{tank.code}</CardTitle>
                                                        {tank.fuel && (
                                                            <Badge variant="secondary">{tank.fuel.name}</Badge>
                                                        )}
                                                        {!tank.isActive && (
                                                            <Badge variant="outline">Inactive</Badge>
                                                        )}
                                                    </div>
                                                    <CardDescription className="mt-1">{tank.name}</CardDescription>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() => handleEditClick(tank)}
                                                        title="Edit Tank"
                                                    >
                                                        <HugeiconsIcon icon={PencilEdit01Icon} className="h-4 w-4" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="text-destructive"
                                                        onClick={() => handleDeleteClick(tank.id)}
                                                        title="Delete Tank"
                                                    >
                                                        <HugeiconsIcon icon={Delete02Icon} className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                        </CardHeader>

                                        <CardContent className="space-y-4">
                                            {/* Tank-Shaped Level Gauge + Stats */}
                                            <div className="flex items-center gap-4">
                                                <TankGauge
                                                    currentLevel={tank.currentLevel}
                                                    capacity={tank.capacity}
                                                    minThreshold={tank.minThreshold}
                                                />
                                                <div className="flex-1 min-w-0 space-y-2">
                                                    <div>
                                                        <div className="text-xs text-muted-foreground">Current Stock</div>
                                                        <div className={`text-xl font-bold ${isNegative ? "text-destructive" : ""}`}>
                                                            {tank.currentLevel.toLocaleString()} L
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            of {tank.capacity.toLocaleString()} L capacity
                                                        </div>
                                                    </div>

                                                    <div className="text-xs text-muted-foreground space-y-0.5">
                                                        <div>
                                                            Remaining space:{" "}
                                                            <span className="font-medium text-foreground">
                                                                {Math.max(0, tank.capacity - tank.currentLevel).toLocaleString()} L
                                                            </span>
                                                        </div>
                                                        <div>Low alert: {tank.minThreshold.toLocaleString()} L</div>
                                                    </div>

                                                    {isLow && (
                                                        <div className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                                                            <HugeiconsIcon icon={Alert02Icon} className="h-3.5 w-3.5" />
                                                            {isNegative ? "Stock discrepancy" : "Low stock"}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Linked Nozzles */}
                                            <div className="space-y-1">
                                                <div className="text-xs font-medium text-muted-foreground">
                                                    Linked Nozzles ({tank.nozzles?.length || 0})
                                                </div>
                                                {tank.nozzles && tank.nozzles.length > 0 ? (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {tank.nozzles.map((n) => (
                                                            <Badge key={n.id} variant="outline" className="text-xs font-normal">
                                                                {n.code}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <p className="text-xs text-muted-foreground">
                                                        No nozzles linked — assign in Dispensers
                                                    </p>
                                                )}
                                            </div>

                                            <Button
                                                variant="outline"
                                                className="w-full"
                                                onClick={() => handleDeliveryClick(tank)}
                                                disabled={!tank.isActive}
                                            >
                                                <HugeiconsIcon icon={PlusSignIcon} className="mr-2 h-4 w-4" />
                                                Record Delivery
                                            </Button>
                                        </CardContent>
                                    </Card>
                                )
                            })}
                        </div>
                    )}
                </TabsContent>

                <TabsContent value="ledger" className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <Select value={filterTankId} onValueChange={setFilterTankId}>
                            <SelectTrigger className="w-[200px]">
                                <SelectValue placeholder="All Tanks" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Tanks</SelectItem>
                                {tanks.map((t) => (
                                    <SelectItem key={t.id} value={t.id.toString()}>
                                        {t.code} - {t.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select value={filterType} onValueChange={setFilterType}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="All Types" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Types</SelectItem>
                                <SelectItem value="DELIVERY">Delivery</SelectItem>
                                <SelectItem value="DISPENSED">Shift Dispensed</SelectItem>
                                <SelectItem value="OPENING">Opening Stock</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <Card>
                        <CardContent className="p-0">
                            {transactionsQuery.isLoading ? (
                                <div className="flex justify-center py-10">
                                    <Spinner />
                                </div>
                            ) : transactions.length === 0 ? (
                                <div className="text-center py-10 text-sm text-muted-foreground">
                                    No tank transactions found.
                                </div>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date & Time</TableHead>
                                            <TableHead>Tank</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead className="text-right">Quantity</TableHead>
                                            <TableHead className="text-right">Balance</TableHead>
                                            <TableHead>Reference / Notes</TableHead>
                                            <TableHead>Recorded By</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {transactions.map((tx) => {
                                            const isInflow = tx.type === "DELIVERY" || tx.type === "OPENING"
                                            return (
                                                <TableRow key={tx.id}>
                                                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                                        {format(new Date(tx.createdAt), "dd MMM yyyy, hh:mm a")}
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="font-medium">{tx.tank?.code}</div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {tx.tank?.fuel?.name}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant={
                                                                tx.type === "DELIVERY"
                                                                    ? "default"
                                                                    : tx.type === "DISPENSED"
                                                                      ? "secondary"
                                                                      : "outline"
                                                            }
                                                        >
                                                            {tx.type === "DISPENSED"
                                                                ? "Shift Dispensed"
                                                                : tx.type === "DELIVERY"
                                                                  ? "Delivery"
                                                                  : "Opening"}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell
                                                        className={`text-right font-medium whitespace-nowrap ${
                                                            isInflow
                                                                ? "text-emerald-600 dark:text-emerald-400"
                                                                : "text-amber-600 dark:text-amber-400"
                                                        }`}
                                                    >
                                                        {isInflow ? "+" : "-"}
                                                        {tx.quantity.toLocaleString()} L
                                                    </TableCell>
                                                    <TableCell className="text-right text-xs whitespace-nowrap">
                                                        <span className="text-muted-foreground">
                                                            {tx.balanceBefore.toLocaleString()} →
                                                        </span>{" "}
                                                        <span className="font-medium">
                                                            {tx.balanceAfter.toLocaleString()} L
                                                        </span>
                                                    </TableCell>
                                                    <TableCell className="text-xs max-w-[240px]">
                                                        {tx.referenceNo && (
                                                            <div className="font-medium">Ref: {tx.referenceNo}</div>
                                                        )}
                                                        {tx.supplier && (
                                                            <div className="text-muted-foreground">
                                                                Supplier: {tx.supplier}
                                                            </div>
                                                        )}
                                                        {tx.notes && (
                                                            <div className="text-muted-foreground truncate" title={tx.notes}>
                                                                {tx.notes}
                                                            </div>
                                                        )}
                                                        {!tx.referenceNo && !tx.supplier && !tx.notes && "—"}
                                                    </TableCell>
                                                    <TableCell className="text-xs text-muted-foreground">
                                                        {tx.recordedBy?.name || tx.recordedBy?.username || "System"}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        {tx.type === "DELIVERY" ? (
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                onClick={() => handleEditDeliveryClick(tx)}
                                                                title="Edit Delivery"
                                                            >
                                                                <HugeiconsIcon icon={PencilEdit01Icon} className="h-4 w-4" />
                                                            </Button>
                                                        ) : (
                                                            <span className="text-xs text-muted-foreground">—</span>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            )
                                        })}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            <AddTankDialog
                open={isAddDialogOpen}
                onOpenChange={setIsAddDialogOpen}
                onSuccess={() => setIsAddDialogOpen(false)}
                tankToEdit={selectedTankToEdit}
            />

            <RecordTankDeliveryDialog
                open={isDeliveryDialogOpen}
                onOpenChange={setIsDeliveryDialogOpen}
                onSuccess={() => {
                    setIsDeliveryDialogOpen(false)
                    setSelectedDeliveryToEdit(null)
                }}
                tank={selectedTankForDelivery}
                transactionToEdit={selectedDeliveryToEdit}
                tanks={tanks}
            />

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Tank?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will remove the tank from active inventory. Tanks with linked nozzles cannot be
                            deleted until those nozzles are unlinked.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmDelete}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {deleteMutation.isPending ? "Deleting..." : "Delete"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
