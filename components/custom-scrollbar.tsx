"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { motion, useScroll, useTransform } from "motion/react";

const TRACK_INSET = 12; // 12px lề trên và dưới của rãnh cuộn nổi
const MIN_THUMB = 44;

// Thanh cuộn nổi (overlay) tùy chỉnh hoàn toàn, không chiếm chiều rộng bố cục khi ẩn/hiện
export function CustomScrollbar() {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; startY: number; startScroll: number } | null>(null);
  const hideTimerRef = useRef<number>(0);

  const [metrics, setMetrics] = useState({ scrollable: false, trackH: 0, thumbH: MIN_THUMB });
  const [active, setActive] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [dragging, setDragging] = useState(false);

  const { scrollYProgress } = useScroll();
  const maxThumbY = Math.max(0, metrics.trackH - metrics.thumbH);
  const thumbY = useTransform(scrollYProgress, [0, 1], [0, maxThumbY]);

  const measure = useCallback(() => {
    const doc = document.documentElement;
    const viewH = window.innerHeight;
    const scrollH = doc.scrollHeight;
    const scrollable = scrollH > viewH + 2;
    const trackH = Math.max(0, viewH - TRACK_INSET * 2);
    const thumbH = scrollable
      ? Math.max(MIN_THUMB, Math.min(trackH * 0.6, (viewH / scrollH) * trackH))
      : MIN_THUMB;
    setMetrics({ scrollable, trackH, thumbH });
  }, []);

  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.documentElement);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const activeRef = useRef(false);
  // Làm rõ thanh cuộn khi người dùng đang cuộn (chỉ cập nhật state 1 lần mỗi lượt cuộn để không lag)
  useEffect(() => {
    const onScroll = () => {
      if (!activeRef.current) {
        activeRef.current = true;
        setActive(true);
      }
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        activeRef.current = false;
        setActive(false);
      }, 900);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const onTrackPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.target !== trackRef.current || !metrics.scrollable) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const clickY = e.clientY - rect.top - metrics.thumbH / 2;
      const ratio = Math.max(0, Math.min(1, clickY / Math.max(1, maxThumbY)));
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: ratio * maxScroll, behavior: "smooth" });
    },
    [metrics.scrollable, metrics.thumbH, maxThumbY],
  );

  const onThumbPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, startY: e.clientY, startScroll: window.scrollY };
    setDragging(true);
  }, []);

  const onThumbPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== e.pointerId || maxThumbY <= 0) return;
      const dy = e.clientY - drag.startY;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: drag.startScroll + (dy / maxThumbY) * maxScroll, behavior: "instant" });
    },
    [maxThumbY],
  );

  const onThumbPointerEnd = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  }, []);

  if (!metrics.scrollable) return null;

  const visible = active || hovering || dragging;

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      onPointerDown={onTrackPointerDown}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      className="fixed top-3 right-1.5 bottom-3 z-50 hidden w-3 justify-center rounded-full transition-colors duration-300 hover:bg-[#2d1b12]/8 sm:flex"
    >
      <motion.div
        onPointerDown={onThumbPointerDown}
        onPointerMove={onThumbPointerMove}
        onPointerUp={onThumbPointerEnd}
        onPointerCancel={onThumbPointerEnd}
        style={{ y: thumbY, height: metrics.thumbH }}
        animate={{
          opacity: visible ? 1 : 0.25,
          width: hovering || dragging ? 7 : 4,
        }}
        transition={{ duration: 0.2 }}
        className={`cursor-pointer rounded-full touch-none select-none transition-colors ${
          dragging
            ? "bg-[#c86631]"
            : hovering
              ? "bg-[#9c5424]/85"
              : "bg-[#2d1b12]/45"
        }`}
      />
    </div>
  );
}
