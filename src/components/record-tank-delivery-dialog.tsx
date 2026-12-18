"use client"

import { useState, useEffect } from "react"
import { trpc } from "@/lib/trpc"
import { Tank } from "@/lib/api"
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
import { toast } from "sonner"

interface RecordTankDeliveryDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    tank: Tank | null
}

export function RecordTankDeliveryDialog({
    open,
    onOpenChange,
    onSuccess,
    tank,
}: RecordTankDeliveryDialogProps) {
    const utils = trpc.useUtils()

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

    const [quantity, setQuantity] = useState("")
    const [supplier, setSupplier] = useState("")
    const [referenceNo, setReferenceNo] = useState("")
    const [notes, setNotes] = useState("")

    useEffect(() => {
        if (open) {
            setQuantity("")
            setSupplier("")
            setReferenceNo("")
            setNotes("")
        }
    }, [open, tank?.id])

    if (!tank) return null

    const parsedQty = parseFloat(quantity) || 0
    const remainingSpace = Math.max(0, tank.capacity - tank.currentLevel)
    const projectedLevel = tank.currentLevel + parsedQty
    const exceedsCapacity = projectedLevel > tank.capacity

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        if (parsedQty <= 0) {
            toast.error("Enter a valid delivery quantity")
            return
        }
        deliveryMutation.mutate({
            tankId: tank.id,
            quantity: parsedQty,
            supplier: supplier.trim() || undefined,
            referenceNo: referenceNo.trim() || undefined,
            notes: notes.trim() || undefined,
        })
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[480px]">
                <DialogHeader>
                    <DialogTitle>Record Fuel Delivery</DialogTitle>
                    <DialogDescription>
                        {tank.code} — {tank.name} ({tank.fuel?.name})
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit}>
                    <div className="grid gap-4 py-4">
                        <div className="rounded-lg border bg-muted/40 p-3 text-sm space-y-1">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Current Stock</span>
                                <span className="font-medium">{tank.currentLevel.toLocaleString()} L</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Available Space</span>
                                <span className="font-medium">{remainingSpace.toLocaleString()} L</span>
                            </div>
                            {parsedQty > 0 && (
                                <div className="flex justify-between border-t pt-1 mt-1">
                                    <span className="text-muted-foreground">After Delivery</span>
                                    <span className={exceedsCapacity ? "font-semibold text-destructive" : "font-semibold text-emerald-600"}>
                                        {projectedLevel.toLocaleString()} / {tank.capacity.toLocaleString()} L
                                    </span>
                                </div>
                            )}
                        </div>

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
                            {exceedsCapacity && (
                                <p className="text-xs text-destructive">
                                    Exceeds tank capacity by {(projectedLevel - tank.capacity).toLocaleString()} L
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
                        <Button type="submit" disabled={deliveryMutation.isPending || exceedsCapacity}>
                            {deliveryMutation.isPending ? "Recording..." : "Record Delivery"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
