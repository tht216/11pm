"use client";

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface GlassScrollAreaProps {
  children: ReactNode;
  className?: string;
  viewportClassName?: string;
}

const TRACK_PADDING = 10;
const MIN_THUMB_HEIGHT = 28;

/**
 * Vùng cuộn tùy biến hoàn toàn (ẩn 100% thanh cuộn hệ điều hành trên mọi trình duyệt/OS)
 * và hiển thị thanh kéo mảnh dạng viên thuốc caramel-kem nổi mượt theo phong cách Obsidian-Glass.
 */
export function GlassScrollArea({
  children,
  className,
  viewportClassName,
}: GlassScrollAreaProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startY: number; startScrollTop: number } | null>(null);

  const syncThumb = useCallback(() => {
    const vp = viewportRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!vp || !track || !thumb) return;

    const { scrollTop, scrollHeight, clientHeight } = vp;
    const maxScroll = scrollHeight - clientHeight;

    if (maxScroll <= 1) {
      track.style.opacity = "0";
      track.style.pointerEvents = "none";
      return;
    }

    const usableTrack = Math.max(1, clientHeight - TRACK_PADDING * 2);
    const thumbHeight = Math.max(
      MIN_THUMB_HEIGHT,
      Math.round((clientHeight / scrollHeight) * usableTrack),
    );
    const maxOffset = Math.max(0, usableTrack - thumbHeight);
    const offset = (scrollTop / maxScroll) * maxOffset;

    track.style.opacity = "1";
    track.style.pointerEvents = "auto";
    thumb.style.height = `${thumbHeight}px`;
    thumb.style.transform = `translate3d(0, ${offset}px, 0)`;
  }, []);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    syncThumb();

    const ro = new ResizeObserver(syncThumb);
    ro.observe(vp);
    if (vp.firstElementChild) ro.observe(vp.firstElementChild);

    const mo = new MutationObserver(syncThumb);
    mo.observe(vp, { childList: true, subtree: true });

    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [syncThumb]);

  const onThumbPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const vp = viewportRef.current;
    if (!vp) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startScrollTop: vp.scrollTop };
  }, []);

  const onThumbPointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const vp = viewportRef.current;
    const thumb = thumbRef.current;
    if (!drag || !vp || !thumb) return;

    const { scrollHeight, clientHeight } = vp;
    const maxScroll = scrollHeight - clientHeight;
    if (maxScroll <= 0) return;

    const usableTrack = Math.max(1, clientHeight - TRACK_PADDING * 2);
    const thumbHeight = thumb.offsetHeight || MIN_THUMB_HEIGHT;
    const maxOffset = Math.max(1, usableTrack - thumbHeight);
    const deltaY = e.clientY - drag.startY;
    vp.scrollTop = drag.startScrollTop + (deltaY / maxOffset) * maxScroll;
  }, []);

  const onThumbPointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  return (
    <div className={cn("group/scroll relative min-h-0 flex-1 overflow-hidden", className)}>
      <div
        ref={viewportRef}
        onScroll={syncThumb}
        className={cn("no-scrollbar h-full w-full overflow-y-auto", viewportClassName)}
      >
        {children}
      </div>

      {/* Thanh cuộn kính nổi tùy biến hoàn toàn ở mép phải */}
      <div
        ref={trackRef}
        aria-hidden="true"
        style={{
          top: TRACK_PADDING,
          bottom: TRACK_PADDING,
          opacity: 0,
          pointerEvents: "none",
        }}
        className="absolute right-1.5 z-30 w-1.5 rounded-full bg-[#fff4e1]/[0.06] transition-opacity duration-200"
      >
        <div
          ref={thumbRef}
          onPointerDown={onThumbPointerDown}
          onPointerMove={onThumbPointerMove}
          onPointerUp={onThumbPointerUp}
          onPointerCancel={onThumbPointerUp}
          className="w-full cursor-grab rounded-full bg-gradient-to-b from-[#ffe2b8]/55 via-[#f2b574]/65 to-[#c2682a]/60 shadow-[0_0_8px_rgba(242,181,116,0.35)] transition-[background-color,box-shadow] duration-150 hover:from-[#ffe8c8]/85 hover:via-[#f2b574]/95 hover:to-[#d47a38]/90 hover:shadow-[0_0_12px_rgba(242,181,116,0.65)] active:cursor-grabbing"
        />
      </div>
    </div>
  );
}
