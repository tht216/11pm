"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { cn } from "@/lib/utils";

export type NotchOption = {
  /** Stable identifier passed back in callbacks. */
  id: string;
  /** What renders for this option. Can be text or any node. */
  label: React.ReactNode;
  /** Optional leading node (icon, swatch, etc.) shown before the label. */
  icon?: React.ReactNode;
};

export type NotchItem = {
  /** Stable identifier for the group. */
  id: string;
  /** Trigger label shown in the bar. */
  label: React.ReactNode;
  /** Optional leading icon for the trigger. */
  icon?: React.ReactNode;
  /** The choices revealed when the group is opened. */
  options: NotchOption[];
  /** Allow selecting multiple options in this group. */
  multiple?: boolean;
  /** Uncontrolled initial selected option id (single-select). */
  defaultValue?: string;
  /** Controlled selected option id (single-select). */
  value?: string;
  /** Uncontrolled initial selected option ids (multi-select). */
  defaultValues?: string[];
  /** Controlled selected option ids (multi-select). */
  values?: string[];
  /** Show the selected value next to the trigger label. Overrides `showSelectedValue`. */
  showValue?: boolean;
  /** Fires with the selected option whenever it changes (single-select). */
  onChange?: (optionId: string, option: NotchOption) => void;
  /** Fires with all selected option ids whenever selection changes (multi-select). */
  onValuesChange?: (optionIds: string[], options: NotchOption[]) => void;
};

export interface NotchProps {
  /** The groups shown inside the notch. Pass one or many. */
  items: NotchItem[];
  /** Pin the notch to the top or bottom of the viewport. */
  position?: "top" | "bottom";
  /** Horizontal alignment of the floating notch. */
  align?: "start" | "center" | "end";
  /** Fired for any group change, in addition to the per-item callback. */
  onItemChange?: (
    itemId: string,
    optionId: string,
    option: NotchOption,
  ) => void;
  /** Close the panel after selecting an option (applies to single-select groups). */
  closeOnSelect?: boolean;
  /** Show each group's selected value next to its trigger label. */
  showSelectedValue?: boolean;
  /** Render dotted dividers between groups. */
  showDividers?: boolean;
  /** Highlight color for the selected option. Any CSS color or variable. */
  accentColor?: string;
  /** Distance from the pinned edge, in pixels. */
  offset?: number;
  /** Play the entrance animation on mount. */
  reveal?: boolean;
  /** Classes applied to the floating shell. */
  className?: string;
  /** Classes applied to every trigger. */
  itemClassName?: string;
  /** Classes applied to the options panel. */
  panelClassName?: string;
  /** Visual surface style: default dark glass or warm LiquidGlass refraction. */
  variant?: "dark" | "liquid-glass";
  /** Render inline inside a flex layout (expanding upward on open without shifting siblings). */
  inline?: boolean;
}

const SHELL_SPRING = { type: "spring" as const, stiffness: 380, damping: 34 };

const LIST_VARIANTS = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.045, delayChildren: 0.08 } },
};

const OPTION_VARIANTS = {
  hidden: { opacity: 0, y: -10, filter: "blur(4px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { type: "spring" as const, stiffness: 420, damping: 30 },
  },
};

function NotchDivider({ light = false }: { light?: boolean }) {
  const dot = light ? "rgba(45,27,18,0.28)" : "rgba(255,255,255,0.35)";
  return (
    <span
      aria-hidden
      className="mx-0.5 h-5 w-px shrink-0 self-center"
      style={{
        backgroundImage: `repeating-linear-gradient(180deg, ${dot} 0px, ${dot} 1px, transparent 1px, transparent 5px)`,
        backgroundSize: "1px 4px",
        backgroundRepeat: "repeat-y",
      }}
    />
  );
}

