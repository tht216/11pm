import { useId } from "react";
import type { ProductItem } from "./products";

interface BottleVisualProps {
  product: ProductItem;
}

// Hình minh họa chai 11PM.Cha nổi khối đồng bộ dáng chai 3D (nắp đen nhám, nhãn kem vát góc, ánh thủy tinh)
export function BottleVisual({ product }: BottleVisualProps) {
  // Tạo ID duy nhất cho mỗi bản sao SVG trong vòng lặp vô hạn để tránh trùng ID gây nháy màu
  const uid = useId().replace(/:/g, "");

  if (product.imageSrc) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={product.imageSrc}
        alt={product.name}
        className="h-36 w-36 object-contain drop-shadow-[0_18px_22px_rgba(45,27,18,0.28)] transition-transform duration-500 group-hover:-translate-y-1.5 group-hover:scale-105"
      />
    );
  }

  const gradId = `liq-${product.id}-${uid}`;
  const glassId = `glass-${product.id}-${uid}`;

  return (
    <div className="relative flex h-36 w-36 items-center justify-center transition-transform duration-500 ease-out group-hover:-translate-y-2 group-hover:scale-105">
      {/* Vầng sáng bằng radial-gradient thuần (không dùng filter blur-xl nặng GPU khi cuộn) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-1 rounded-full transition-opacity duration-500 group-hover:opacity-100"
        style={{
          background: `radial-gradient(circle, ${product.accentGlow} 0%, transparent 68%)`,
          opacity: 0.75,
        }}
      />
      {/* Bóng đổ nền dạng elip nhẹ thay cho SVG drop-shadow để cuộn trang mượt 60fps */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 h-4 w-20 rounded-full"
        style={{
          background: "radial-gradient(ellipse, rgba(45,27,18,0.22) 0%, transparent 72%)",
        }}
      />

      <svg
        viewBox="0 0 120 156"
        className="relative h-36 w-28"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor={product.liquidTop} />
            <stop offset="52%" stopColor={product.liquidMid} />
            <stop offset="100%" stopColor={product.liquidBottom} />
          </linearGradient>
          <linearGradient id={glassId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255,255,255,0.45)" />
            <stop offset="18%" stopColor="rgba(255,255,255,0.08)" />
            <stop offset="78%" stopColor="rgba(255,255,255,0.02)" />
            <stop offset="100%" stopColor="rgba(255,244,225,0.28)" />
          </linearGradient>
        </defs>

        {/* Nắp đen nhám + vòng cổ chai đặc trưng của 11PM.Cha */}
        <rect x="43" y="8" width="34" height="22" rx="5" fill="#171311" />
        <rect x="46" y="10" width="6" height="18" rx="2" fill="rgba(255,255,255,0.12)" />
        <rect x="41" y="29" width="38" height="6" rx="2.5" fill="#231d1a" />

        {/* Thân chai thủy tinh bo vai tròn chứa lớp trà đậm màu */}
        <path
          d="M 43 35 H 77 C 79 44 96 49 96 68 V 134 C 96 144 88 148 78 148 H 42 C 32 148 24 144 24 134 V 68 C 24 49 41 44 43 35 Z"
          fill={`url(#${gradId})`}
        />

        {/* Ánh phản chiếu thủy tinh dọc thân chai */}
        <path
          d="M 43 35 H 77 C 79 44 96 49 96 68 V 134 C 96 144 88 148 78 148 H 42 C 32 148 24 144 24 134 V 68 C 24 49 41 44 43 35 Z"
          fill={`url(#${glassId})`}
          stroke="rgba(255,250,242,0.45)"
          strokeWidth="1.2"
        />

        {/* Dải sáng bóng mỏng bên trái vai chai */}
        <path
          d="M 33 65 C 33 55 40 49 45 44"
          fill="none"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <line
          x1="32"
          y1="74"
          x2="32"
          y2="128"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Nhãn kem vát góc trên-phải đồng bộ thiết kế nhãn chai 3D */}
        <path
          d="M 38 72 H 74 L 82 80 V 132 H 38 Z"
          fill="#f8f1e4"
          stroke="rgba(45,27,18,0.08)"
          strokeWidth="0.8"
        />
        <text
          x="60"
          y="96"
          textAnchor="middle"
          fill="#2d1b12"
          fontSize="13.5"
          fontWeight="800"
          letterSpacing="-0.03em"
        >
          11PM
        </text>
        <text
          x="60"
          y="108"
          textAnchor="middle"
          fill="#8a6a53"
          fontSize="5.5"
          fontWeight="700"
          letterSpacing="0.14em"
        >
          {product.labelTag}
        </text>
        <line x1="45" y1="115" x2="75" y2="115" stroke="#2d1b12" strokeOpacity="0.14" strokeWidth="0.8" />
        <text
          x="60"
          y="124"
          textAnchor="middle"
          fill="#2d1b12"
          fillOpacity="0.55"
          fontSize="5.5"
          fontWeight="600"
        >
          {product.unitLabel}
        </text>
      </svg>
    </div>
  );
}
