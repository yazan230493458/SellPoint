import React from "react";
import { useTranslations } from "next-intl";
import BaseLink from "@/app/[locale]/components/ui/BaseLink";
import SellPointLogo from "@/app/[locale]/components/brand/SellPointLogo";

type SloganProps = {
 className?: string;
 text?: boolean;
};

const Slogan = ({ className, text }: SloganProps) => {
 const t = useTranslations("HomePage");
 return (
 <BaseLink
 href="/"
 aria-label={t("brand")}
 className={`flex min-w-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${className ?? ""}`}
 >
 <SellPointLogo className="size-9 shrink-0 sm:size-10" />
 {text ? (
 <span className="truncate text-base font-semibold tracking-tight text-ink sm:text-lg">
 {t("brand")}
 </span>
 ) : null}
 </BaseLink>
 );
};

export default Slogan;
