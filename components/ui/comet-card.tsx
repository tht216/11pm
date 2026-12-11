"use client";
import React, { useRef } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useMotionTemplate,
  useReducedMotion,
} from "motion/react";
import { cn } from "@/lib/utils";

export const CometCard = ({
  rotateDepth = 17.5,
  translateDepth = 20,
  disabled = false,
  className,
  children,
}: {
  rotateDepth?: number;
  translateDepth?: number;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [hovered, setHovered] = React.useState(false);
  const inactive = prefersReducedMotion || disabled;

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  // Đưa thẻ về trạng thái phẳng ngay khi bắt đầu kéo thanh trượt để không bị giật 3D
  React.useEffect(() => {
    if (disabled) {
      // Dùng jump(0) để phẳng lập tức mà không tháo/lắp lại lớp 3D compositor
      x.jump(0);
      y.jump(0);
      setHovered(false);
    }
  }, [disabled, x, y]);

  const mouseXSpring = useSpring(x);
  const mouseYSpring = useSpring(y);

  const rotateX = useTransform(
    mouseYSpring,
    [-0.5, 0.5],
    [`-${rotateDepth}deg`, `${rotateDepth}deg`],
  );
  const rotateY = useTransform(
    mouseXSpring,
    [-0.5, 0.5],
    [`${rotateDepth}deg`, `-${rotateDepth}deg`],
  );

  const translateX = useTransform(
    mouseXSpring,
    [-0.5, 0.5],
    [`-${translateDepth}px`, `${translateDepth}px`],
  );
  const translateY = useTransform(
    mouseYSpring,
    [-0.5, 0.5],
    [`${translateDepth}px`, `-${translateDepth}px`],
  );

  const glareX = useTransform(mouseXSpring, [-0.5, 0.5], [0, 100]);
  const glareY = useTransform(mouseYSpring, [-0.5, 0.5], [0, 100]);

  const glareBackground = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255, 255, 255, 0.42) 8%, rgba(255, 255, 255, 0.22) 24%, rgba(255, 255, 255, 0) 75%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    // Tắt xoay 3D khi giảm chuyển động hoặc khi đang kéo thanh trượt
    if (inactive || !ref.current) return;
    if (!hovered) setHovered(true);

    const rect = ref.current.getBoundingClientRect();

    const width = rect.width;
    const height = rect.height;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const xPct = mouseX / width - 0.5;
    const yPct = mouseY / height - 0.5;

    x.set(xPct);
    y.set(yPct);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    x.set(0);
    y.set(0);
  };

  return (
    <div className={cn("perspective-distant", className)}>
      <motion.div
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          translateX,
          translateY,
        }}
        initial={{ scale: 1 }}
        animate={inactive ? { scale: 1 } : undefined}
        whileHover={
          inactive
            ? undefined
            : {
                scale: 1.04,
                transition: { duration: 0.2 },
              }
        }
        className="relative rounded-2xl [backface-visibility:hidden]"
      >
        {children}
        {/* Chỉ bật lớp phản sáng khi rê chuột và không kéo thanh trượt */}
        {hovered && !inactive && (
          <motion.div
            className="pointer-events-none absolute inset-0 z-50 h-full w-full rounded-[16px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.85 }}
            style={{
              background: glareBackground,
            }}
            transition={{ duration: 0.2 }}
          />
        )}
      </motion.div>
    </div>
  );
};
