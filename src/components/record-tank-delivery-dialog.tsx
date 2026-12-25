"use client"

import { useState, useEffect } from "react"
import { trpc } from "@/lib/trpc"
import { Tank, TankTransaction } from "@/lib/api"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"

interface RecordTankDeliveryDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    tank: Tank | null
    transactionToEdit?: TankTransaction | null
    tanks?: Tank[]
}

export function RecordTankDeliveryDialog({
    open,
    onOpenChange,
    onSuccess,
    tank,
    transactionToEdit,
    tanks = [],
}: RecordTankDeliveryDialogProps) {
    const utils = trpc.useUtils()
    const isEditMode = !!transactionToEdit

    const deliveryMutation = trpc.tank.recordDelivery.useMutation({
        onSuccess: () => {
            utils.tank.getAll.invalidate()
            utils.tank.getTransactions.invalidate()
            toast.success("Fuel delivery recorded")
            onSuccess()
        },
        onError: (error) => {
            toast.error(error.message || "Failed to record delivery")
        },
    })

    const editDeliveryMutation = trpc.tank.editDelivery.useMutation({
        onSuccess: () => {
            utils.tank.getAll.invalidate()
            utils.tank.getTransactions.invalidate()
            toast.success("Delivery updated and tank balances recalculated")
            onSuccess()
        },
        onError: (error) => {
            toast.error(error.message || "Failed to update delivery")
        },
    })

    const [selectedTankId, setSelectedTankId] = useState<number>(0)
    const [quantity, setQuantity] = useState("")
    const [supplier, setSupplier] = useState("")
    const [referenceNo, setReferenceNo] = useState("")
    const [notes, setNotes] = useState("")

    useEffect(() => {
        if (!open) return
        if (transactionToEdit) {
            setSelectedTankId(transactionToEdit.tankId)
            setQuantity(transactionToEdit.quantity.toString())
            setSupplier(transactionToEdit.supplier || "")
            setReferenceNo(transactionToEdit.referenceNo || "")
            setNotes(transactionToEdit.notes || "")
        } else if (tank) {
            setSelectedTankId(tank.id)
            setQuantity("")
            setSupplier("")
            setReferenceNo("")
            setNotes("")
        }
    }, [open, tank, transactionToEdit])

    const activeTank = isEditMode
        ? tanks.find((t) => t.id === selectedTankId) || tank
        : tank

    if (!activeTank && !isEditMode) return null

    const parsedQty = parseFloat(quantity) || 0

    // Calculate projected level on the target tank
    const projectedLevel = (() => {
        if (!activeTank) return 0
        if (!isEditMode || !transactionToEdit) {
            return activeTank.currentLevel + parsedQty
        }
        if (activeTank.id === transactionToEdit.tankId) {
            return activeTank.currentLevel - transactionToEdit.quantity + parsedQty
        }
        return activeTank.currentLevel + parsedQty
    })()

    const exceedsCapacity = activeTank ? projectedLevel > activeTank.capacity : false
    const remainingSpace = activeTank ? Math.max(0, activeTank.capacity - activeTank.currentLevel) : 0
    const isPending = deliveryMutation.isPending || editDeliveryMutation.isPending

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        if (parsedQty <= 0) {
            toast.error("Enter a valid delivery quantity")
            return
        }

        if (isEditMode && transactionToEdit) {
            if (!selectedTankId) {
                toast.error("Please select a tank")
                return
            }
            editDeliveryMutation.mutate({
                transactionId: transactionToEdit.id,
                tankId: selectedTankId,
                quantity: parsedQty,
                supplier: supplier.trim() || undefined,
                referenceNo: referenceNo.trim() || undefined,
                notes: notes.trim() || undefined,
            })
        } else if (activeTank) {
            deliveryMutation.mutate({
                tankId: activeTank.id,
                quantity: parsedQty,
                supplier: supplier.trim() || undefined,
                referenceNo: referenceNo.trim() || undefined,
                notes: notes.trim() || undefined,
            })
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[480px]">
                <DialogHeader>
                    <DialogTitle>{isEditMode ? "Edit Fuel Delivery" : "Record Fuel Delivery"}</DialogTitle>
                    <DialogDescription>
                        {isEditMode
                            ? "Change the tank, quantity, or delivery details. Tank balances will be recalculated automatically."
                            : activeTank
                              ? `${activeTank.code} — ${activeTank.name} (${activeTank.fuel?.name})`
                              : ""}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit}>
                    <div className="grid gap-4 py-4">
                        {isEditMode && (
                            <div className="grid gap-2">
                                <Label htmlFor="edit-delivery-tank">Tank *</Label>
                                <Select
                                    value={selectedTankId ? selectedTankId.toString() : ""}
                                    onValueChange={(val) => setSelectedTankId(parseInt(val))}
                                >
                                    <SelectTrigger id="edit-delivery-tank">
                                        <SelectValue placeholder="Select tank" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {tanks
                                            .filter((t) => t.isActive || t.id === transactionToEdit?.tankId)
                                            .map((t) => (
                                                <SelectItem key={t.id} value={t.id.toString()}>
                                                    {t.code} — {t.name} ({t.fuel?.name})
                                                </SelectItem>
                                            ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}

                        {activeTank && (
                            <div className="rounded-lg border bg-muted/40 p-3 text-sm space-y-1">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Current Stock ({activeTank.code})</span>
                                    <span className="font-medium">{activeTank.currentLevel.toLocaleString()} L</span>
                                </div>
                                {!isEditMode && (
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Available Space</span>
                                        <span className="font-medium">{remainingSpace.toLocaleString()} L</span>
                                    </div>
                                )}
                                {parsedQty > 0 && (
                                    <div className="flex justify-between border-t pt-1 mt-1">
                                        <span className="text-muted-foreground">
                                            {isEditMode ? "Updated Tank Stock" : "After Delivery"}
                                        </span>
                                        <span className={exceedsCapacity ? "font-semibold text-destructive" : "font-semibold text-emerald-600"}>
                                            {projectedLevel.toLocaleString()} / {activeTank.capacity.toLocaleString()} L
                                        </span>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="grid gap-2">
                            <Label htmlFor="delivery-qty">Quantity (Liters) *</Label>
                            <Input
                                id="delivery-qty"
                                type="number"
                                step="0.01"
                                min="0.01"
                                placeholder="e.g. 5000"
                                value={quantity}
                                onChange={(e) => setQuantity(e.target.value)}
                                required
                            />
                            {exceedsCapacity && activeTank && (
                                <p className="text-xs text-destructive">
                                    Exceeds tank capacity by {(projectedLevel - activeTank.capacity).toLocaleString()} L
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-2">
                                <Label htmlFor="delivery-ref">Invoice / Challan No.</Label>
                                <Input
                                    id="delivery-ref"
                                    placeholder="e.g. INV-2041"
                                    value={referenceNo}
                                    onChange={(e) => setReferenceNo(e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="delivery-supplier">Supplier / Tanker</Label>
                                <Input
                                    id="delivery-supplier"
                                    placeholder="e.g. IOCL Depot"
                                    value={supplier}
                                    onChange={(e) => setSupplier(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor="delivery-notes">Notes</Label>
                            <Textarea
                                id="delivery-notes"
                                rows={2}
                                placeholder="Optional remarks..."
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isPending || exceedsCapacity}>
                            {isPending
                                ? isEditMode
                                    ? "Saving..."
                                    : "Recording..."
                                : isEditMode
                                  ? "Save Changes"
                                  : "Record Delivery"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
