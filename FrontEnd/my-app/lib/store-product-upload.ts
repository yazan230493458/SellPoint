import { apiRequest } from "@/lib/api";

export const uploadStoreProductImage = async (storeId: number, file: File) => {
  const formData = new FormData();
  formData.append("productImage", file);
  const result = await apiRequest<{ imageUrl: string }>(
    `/api/upload-store-product-image/${storeId}`,
    { method: "POST", formData },
  );
  return result.imageUrl;
};

export const dataUrlToFile = async (dataUrl: string, fallbackName = "product.jpg") => {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const extension =
    blob.type === "image/png"
      ? ".png"
      : blob.type === "image/webp"
        ? ".webp"
        : ".jpg";
  const name = fallbackName.includes(".") ? fallbackName : `${fallbackName}${extension}`;
  return new File([blob], name, { type: blob.type || "image/jpeg" });
};

export const resolveProductImageUrlForApi = async (
  storeId: number,
  imageUrl: string,
  imageFile: File | null,
) => {
  if (imageFile) {
    return uploadStoreProductImage(storeId, imageFile);
  }
  const trimmed = imageUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("data:")) {
    const file = await dataUrlToFile(trimmed);
    return uploadStoreProductImage(storeId, file);
  }
  if (trimmed.startsWith("/uploads/")) {
    return trimmed;
  }
  return "";
};