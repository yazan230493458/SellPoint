"use client";

import Image from "next/image";
import { SELLPOINT_LOGO_SRC } from "@/lib/brand";

type SellPointLogoProps = {
  className?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  sizes?: string;
};

/** Official SellPoint brand mark — preserves aspect ratio via object-contain. */
const SellPointLogo = ({
  className = "size-9 object-contain",
  width = 320,
  height = 320,
  priority = false,
  sizes = "(max-width: 640px) 36px, 44px",
}: SellPointLogoProps) => (
  <Image
    src={SELLPOINT_LOGO_SRC}
    alt=""
    width={width}
    height={height}
    className={className}
    sizes={sizes}
    priority={priority}
    draggable={false}
  />
);

export default SellPointLogo;