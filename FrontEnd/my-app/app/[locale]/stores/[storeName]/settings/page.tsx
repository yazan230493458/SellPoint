"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import Button from "../../../components/ui/Button";
import {
 StoreDashHeader,
 StoreLoading,
 StoreNotice,
 storeButtonClass,
 storeFieldClass,
} from "../../../components/main/store-dashboard/StoreDashUi";
import { apiRequest, ApiError, assetUrl } from "@/lib/api";
import { apiStoreToActive, storeDashboardHref, type ApiStore } from "@/lib/stores";
import { useStoreStore } from "@/store/store.store";
import PhoneNumberField from "../../../components/ui/PhoneNumberField";
import { isValidE164Phone, normalizePhoneToE164 } from "@/lib/phone";
import type { CountryCode } from "libphonenumber-js";
import { defaultIsoForStoredNumber } from "@/lib/phone";

const StoreSettingsPage = () => {
 const t = useTranslations("StoreDashboard");
 const router = useRouter();
 const currentStore = useStoreStore((state) => state.currentStore);
 const setCurrentStore = useStoreStore((state) => state.setCurrentStore);
 const [storeName, setStoreName] = useState("");
 const [description, setDescription] = useState("");
 const [selectedCountry, setSelectedCountry] = useState("");
 const [selectedCity, setSelectedCity] = useState("");
 const [mobileNumber, setMobileNumber] = useState("");
 const [supportEmail, setSupportEmail] = useState("");
 const [websiteUrl, setWebsiteUrl] = useState("");
 const [image, setImage] = useState("");
 const [isActive, setIsActive] = useState(true);
 const [error, setError] = useState("");
 const [saved, setSaved] = useState(false);
 const [phoneCountryIso, setPhoneCountryIso] = useState<CountryCode>("SA");

 const [syncedStoreId, setSyncedStoreId] = useState<number | null>(null);
 if (currentStore && syncedStoreId !== currentStore.id) {
 setSyncedStoreId(currentStore.id);
 setStoreName(currentStore.step1?.storeName ?? "");
 setDescription(currentStore.step1?.description ?? "");
 setSelectedCountry(currentStore.step1?.selectedCountry ?? "");
 setSelectedCity(currentStore.step1?.selectedCity ?? "");
 const loadedMobile = currentStore.step1?.mobileNumber ?? "";
 setMobileNumber(loadedMobile);
 setPhoneCountryIso(defaultIsoForStoredNumber(loadedMobile, currentStore.step1?.selectedCountry));
 setSupportEmail(currentStore.step2?.supportEmail ?? "");
 setWebsiteUrl(currentStore.step2?.websiteUrl ?? "");
 setImage(currentStore.step2?.image ?? "");
 setIsActive(currentStore.isActive !== false);
 }

 if (!currentStore) return <StoreLoading label={t("loading")} />;

 const save = () => {
 setError("");
 setSaved(false);
 const iso = phoneCountryIso || defaultIsoForStoredNumber(mobileNumber, selectedCountry);
 const e164 = normalizePhoneToE164(mobileNumber, iso) ?? mobileNumber.trim();
 if (!isValidE164Phone(e164)) {
 setError(t("invalidMobile"));
 return;
 }
 void apiRequest<{ store: ApiStore }>(`/api/stores/${currentStore.id}`, {
 method: "PATCH",
 body: {
 storeName: storeName.trim(),
 description: description.trim(),
 selectedCountry: selectedCountry.trim(),
 selectedCity: selectedCity.trim(),
 mobileNumber: e164,
 supportEmail: supportEmail.trim(),
 websiteUrl: websiteUrl.trim(),
 image,
 isActive,
 },
 })
 .then((result) => {
 setCurrentStore(apiStoreToActive(result.store));
 setSaved(true);
 const nextName = result.store.storeName.trim();
 if (nextName && nextName !== currentStore.step1?.storeName?.trim()) {
 router.replace(storeDashboardHref(nextName, "settings"));
 }
 })
 .catch((reason: unknown) => {
 setError(reason instanceof ApiError ? reason.message : t("saveError"));
 });
 };

 return (
 <>
 <StoreDashHeader title={t("settingsTitle")} description={t("settingsDescription")} />
 <div className="flex flex-wrap items-center justify-between gap-3 border border-line-accent bg-canvas p-5">
 <div>
 <p className="text-sm font-semibold text-ink">{t("visibilityTitle")}</p>
 <p className="text-xs text-subtle">{isActive ? t("visibilityPublic") : t("visibilityHidden")}</p>
 </div>
 <Button
 type="button"
 className={storeButtonClass}
 onClick={() => {
 setError("");
 void apiRequest<{ store: ApiStore }>(`/api/stores/${currentStore.id}`, {
 method: "PATCH",
 body: { isActive: !isActive },
 })
 .then((result) => {
 setCurrentStore(apiStoreToActive(result.store));
 setIsActive(result.store.isActive !== false);
 setSaved(true);
 })
 .catch((reason: unknown) => {
 setError(reason instanceof ApiError ? reason.message : t("saveError"));
 });
 }}
 >
 {isActive ? t("hideStore") : t("showStore")}
 </Button>
 </div>
 {error ? <StoreNotice title={t("saveError")} description={error} /> : null}
 {saved ? <StoreNotice title={t("savedTitle")} description={t("savedDescription")} /> : null}
 <form
 className="grid gap-6 border border-line-accent bg-surface/40 p-5 sm:p-6"
 onSubmit={(event) => {
 event.preventDefault();
 save();
 }}
 >
 <div className="border-b border-line-accent pb-2">
 <h2 className="text-sm font-bold uppercase tracking-wide text-subtle">{t("settingsSectionIdentity")}</h2>
 </div>
 <label className="flex flex-col gap-1.5 text-sm">
 {t("storeName")}
 <input className={storeFieldClass} value={storeName} onChange={(e) => setStoreName(e.target.value)} required minLength={2} />
 </label>
 <label className="flex flex-col gap-1.5 text-sm">
 {t("storeDescription")}
 <textarea className="min-h-28 border border-line-accent bg-canvas px-3 py-2 text-sm text-ink" value={description} onChange={(e) => setDescription(e.target.value)} required minLength={10} />
 </label>
 <div className="grid gap-4 sm:grid-cols-2">
 <label className="flex flex-col gap-1.5 text-sm">
 {t("storeCountry")}
 <input className={storeFieldClass} value={selectedCountry} onChange={(e) => setSelectedCountry(e.target.value)} required />
 </label>
 <label className="flex flex-col gap-1.5 text-sm">
 {t("storeCity")}
 <input className={storeFieldClass} value={selectedCity} onChange={(e) => setSelectedCity(e.target.value)} required />
 </label>
 </div>
 <PhoneNumberField
 label={t("mobileNumber")}
 value={mobileNumber}
 hintRegionName={selectedCountry}
 onCountryIsoChange={setPhoneCountryIso}
 onChange={setMobileNumber}
 />
 <div className="border-b border-line-accent pb-2 pt-2">
 <h2 className="text-sm font-bold uppercase tracking-wide text-subtle">{t("settingsSectionContact")}</h2>
 </div>
 <label className="flex flex-col gap-1.5 text-sm">
 {t("supportEmail")}
 <input className={storeFieldClass} dir="ltr" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
 </label>
 <label className="flex flex-col gap-1.5 text-sm">
 {t("websiteUrl")}
 <input className={storeFieldClass} dir="ltr" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} />
 </label>
 <label className="flex flex-col gap-1.5 text-sm">
 {t("storeLogo")}
 {image ? (
 // eslint-disable-next-line @next/next/no-img-element
 <img src={image.startsWith("data:") ? image : assetUrl(image)} alt="" className="size-20 border border-line-accent object-cover" />
 ) : null}
 <input
 type="file"
 accept="image/*"
 className={storeFieldClass}
 onChange={(event) => {
 const file = event.target.files?.[0];
 if (!file) return;
 const reader = new FileReader();
 reader.onload = () => {
 if (typeof reader.result === "string") setImage(reader.result);
 };
 reader.readAsDataURL(file);
 }}
 />
 </label>
 <Button type="submit" className={storeButtonClass}>{t("save")}</Button>
 </form>
 </>
 );
};

export default StoreSettingsPage;