export const Notch = ({
  items,
  position = "bottom",
  align = "center",
  onItemChange,
  closeOnSelect = true,
  showSelectedValue = true,
  showDividers = true,
  accentColor = "var(--color-blue-500, #3b82f6)",
  offset = 16,
  reveal = true,
  className,
  itemClassName,
  panelClassName,
  variant = "dark",
  inline = false,
}: NotchProps) => {
  const isGlass = variant === "liquid-glass";
  const shellRef = useRef<HTMLDivElement>(null);
  const shellLayoutId = useId();
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [internalSelected, setInternalSelected] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    for (const item of items) {
      if (!item.multiple && item.value === undefined) {
        map[item.id] = item.defaultValue ?? item.options[0]?.id ?? "";
      }
    }
    return map;
  });
  const [internalMulti, setInternalMulti] = useState<Record<string, string[]>>(
    () => {
      const map: Record<string, string[]> = {};
      for (const item of items) {
        if (item.multiple && item.values === undefined) {
          map[item.id] = item.defaultValues ?? [];
        }
      }
      return map;
    },
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenItemId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!openItemId) return;
    function onPointerDown(e: PointerEvent) {
      if (!shellRef.current?.contains(e.target as Node)) setOpenItemId(null);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [openItemId]);

  const getSelectedId = (item: NotchItem) =>
    item.value ?? internalSelected[item.id] ?? item.options[0]?.id;

  const getSelectedIds = (item: NotchItem): string[] =>
    item.values ?? internalMulti[item.id] ?? [];

  const getSelectedOption = (item: NotchItem) =>
    item.options.find((o) => o.id === getSelectedId(item));

  const isOptionSelected = (item: NotchItem, optionId: string) =>
    item.multiple
      ? getSelectedIds(item).includes(optionId)
      : optionId === getSelectedId(item);

  const handleSelect = (item: NotchItem, option: NotchOption) => {
    if (item.multiple) {
      const current = getSelectedIds(item);
      const nextIds = current.includes(option.id)
        ? current.filter((id) => id !== option.id)
        : [...current, option.id];
      if (item.values === undefined) {
        setInternalMulti((prev) => ({ ...prev, [item.id]: nextIds }));
      }
      const nextOptions = item.options.filter((o) => nextIds.includes(o.id));
      item.onValuesChange?.(nextIds, nextOptions);
      item.onChange?.(option.id, option);
      onItemChange?.(item.id, option.id, option);
      return;
    }

    if (item.value === undefined) {
      setInternalSelected((prev) => ({ ...prev, [item.id]: option.id }));
    }
    item.onChange?.(option.id, option);
    onItemChange?.(item.id, option.id, option);
    if (closeOnSelect) setOpenItemId(null);
  };

  const alignClass =
    align === "start"
      ? "justify-start"
      : align === "end"
        ? "justify-end"
        : "justify-center";

  const edgeOffset = (offset + 20) * (position === "top" ? -1 : 1);
  const openItem = items.find((i) => i.id === openItemId) ?? null;

  const optionsPanel = openItem ? (
    <motion.div
      key={openItem.id}
      role="listbox"
      aria-multiselectable={openItem.multiple || undefined}
      aria-label={
        typeof openItem.label === "string" ? openItem.label : openItem.id
      }
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className={cn("w-fit", panelClassName)}
    >
      <motion.div
        className="flex flex-col gap-1.5 p-2"
        variants={LIST_VARIANTS}
        initial="hidden"
        animate="visible"
      >
        {openItem.options.map((option) => {
          const active = isOptionSelected(openItem, option.id);
          return (
            <motion.button
              key={option.id}
              role="option"
              aria-selected={active}
              type="button"
              variants={OPTION_VARIANTS}
              onClick={() => handleSelect(openItem, option)}
              className={cn(
                "flex w-full cursor-pointer items-center justify-between gap-6 rounded-xl px-3 py-2 text-left text-xs font-medium whitespace-nowrap transition-colors",
                active
                  ? "text-white"
                  : isGlass
                    ? "text-[#2d1b12]/85 hover:bg-[#2d1b12]/8 hover:text-[#2d1b12]"
                    : "text-neutral-300 hover:bg-white/5 hover:text-white",
              )}
              style={
                active
                  ? {
                      background: isGlass
                        ? "#2d1b12"
                        : `color-mix(in oklab, ${accentColor} 85%, transparent)`,
                      boxShadow: isGlass
                        ? undefined
                        : `inset 0 0 0 1px color-mix(in oklab, ${accentColor} 40%, transparent)`,
                    }
                  : undefined
              }
            >
              <span className="flex items-center gap-2.5">
                {option.icon ? (
                  <span className="flex shrink-0 items-center justify-center">
                    {option.icon}
                  </span>
                ) : null}
                <span>{option.label}</span>
              </span>
              {active ? (
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: accentColor }}
                />
              ) : null}
            </motion.button>
          );
        })}
        {openItem.multiple ? (
          <button
            type="button"
            onClick={() => setOpenItemId(null)}
            className={cn(
              "mt-0.5 w-full cursor-pointer rounded-xl py-1.5 text-center text-[11px] font-semibold transition-colors",
              isGlass
                ? "bg-[#2d1b12]/10 text-[#2d1b12] hover:bg-[#2d1b12]/16"
                : "bg-white/8 text-neutral-200 hover:bg-white/14",
            )}
          >
            Done
          </button>
        ) : null}
      </motion.div>
    </motion.div>
  ) : (
    <motion.div
      key="__notch-triggers"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="flex w-fit items-center gap-1 p-1"
    >
      {items.map((item, index) => {
        const selected = getSelectedOption(item);
        const multiCount = item.multiple ? getSelectedIds(item).length : 0;
        const isLast = index === items.length - 1;

        return (
          <React.Fragment key={item.id}>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={false}
              onClick={() => setOpenItemId(item.id)}
              className={cn(
                "group flex cursor-pointer items-center gap-2 rounded-full px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors",
                isGlass
                  ? "text-[#2d1b12]/80 hover:bg-white/45 hover:text-[#2d1b12]"
                  : "text-neutral-300 hover:bg-white/6 hover:text-white",
                itemClassName,
              )}
            >
              {item.icon ? (
                <span className="flex shrink-0 items-center justify-center">
                  {item.icon}
                </span>
              ) : null}
              <span className={isGlass ? "font-semibold text-[#2d1b12]" : "text-neutral-100"}>
                {item.label}
              </span>
              {(item.showValue ?? showSelectedValue) ? (
                item.multiple ? (
                  <span className={isGlass ? "text-[#2d1b12]/60" : "text-neutral-400"}>
                    {multiCount > 0 ? `${multiCount} selected` : "None"}
                  </span>
                ) : selected ? (
                  <span className={isGlass ? "text-[#2d1b12]/60" : "text-neutral-400"}>
                    {selected.label}
                  </span>
                ) : null
              ) : null}
            </button>
            {showDividers && !isLast ? <NotchDivider light={isGlass} /> : null}
          </React.Fragment>
        );
      })}
    </motion.div>
  );

  const shellNode = (
    <motion.div
      ref={shellRef}
      layoutId={shellLayoutId}
      layout
      initial={
        reveal
          ? isGlass
            ? { opacity: 0, y: edgeOffset }
            : { opacity: 0, y: edgeOffset, filter: "blur(6px)" }
          : false
      }
      animate={
        isGlass
          ? { opacity: 1, y: 0 }
          : { opacity: 1, y: 0, filter: "blur(0px)" }
      }
      transition={SHELL_SPRING}
      className={cn(
        "pointer-events-auto flex w-fit flex-col overflow-hidden",
        inline && "absolute bottom-0",
        !isGlass &&
          "rounded-xl border border-white/10 bg-neutral-950/95 shadow-[0_12px_40px_-8px_rgba(0,0,0,0.55)] ring-1 ring-neutral-800 backdrop-blur-2xl ring-inset",
        className,
      )}
    >
      {isGlass ? (
        <LiquidGlass
          radius={20}
          tint={0.28}
          frost={18}
          scale={20}
          bevelDepth={10}
          aberration={1.5}
          style={{
            backgroundColor: "rgb(252 248 242 / 0.42)",
            backdropFilter: "blur(24px) saturate(160%)",
            WebkitBackdropFilter: "blur(24px) saturate(160%)",
          }}
          className="border border-white/65 shadow-[0_14px_36px_rgba(31,18,11,0.22),inset_0_1px_0_rgba(255,255,255,0.9)]"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {optionsPanel}
          </AnimatePresence>
        </LiquidGlass>
      ) : (
        <AnimatePresence mode="popLayout" initial={false}>
          {optionsPanel}
        </AnimatePresence>
      )}
    </motion.div>
  );

  if (inline) {
    return (
      <div className={cn("relative z-30 flex h-[44px] w-full items-end", alignClass)}>
        {shellNode}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 z-100 flex translate-z-0 px-4",
        position === "top" ? "top-0" : "bottom-0",
        alignClass,
      )}
      style={
        position === "top"
          ? { paddingTop: `max(${offset}px, env(safe-area-inset-top))` }
          : { paddingBottom: `max(${offset}px, env(safe-area-inset-bottom))` }
      }
    >
      {shellNode}
    </div>
  );
};
