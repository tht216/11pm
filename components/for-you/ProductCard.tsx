"use client";

import { useState } from "react";
import { BottleVisual } from "./BottleVisual";
import type { ProductItem } from "./products";

interface ProductCardProps {
  product: ProductItem;
  onAdd?: (product: ProductItem, quantity: number) => void;
}

export function ProductCard({ product, onAdd }: ProductCardProps) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const handleAdd = () => {
    onAdd?.(product, qty);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1100);
  };

  return (
    <article className="group relative pt-16">
      {/* Thân thẻ bo tròn mềm với phần ảnh sản phẩm nổi trồi lên khỏi cạnh trên giống mẫu */}
      <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] bg-[#f3ece0] pt-24 text-[#2d1b12] shadow-[0_14px_34px_rgba(45,27,18,0.08)] ring-1 ring-[#2d1b12]/6 transition-all duration-300 group-hover:-translate-y-1 group-hover:bg-[#fffdf8] group-hover:shadow-[0_20px_42px_rgba(45,27,18,0.13)]">
        {/* Cụm điều chỉnh số lượng (- / định lượng / +) lấy cảm hứng từ ảnh mẫu thứ 2 */}
        <div className="px-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#2d1b12]/55">
            <button
              type="button"
              onClick={() => setQty((n) => Math.max(1, n - 1))}
              aria-label={`Decrease quantity of ${product.name}`}
              className="flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-[#2d1b12]/60 transition hover:bg-[#2d1b12]/8 hover:text-[#2d1b12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
            >
              −
            </button>

            <span className="text-[12px] font-medium tracking-wide text-[#2d1b12]/55">
              {qty} {qty === 1 ? "bottle" : "bottles"} · {product.unitLabel}
            </span>

            <button
              type="button"
              onClick={() => setQty((n) => Math.min(9, n + 1))}
              aria-label={`Increase quantity of ${product.name}`}
              className="flex h-7 w-7 items-center justify-center rounded-full text-base font-bold text-[#2d1b12]/60 transition hover:bg-[#2d1b12]/8 hover:text-[#2d1b12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c97b3e]"
            >
              +
            </button>
          </div>

          <h3 className="mt-1 text-center text-[19px] font-extrabold tracking-tight text-[#2d1b12]">
            {product.name}
          </h3>
        </div>

        {/* Hàng đáy: giá gốc gạch ngang + giá hiện tại bên trái, tai giỏ hàng đen góc dưới-phải giống mẫu */}
        <div className="mt-6 flex items-end justify-between pl-5">
          <div className="pb-4">
            {product.originalPrice !== undefined && (
              <div className="text-xs font-bold text-[#2d1b12]/38 line-through">
                ${(product.originalPrice * qty).toFixed(2)}
              </div>
            )}
            <div className="text-xl font-black leading-tight tracking-tight text-[#1c120d]">
              ${(product.price * qty).toFixed(2)}
            </div>
          </div>

          {/* Nút giỏ hàng góc dưới-phải màu đen sẫm bo cong xéo đặc trưng cùng icon giỏ cam đất */}
          <button
            type="button"
            onClick={handleAdd}
            aria-label={`Add ${qty} ${product.name} to cart`}
            className="flex h-[58px] w-[72px] items-center justify-center rounded-tl-[26px] bg-[#1a110c] text-[#e0622d] transition-all duration-300 hover:bg-[#2e1c13] hover:text-[#f57c47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#e9c38a]"
          >
            {added ? (
              <span className="text-xs font-extrabold tracking-wide text-[#faf4ea]">+{qty}</span>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                <path d="M5.5 9.5h13l-1.3 8.2a2.2 2.2 0 0 1-2.17 1.8H8.97a2.2 2.2 0 0 1-2.17-1.8L5.5 9.5Z" />
                <path
                  d="M8.5 9.5 11 5.2M15.5 9.5 13 5.2"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M9.5 13v3M12 13v3M14.5 13v3"
                  stroke="#1a110c"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Hình sản phẩm đặt ngoài overflow-hidden để nổi hẳn lên trên cạnh trên của thẻ */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center">
        <BottleVisual product={product} />
      </div>
    </article>
  );
}
