"use client";

import Link from "next/link";
import { useI18n } from "@/components/i18n-context";

export function ContactView() {
  const { t } = useI18n();

  return (
    <main className="flex min-h-[calc(100svh-1.25rem)] w-full flex-col items-center justify-center bg-[#f5ede0] px-5 pt-24 pb-28 text-[#2d1b12] sm:min-h-[calc(100svh-1.75rem)] sm:px-6 sm:py-28">
      <div className="w-full max-w-xl rounded-[28px] border border-[#2d1b12]/12 bg-[#faf4ea] p-7 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9c5424]">
          {t.contact.eyebrow}
        </p>
        <h1 className="mt-2 font-[var(--font-anton)] text-4xl tracking-tight text-[#2d1b12] sm:text-5xl">
          {t.contact.title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#2d1b12]/78">
          {t.contact.description}
        </p>

        <dl className="mt-8 space-y-4 border-t border-[#2d1b12]/12 pt-6 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#2d1b12]/75">{t.contact.hotline}</dt>
            <dd>
              <a
                href="tel:+84908679722"
                className="font-semibold tabular-nums text-[#8c4318] underline decoration-[#8c4318]/45 underline-offset-4 transition hover:text-[#2d1b12] hover:decoration-[#2d1b12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
              >
                (+84) 0908 679 722
              </a>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#2d1b12]/75">{t.contact.instagram}</dt>
            <dd>
              <a
                href="https://instagram.com/11pm.cha"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#8c4318] underline decoration-[#8c4318]/45 underline-offset-4 transition hover:text-[#2d1b12] hover:decoration-[#2d1b12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
              >
                @11pm.cha ↗
              </a>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#2d1b12]/75">{t.contact.deliveryArea}</dt>
            <dd className="font-semibold text-[#2d1b12]">{t.contact.deliveryAreaValue}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#2d1b12]/75">{t.contact.hours}</dt>
            <dd className="font-semibold text-[#2d1b12]">{t.contact.hoursValue}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#2d1b12]/75">{t.contact.freshness}</dt>
            <dd className="font-semibold text-[#2d1b12]">{t.contact.freshnessValue}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/order"
            className="inline-flex h-11 items-center justify-center rounded-full bg-[#2d1b12] px-6 text-xs font-semibold tracking-wide text-[#faf4ea] transition hover:bg-[#42281b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
          >
            {t.contact.browseMenu}
          </Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#2d1b12]/20 px-6 text-xs font-semibold tracking-wide text-[#2d1b12] transition hover:bg-[#2d1b12]/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
          >
            {t.contact.backHome}
          </Link>
        </div>
      </div>
    </main>
  );
}
