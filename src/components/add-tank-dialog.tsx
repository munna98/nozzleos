"use client"

import { useState, useEffect } from "react"
import { trpc } from "@/lib/trpc"
import { Tank, Fuel } from "@/lib/api"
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"

interface AddTankDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    tankToEdit?: Tank
}

export function AddTankDialog({
    open,
    onOpenChange,
    onSuccess,
    tankToEdit,
}: AddTankDialogProps) {
    const fuelsQuery = trpc.fuel.getAll.useQuery()
    const utils = trpc.useUtils()

    const createMutation = trpc.tank.create.useMutation({
        onSuccess: () => {
            utils.tank.getAll.invalidate()
            utils.tank.getTransactions.invalidate()
            toast.success("Tank created successfully")
            onSuccess()
        },
        onError: (error) => {
            toast.error(error.message || "Failed to create tank")
        },
    })

    const updateMutation = trpc.tank.update.useMutation({
        onSuccess: () => {
            utils.tank.getAll.invalidate()
            toast.success("Tank updated successfully")
            onSuccess()
        },
        onError: (error) => {
            toast.error(error.message || "Failed to update tank")
        },
    })

    const isPending = createMutation.isPending || updateMutation.isPending

    const [formData, setFormData] = useState({
        code: "",
        name: "",
        fuelId: 0,
        capacity: 10000,
        currentLevel: 0,
        minThreshold: 1000,
        isActive: true,
    })

    useEffect(() => {
        if (tankToEdit) {
            setFormData({
                code: tankToEdit.code,
                name: tankToEdit.name,
                fuelId: tankToEdit.fuelId,
                capacity: tankToEdit.capacity,
                currentLevel: tankToEdit.currentLevel,
                minThreshold: tankToEdit.minThreshold,
                isActive: tankToEdit.isActive,
            })
        } else {
            setFormData({
                code: "",
                name: "",
                fuelId: 0,
                capacity: 10000,
                currentLevel: 0,
                minThreshold: 1000,
                isActive: true,
            })
        }
    }, [tankToEdit, open])

    const fuels = fuelsQuery.data?.filter((f: Fuel) => f.isActive) || []

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()

        if (!formData.fuelId) {
            toast.error("Please select a fuel type")
            return
        }

        if (tankToEdit) {
            updateMutation.mutate({
                id: tankToEdit.id,
                data: {
                    code: formData.code,
                    name: formData.name,
                    fuelId: formData.fuelId,
                    capacity: formData.capacity,
                    minThreshold: formData.minThreshold,
                    isActive: formData.isActive,
                },
            })
        } else {
            createMutation.mutate({
                code: formData.code,
                name: formData.name,
                fuelId: formData.fuelId,
                capacity: formData.capacity,
                currentLevel: formData.currentLevel,
                minThreshold: formData.minThreshold,
                isActive: formData.isActive,
            })
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>{tankToEdit ? "Edit Tank" : "Add Tank"}</DialogTitle>
                    <DialogDescription>
                        {tankToEdit
                            ? "Update tank details and threshold settings."
                            : "Add a new storage tank and set its opening stock."}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit}>
                    <div className="grid gap-4 py-4">
                        <div className="grid md:grid-cols-4 items-center gap-4">
                            <Label htmlFor="tank-code" className="text-left md:text-right">
                                Code
                            </Label>
                            <Input
                                id="tank-code"
                                placeholder="e.g. T-1"
                                value={formData.code}
                                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                                className="col-span-3"
                                required
                            />
                        </div>

                        <div className="grid md:grid-cols-4 items-center gap-4">
                            <Label htmlFor="tank-name" className="text-left md:text-right">
                                Name
                            </Label>
                            <Input
                                id="tank-name"
                                placeholder="e.g. Underground Petrol Tank 1"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                className="col-span-3"
                                required
                            />
                        </div>

                        <div className="grid md:grid-cols-4 items-center gap-4">
                            <Label htmlFor="tank-fuel" className="text-left md:text-right">
                                Fuel
                            </Label>
                            <Select
                                value={formData.fuelId ? formData.fuelId.toString() : ""}
                                onValueChange={(val) => setFormData({ ...formData, fuelId: parseInt(val) })}
                            >
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Select fuel type" />
                                </SelectTrigger>
                                <SelectContent>
                                    {fuels.map((f: Fuel) => (
                                        <SelectItem key={f.id} value={f.id.toString()}>
                                            {f.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="grid md:grid-cols-4 items-center gap-4">
                            <Label htmlFor="tank-capacity" className="text-left md:text-right">
                                Capacity (L)
                            </Label>
                            <Input
                                id="tank-capacity"
                                type="number"
                                step="0.01"
                                min="1"
                                value={formData.capacity}
                                onChange={(e) =>
                                    setFormData({ ...formData, capacity: parseFloat(e.target.value) || 0 })
                                }
                                className="col-span-3"
                                required
                            />
                        </div>

                        {!tankToEdit && (
                            <div className="grid md:grid-cols-4 items-center gap-4">
                                <Label htmlFor="tank-opening" className="text-left md:text-right">
                                    Opening Stock (L)
                                </Label>
                                <Input
                                    id="tank-opening"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={formData.currentLevel}
                                    onChange={(e) =>
                                        setFormData({ ...formData, currentLevel: parseFloat(e.target.value) || 0 })
                                    }
                                    className="col-span-3"
                                    required
                                />
                            </div>
                        )}

                        <div className="grid md:grid-cols-4 items-center gap-4">
                            <Label htmlFor="tank-threshold" className="text-left md:text-right">
                                Low Alert (L)
                            </Label>
                            <Input
                                id="tank-threshold"
                                type="number"
                                step="0.01"
                                min="0"
                                value={formData.minThreshold}
                                onChange={(e) =>
                                    setFormData({ ...formData, minThreshold: parseFloat(e.target.value) || 0 })
                                }
                                className="col-span-3"
                            />
                        </div>

                        {tankToEdit && (
                            <div className="grid md:grid-cols-4 items-center gap-4">
                                <Label htmlFor="tank-status" className="text-left md:text-right">
                                    Status
                                </Label>
                                <Select
                                    value={formData.isActive ? "true" : "false"}
                                    onValueChange={(val) => setFormData({ ...formData, isActive: val === "true" })}
                                >
                                    <SelectTrigger className="col-span-3">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="true">Active</SelectItem>
                                        <SelectItem value="false">Inactive</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isPending}>
                            {isPending ? "Saving..." : tankToEdit ? "Save Changes" : "Create Tank"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
