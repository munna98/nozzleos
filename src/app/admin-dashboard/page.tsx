"use client"

import { useAuth } from "@/lib/auth-context"
import { ActiveShiftsPanel } from "../components/ActiveShiftsPanel"
import { PendingVerificationsPanel } from "../components/PendingVerificationsPanel"
import { FuelRatesPanel } from "../components/FuelRatesPanel"
import { TankLevelsPanel } from "../components/TankLevelsPanel"
import { RecentActivityFeed } from "../components/RecentActivityFeed"
import { StaffPerformanceChart } from "../components/StaffPerformanceChart"
import { QuickLinksCard } from "../components/QuickLinksCard"
import { CreateShiftDialog } from "../components/CreateShiftDialog"
import { RecordProductSaleDialog } from "@/components/record-product-sale-dialog"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { HugeiconsIcon } from "@hugeicons/react"
import { PlusSignIcon, PackageIcon } from "@hugeicons/core-free-icons"

export default function AdminDashboardPage() {
    const { user, isAuthenticated, isLoading } = useAuth()
    const router = useRouter()
    const [isCreateShiftOpen, setIsCreateShiftOpen] = useState(false)
    const [isRecordSaleOpen, setIsRecordSaleOpen] = useState(false)

    useEffect(() => {
        if (isLoading) return

        if (!isAuthenticated) {
            router.push('/login')
        }
    }, [isAuthenticated, isLoading, router])

    if (isLoading) {
        return null // Or spinner
    }

    // If not authenticated, we are redirecting, return null
    if (!user) return null

    const isAdmin = user?.role === 'Admin' || user?.role === 'Manager'

    if (!isAdmin) {
        return (
            <div className="container mx-auto py-10 px-4">
                <h1 className="text-2xl font-bold">Welcome, {user?.name || user?.username}</h1>
                <p className="text-muted-foreground mt-2">
                    Please use the sidebar menu to navigate.
                </p>
            </div>
        )
    }

    return (
        <div className="container mx-auto py-8 px-4 space-y-8">
            <div className="flex flex-row justify-between items-center gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Dashboard</h1>
                </div>
                <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
                    <Button
                        variant="outline"
                        onClick={() => setIsRecordSaleOpen(true)}
                        className="gap-1.5"
                    >
                        <HugeiconsIcon icon={PackageIcon} className="h-4 w-4" />
                        <span>Record Sale</span>
                    </Button>
                    <Button
                        onClick={() => setIsCreateShiftOpen(true)}
                        className="gap-1.5"
                    >
                        <HugeiconsIcon icon={PlusSignIcon} className="h-4 w-4" />
                        <span>Start Shift</span>
                    </Button>
                    <div className="text-xs md:text-sm text-muted-foreground bg-muted px-3 py-1 rounded-full whitespace-nowrap hidden sm:block">
                        <span className="md:hidden">
                            {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
                        </span>
                        <span className="hidden md:inline">
                            {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                        </span>
                    </div>
                </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {/* Left Column - Operational Status */}
                <div className="space-y-6">
                    <ActiveShiftsPanel />
                    <PendingVerificationsPanel />
                </div>

                {/* Middle Column - Fuel Rates, Tank Levels & Activity */}
                <div className="space-y-6">
                    <FuelRatesPanel />
                    <TankLevelsPanel />
                    <RecentActivityFeed />
                </div>

                {/* Right Column - Quick Links & Analytics */}
                <div className="space-y-6">
                    <QuickLinksCard />
                    <StaffPerformanceChart />
                </div>
            </div>

            <CreateShiftDialog
                open={isCreateShiftOpen}
                onOpenChange={setIsCreateShiftOpen}
            />

            <RecordProductSaleDialog
                open={isRecordSaleOpen}
                onOpenChange={setIsRecordSaleOpen}
            />
        </div>
    )
}
