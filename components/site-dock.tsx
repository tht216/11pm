"use client";

import { useEffect, useState } from "react";
import {
  IconCup,
  IconHome,
  IconMapPin,
  IconShoppingBag,
  IconSparkles,
  IconUser,
} from "@tabler/icons-react";
import { FloatingDock } from "@/components/ui/floating-dock";

const DOCK_LINKS = [
  {
    id: "home",
    title: "Home",
    icon: <IconHome className="h-full w-full text-current" />,
    href: "#",
  },
  {
    id: "for-you",
    title: "For You",
    icon: <IconCup className="h-full w-full text-current" />,
    href: "#menu",
  },
  // {
  //   id: "brand",
  //   title: "11PM.Cha",
  //   icon: (
  //     /* eslint-disable-next-line @next/next/no-img-element */
  //     <img
  //       src="/brand/logo-cup.svg"
  //       width={24}
  //       height={24}
  //       alt="11PM.Cha"
  //       className="h-full w-full object-contain"
  //     />
  //   ),
  //   href: "#",
  // },
  // {
  //   id: "highlights",
  //   title: "Highlights",
  //   icon: <IconSparkles className="h-full w-full text-current" />,
  //   href: "#stats",
  // },
  // {
  //   id: "order",
  //   title: "Order",
  //   icon: <IconShoppingBag className="h-full w-full text-current" />,
  //   href: "#menu",
  // },
  // {
  //   id: "locations",
  //   title: "Locations",
  //   icon: <IconMapPin className="h-full w-full text-current" />,
  //   href: "#stores",
  // },
  // {
  //   id: "account",
  //   title: "Account",
  //   icon: <IconUser className="h-full w-full text-current" />,
  //   href: "#account",
  // },
];

// Danh sách section theo đúng thứ tự từ trên xuống để xác định mục đang xem khi cuộn trang
const TRACKED_SECTIONS: { sectionId: string; dockId: string }[] = [
  { sectionId: "stats", dockId: "highlights" },
  { sectionId: "menu", dockId: "for-you" },
  { sectionId: "stores", dockId: "locations" },
  { sectionId: "account", dockId: "account" },
];

// Thanh điều hướng nổi cố định ở cạnh dưới màn hình (giữa trên desktop, góc dưới-phải trên mobile)
export function SiteDock() {
  const [activeId, setActiveId] = useState("home");

  useEffect(() => {
    let raf = 0;

    const updateActive = () => {
      raf = 0;
      const existing = TRACKED_SECTIONS.map((s) => ({
        ...s,
        el: document.getElementById(s.sectionId),
      })).filter((s): s is { sectionId: string; dockId: string; el: HTMLElement } => Boolean(s.el));

      // Khi cuộn chạm đáy trang, ưu tiên kích hoạt mục cuối cùng đang tồn tại
      const atBottom =
        window.scrollY > 40 &&
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (atBottom && existing.length > 0) {
        setActiveId(existing[existing.length - 1].dockId);
        return;
      }

      const probeY = window.innerHeight * 0.42;
      let current = "home";
      for (const item of existing) {
        if (item.el.getBoundingClientRect().top <= probeY) {
          current = item.dockId;
        }
      }
      setActiveId(current);
    };

    const scheduleUpdate = () => {
      if (!raf) raf = requestAnimationFrame(updateActive);
    };

    updateActive();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-end px-4 md:justify-center">
      <div className="pointer-events-auto">
        <FloatingDock
          items={DOCK_LINKS}
          activeId={activeId}
          desktopClassName="shadow-xl shadow-black/10"
          mobileClassName="shadow-lg shadow-black/15"
        />
      </div>
    </div>
  );
}
