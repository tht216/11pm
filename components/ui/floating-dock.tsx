'use client';
/**
 * Note: Use position fixed according to your needs
 * Desktop navbar is better positioned at the bottom
 * Mobile navbar is better positioned at bottom right.
 **/

import { cn } from '@/lib/utils';
import { LiquidGlass } from '@/components/ui/liquid-glass';
import { IconLayoutNavbarCollapse } from '@tabler/icons-react';
import {
  AnimatePresence,
  MotionValue,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';

import { useEffect, useRef, useState } from 'react';

// Cuộn mượt tới đầu trang hoặc mục neo tương ứng (tự tắt hiệu ứng khi bật reduced-motion)
function handleSmoothNav(e: React.MouseEvent<HTMLAnchorElement>, href: string) {
  if (!href.startsWith('#')) return;
  const behavior: ScrollBehavior = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches
    ? 'auto'
    : 'smooth';
  if (href === '#') {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior });
    return;
  }
  const target = document.getElementById(href.slice(1));
  if (target) {
    e.preventDefault();
    target.scrollIntoView({ behavior, block: 'start' });
  }
}

export interface FloatingDockItem {
  id?: string;
  title: string;
  icon: React.ReactNode;
  href: string;
}

export const FloatingDock = ({
  items,
  activeId,
  desktopClassName,
  mobileClassName,
}: {
  items: FloatingDockItem[];
  activeId?: string;
  desktopClassName?: string;
  mobileClassName?: string;
}) => {
  return (
    <>
      <FloatingDockDesktop
        items={items}
        activeId={activeId}
        className={desktopClassName}
      />
      <FloatingDockMobile
        items={items}
        activeId={activeId}
        className={mobileClassName}
      />
    </>
  );
};

