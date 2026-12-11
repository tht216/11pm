"use client";

import { useState } from "react";
import { motion } from "motion/react";

type NavId = "home" | "menu" | "brews" | "stores";

const NAV_ITEMS: { id: NavId; label: string; href: string }[] = [
  { id: "home", label: "Home", href: "#" },
  { id: "menu", label: "Menu", href: "#menu" },
  { id: "brews", label: "Signature Brews", href: "#order" },
  { id: "stores", label: "Locations", href: "#stores" },
];

function NavIcon({ id }: { id: NavId }) {
  switch (id) {
    case "home":
      return (
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <path d="M10 2.6 2.5 8.8a.75.75 0 0 0 .48 1.32h1.27v6.13c0 .69.56 1.25 1.25 1.25h3v-4.25h3v4.25h3c.69 0 1.25-.56 1.25-1.25v-6.13h1.27a.75.75 0 0 0 .48-1.32L10 2.6Z" />
        </svg>
      );
    case "menu":
      return (
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13.5 13.5 3.2 3.2" strokeLinecap="round" />
        </svg>
      );
    case "brews":
      return (
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <rect x="3.5" y="3.5" width="5" height="5" rx="1.2" />
          <rect x="11.5" y="3.5" width="5" height="5" rx="1.2" />
          <rect x="3.5" y="11.5" width="5" height="5" rx="1.2" />
          <rect x="11.5" y="11.5" width="5" height="5" rx="1.2" />
        </svg>
      );
    case "stores":
      return (
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M10 17s5.5-4.4 5.5-8.7a5.5 5.5 0 1 0-11 0C4.5 12.6 10 17 10 17Z" />
          <circle cx="10" cy="8.3" r="1.8" />
        </svg>
      );
  }
}

interface HeroSideDockProps {
  ready?: boolean;
}

export function HeroSideDock({ ready = true }: HeroSideDockProps) {
  const [active, setActive] = useState<NavId>("home");

  return (
    <motion.nav
      aria-label="Quick navigation"
      initial={{ opacity: 0, x: -20 }}
      animate={ready ? { opacity: 1, x: 0 } : { opacity: 0, x: -20 }}
      transition={{ duration: 0.7, delay: 0.25 }}
      className="pointer-events-none absolute inset-y-0 left-3.5 z-20 hidden flex-col justify-between py-20 md:flex"
    >
      {/* Thanh điều hướng dọc trên: kính mờ kèm viên active trượt lò xo layoutId */}
      <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-full border border-[#fff4e1]/25 bg-[#fff4e1]/15 p-1.5 backdrop-blur-md">
        {NAV_ITEMS.map((item) => {
          const isActive = active === item.id;
          return (
            <motion.a
              key={item.id}
              href={item.href}
              aria-label={item.label}
              onClick={() => setActive(item.id)}
              whileTap={{ scale: 0.92 }}
              className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e9c38a] ${
                isActive ? "text-[#2d1b12]" : "text-[#fff4e1]/80 hover:text-white"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="side-dock-active"
                  transition={{ type: "spring", stiffness: 360, damping: 28 }}
                  className="absolute inset-0 rounded-full bg-[#faf4ea] shadow-sm"
                />
              )}
              <span className="relative z-10">
                <NavIcon id={item.id} />
              </span>
            </motion.a>
          );
        })}

        <span className="my-0.5 h-px w-5 bg-[#fff4e1]/25" aria-hidden="true" />

        {/* Huy hiệu thương hiệu tròn nhỏ trên thanh dock */}
        <motion.div
          whileHover={{ rotate: -8, scale: 1.06 }}
          transition={{ type: "spring", stiffness: 340, damping: 22 }}
          className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-[#faf4ea]/70 bg-[#2d1b12] p-1.5"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-cup.svg" alt="11PM.Cha" className="h-full w-full object-contain invert" />
        </motion.div>
      </div>

      {/* Thanh tiện ích dọc dưới màu kem đồng bộ khung viền */}
      <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-full bg-[#faf4ea] p-1.5 text-[#2d1b12]/70 shadow-md shadow-[#2d1b12]/15">
        <motion.a
          href="#menu"
          aria-label="Explore brews"
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[#2d1b12]/8 hover:text-[#2d1b12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M4 6h10v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6Z" />
            <path d="M14 7.5h1.8a1.7 1.7 0 0 1 0 3.4H14" />
          </svg>
        </motion.a>
        <motion.a
          href="#order"
          aria-label="Warm ritual"
          whileHover={{ scale: 1.08, rotate: 18 }}
          whileTap={{ scale: 0.92 }}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2d1b12] text-[#faf4ea] transition-colors hover:bg-[#462a1c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
            <circle cx="10" cy="10" r="3.5" />
            <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </motion.a>
      </div>
    </motion.nav>
  );
}
