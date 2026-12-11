"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";

// Cấu hình chuyển động thống nhất toàn ứng dụng và tự động tôn trọng prefers-reduced-motion
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </MotionConfig>
  );
}