const FloatingDockMobile = ({
  items,
  activeId,
  className,
}: {
  items: FloatingDockItem[];
  activeId?: string;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn('relative block md:hidden', className)}>
      <AnimatePresence>
        {open && (
          <motion.div
            layoutId="nav"
            className="absolute inset-x-0 bottom-full mb-2 flex flex-col gap-2"
          >
            {items.map((item, idx) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 10 }}
                animate={{
                  opacity: 1,
                  y: 0,
                }}
                exit={{
                  opacity: 0,
                  y: 10,
                  transition: {
                    delay: idx * 0.05,
                  },
                }}
                transition={{ delay: (items.length - 1 - idx) * 0.05 }}
              >
                <a
                  href={item.href}
                  key={item.title}
                  onClick={(e) => {
                    handleSmoothNav(e, item.href);
                    setOpen(false);
                  }}
                  aria-label={item.title}
                  aria-current={
                    activeId && item.id === activeId ? 'location' : undefined
                  }
                  className={cn(
                    'relative flex h-10 w-10 items-center justify-center rounded-full transition-colors',
                    activeId && item.id === activeId
                      ? 'text-[#faf4ea]'
                      : 'text-[#2d1b12]/80',
                  )}
                >
                  {/* Mục đang chọn vẫn giữ hiệu ứng Liquid Glass nhưng phủ sắc nâu tối */}
                  <LiquidGlass
                    aria-hidden="true"
                    tint={0.22}
                    scale={22}
                    bevelDepth={8}
                    aberration={2}
                    // style={
                    //   activeId && item.id === activeId
                    //     ? { backgroundColor: 'rgb(45 27 18 / 0.64)' }
                    //     : undefined
                    // }
                    className={cn(
                      'pointer-events-none absolute inset-0 -z-10 border',
                      // activeId && item.id === activeId
                      //   ? "border-[#fff4e1]/30 shadow-[0_8px_20px_rgba(45,27,18,0.28),inset_0_1px_0_rgba(255,244,225,0.35)]"
                      //   : "border-white/65 shadow-md shadow-[#2d1b12]/12",
                    )}
                  />
                  <div className="h-4 w-4">{item.icon}</div>
                </a>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        aria-label="Toggle navigation menu"
        onClick={() => setOpen(!open)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full"
      >
        <LiquidGlass
          aria-hidden="true"
          tint={0.22}
          scale={22}
          bevelDepth={8}
          aberration={2}
          className="pointer-events-none absolute inset-0 -z-10 border border-white/65 shadow-md shadow-[#2d1b12]/12"
        />
        <IconLayoutNavbarCollapse className="h-5 w-5 text-[#2d1b12]/80" />
      </button>
    </div>
  );
};

const FloatingDockDesktop = ({
  items,
  activeId,
  className,
}: {
  items: FloatingDockItem[];
  activeId?: string;
  className?: string;
}) => {
  const mouseX = useMotionValue(Infinity);
  const prefersReducedMotion = useReducedMotion();

  // Báo cho Hero biết khi chuột nằm trên thanh dock để tạm dừng WebGL, giữ nguyên hiệu ứng dock ban đầu
  const notifyDockHover = (active: boolean) => {
    window.dispatchEvent(
      new CustomEvent('hero:dock-hover', { detail: active }),
    );
  };

  useEffect(() => {
    return () => notifyDockHover(false);
  }, []);

  return (
    <motion.div
      onMouseEnter={() => notifyDockHover(true)}
      onMouseMove={(e) => {
        if (!prefersReducedMotion) mouseX.set(e.pageX);
      }}
      onMouseLeave={() => {
        mouseX.set(Infinity);
        notifyDockHover(false);
      }}
      className={cn(
        'relative mx-auto hidden h-16 items-end gap-4 rounded-[26px] px-4 pb-3 md:flex',
        className,
      )}
    >
      {/* Lớp nền Liquid Glass tách riêng phía sau để không cắt xén biểu tượng phóng to và tooltip nổi phía trên */}
      <LiquidGlass
        aria-hidden="true"
        radius={26}
        tint={0.18}
        scale={32}
        bevelDepth={12}
        aberration={2}
        className="pointer-events-none absolute inset-0 -z-10 border border-white/65 shadow-[0_14px_38px_rgba(45,27,18,0.16),inset_0_1px_0_rgba(255,255,255,0.8)]"
      />
      {items.map((item) => (
        <IconContainer
          mouseX={mouseX}
          isActive={Boolean(activeId && item.id === activeId)}
          key={item.title}
          {...item}
        />
      ))}
    </motion.div>
  );
};

function IconContainer({
  mouseX,
  isActive,
  title,
  icon,
  href,
}: {
  mouseX: MotionValue;
  isActive: boolean;
  title: string;
  icon: React.ReactNode;
  href: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };

    return val - bounds.x - bounds.width / 2;
  });

  const widthTransform = useTransform(distance, [-150, 0, 150], [40, 80, 40]);
  const heightTransform = useTransform(distance, [-150, 0, 150], [40, 80, 40]);

  const widthTransformIcon = useTransform(
    distance,
    [-150, 0, 150],
    [20, 40, 20],
  );
  const heightTransformIcon = useTransform(
    distance,
    [-150, 0, 150],
    [20, 40, 20],
  );

  const width = useSpring(widthTransform, {
    mass: 0.1,
    stiffness: 150,
    damping: 12,
  });
  const height = useSpring(heightTransform, {
    mass: 0.1,
    stiffness: 150,
    damping: 12,
  });

  const widthIcon = useSpring(widthTransformIcon, {
    mass: 0.1,
    stiffness: 150,
    damping: 12,
  });
  const heightIcon = useSpring(heightTransformIcon, {
    mass: 0.1,
    stiffness: 150,
    damping: 12,
  });

  const [hovered, setHovered] = useState(false);

  return (
    <a
      href={href}
      aria-label={title}
      aria-current={isActive ? 'location' : undefined}
      onClick={(e) => handleSmoothNav(e, href)}
      className="relative flex flex-col items-center"
    >
      <motion.div
        ref={ref}
        style={{ width, height }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={cn(
          'relative flex aspect-square items-center justify-center rounded-full transition-colors duration-200',
          // isActive
          //   ? 'text-[#faf4ea]'
          //   : 'border border-white/65 bg-white/55 text-[#2d1b12]/80 shadow-xs backdrop-blur-md',
        )}
      >
        {/* Lớp nền Liquid Glass sắc tối cho mục đang kích hoạt, tách riêng để không cắt tooltip nổi */}
        {isActive && (
          <LiquidGlass
            aria-hidden="true"
            scale={22}
            bevelDepth={8}
            aberration={2}
            // style={{ backgroundColor: 'rgb(45 27 18 / 0.84)' }}
            className="pointer-events-none absolute inset-0 -z-10 border border-[#fff4e1]/30 shadow-[0_8px_22px_rgba(45,27,18,0.28),inset_0_1px_0_rgba(255,244,225,0.38)]"
          />
        )}
        <AnimatePresence>
          {hovered && (
            <motion.div
              initial={{ opacity: 0, y: 10, x: '-50%' }}
              animate={{ opacity: 1, y: 0, x: '-50%' }}
              exit={{ opacity: 0, y: 2, x: '-50%' }}
              className="absolute -top-8 left-1/2 w-fit rounded-md border border-white/75 bg-[#fffdf9]/85 px-2 py-0.5 text-xs font-medium whitespace-pre text-[#2d1b12] shadow-sm backdrop-blur-md"
            >
              {title}
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div
          style={{ width: widthIcon, height: heightIcon }}
          className="flex items-center justify-center"
        >
          {icon}
        </motion.div>
      </motion.div>
    </a>
  );
}
