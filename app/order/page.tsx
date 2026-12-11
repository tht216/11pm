import type { Metadata } from "next";
import { OrderDashboard } from "@/components/order/OrderDashboard";

export const metadata: Metadata = {
  title: "Đặt món — 11PM.Cha",
  description:
    "Khám phá và tùy chỉnh trà sữa, trà trái cây 11PM.Cha với mô hình chai 3D tương tác.",
};

export default function OrderPage() {
  return (
    <main className="min-h-[calc(100dvh-1.25rem)] w-full bg-[#f5ede0] text-[#2d1b12] lg:h-full lg:min-h-0 lg:overflow-hidden">
      <OrderDashboard />
    </main>
  );
}
