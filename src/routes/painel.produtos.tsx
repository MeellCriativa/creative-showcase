import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  ImagePlus,
  Link2,
  Loader2,
  MoreHorizontal,
  Palette,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { ImageUploader } from "@/components/ImageUploader";
import { useAuth } from "@/hooks/useAuth";
import { useCategories, useMyCatalog, useProducts } from "@/hooks/useCatalog";
import { useMetaConnection, useMetaMappings } from "@/hooks/useMetaCatalog";
import { useI18n } from "@/i18n";
import {
  normalizeVariationGroups,
  type PriceOption,
  type Product,
  type VariationGroup,
} from "@/lib/catalog";
import { writeToClipboard } from "@/lib/clipboard";
import { formatMoney, getCurrencySymbol, resolveStoreCurrency } from "@/lib/currency";
import { normalizeDecimalInput, parseDecimalInput } from "@/lib/decimalInput";
import { isValidExternalUrl } from "@/lib/checkoutConfig";
import { selectProductCover } from "@/lib/productImages";
import { IMAGE_WIDTHS, imageFallback, optimizedImageUrl } from "@/lib/imageUrls";
import { AGENDA_CREATOR_PRODUCT_ID, buildProductCheckoutUrl } from "@/lib/productLinks";
import { SITE_URL } from "@/lib/site";
import { saveProductInventorySettings, type ProductInventory } from "@/lib/inventory";
import { formatFileSize, removeDigitalFile, uploadDigitalFile } from "@/lib/digitalDelivery";
import { CheckoutDesignEditor } from "@/components/CheckoutDesignEditor";
import { ProductVideoEditor, type ProductVideoDraft } from "@/components/ProductVideoEditor";
import {
  removeProductVideoAssetsIfUnused,
  uploadProductVideoAssets,
  productVideoPosterUrl,
} from "@/lib/productVideoStorage";
import { EmptyCatalog } from "./painel.categorias";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/painel/produtos")({
  component: ProdutosPage,
});

type Draft = {
  id?: string;
  name: string;
  description: string;
  price: string;
  sale_price: string;
  coupon_active: boolean;
  coupon_code: string;
  coupon_discount_percent: string;
  coupon_price_option_id: string;
  price_options: PriceOption[];
  checkout_link_overrides: Record<string, string>;
  category_id: string;
  images: string[];
  video: ProductVideoDraft | null;
  original_video_path: string | null;
  original_video_poster_path: string | null;
  variations: VariationGroup[];
  available: boolean;
  is_new: boolean;
  is_bestseller: boolean;
  product_type: "fisico" | "digital";
  digital_file_path: string | null;
  digital_file_name: string | null;
  digital_file_mime: string | null;
  digital_file_size: number | null;
  digital_file_checksum: string | null;
  digital_instructions: string;
  digital_link_ttl_minutes: string;
  digital_max_downloads: string;
  digital_delivery_mode: "file" | "link";
  digital_external_url: string;
  additional_info: string;
  weight_grams: string;
  length_cm: string;
  width_cm: string;
  height_cm: string;
  manage_stock: boolean;
  quantity_on_hand: string;
  minimum_quantity: string;
  show_quantity: boolean;
  ready_for_delivery: boolean;
  allow_oversell: boolean;
  affiliate_enabled: boolean;
  affiliate_commission_percent: string;
};

type ProductCouponDraft = {
  code: string;
  percent: string;
  priceOptionId: string;
  hidden: boolean;
  phoneNumbers: string[];
};

type ProductCouponRow = {
  id: string;
  code: string;
  discount_percent: number;
  price_option_id: string | null;
  active: boolean;
  hidden: boolean;
};

function normalizeCouponPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
    ? digits.slice(2)
    : digits;
}

const emptyDraft: Draft = {
  name: "",
  description: "",
  price: "",
  sale_price: "",
  coupon_active: false,
  coupon_code: "",
  coupon_discount_percent: "",
  coupon_price_option_id: "",
  price_options: [],
  checkout_link_overrides: {},
  category_id: "",
  images: [],
  video: null,
  original_video_path: null,
  original_video_poster_path: null,
  variations: [],
  available: true,
  is_new: false,
  is_bestseller: false,
  product_type: "fisico",
  digital_file_path: null,
  digital_file_name: null,
  digital_file_mime: null,
  digital_file_size: null,
  digital_file_checksum: null,
  digital_instructions: "",
  digital_link_ttl_minutes: "1440",
  digital_max_downloads: "5",
  digital_delivery_mode: "file",
  digital_external_url: "",
  additional_info: "",
  weight_grams: "",
  length_cm: "",
  width_cm: "",
  height_cm: "",
  manage_stock: false,
  quantity_on_hand: "0",
  minimum_quantity: "0",
  show_quantity: false,
  ready_for_delivery: false,
  allow_oversell: false,
  affiliate_enabled: false,
  affiliate_commission_percent: "10",
};

type ProductAvailabilityFilter = "all" | "available" | "unavailable";
type ProductSortOrder = "position" | "name" | "price-ascending" | "price-descending";

function productStartingPrice(product: Product): number {
  const options = product.price_options ?? [];
  if (options.length > 0) return Math.min(...options.map((option) => Number(option.price) || 0));
  const salePrice = Number(product.sale_price);
  return (salePrice > 0 ? salePrice : Number(product.price)) || 0;
}

function productSaleLink(product: Product, catalogSlug: string, priceOptionId?: string): string {
  const key = priceOptionId ? `value:${priceOptionId}` : "product";
  const directCheckout =
    catalogSlug === "meell-criativa" &&
    product.id === AGENDA_CREATOR_PRODUCT_ID &&
    Boolean(priceOptionId);
  return (
    product.checkout_link_overrides?.[key] ??
    buildProductCheckoutUrl(SITE_URL, catalogSlug, product.id, priceOptionId, directCheckout)
  );
}

function ProdutosPage() {
  const { t, tp } = useI18n();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: catalog } = useMyCatalog(user?.id);
  const { data: products, isLoading } = useProducts(catalog?.id);
  const { data: categories } = useCategories(catalog?.id);
  const { data: inventoryRows } = useQuery<ProductInventory[]>({
    queryKey: ["product-inventory", catalog?.id],
    enabled: !!catalog?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_inventory")
        .select("*")
        .eq("catalog_id", catalog!.id)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ProductInventory[];
    },
  });
  const { data: metaConn } = useMetaConnection(catalog?.id);
  const { data: metaMappings } = useMetaMappings(catalog?.id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [checkoutProduct, setCheckoutProduct] = useState<Product | null>(null);
  const [detailsProduct, setDetailsProduct] = useState<Product | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<ProductAvailabilityFilter>("all");
  const [sortOrder, setSortOrder] = useState<ProductSortOrder>("position");
  const affiliateSchemaAvailable = !!catalog && Object.hasOwn(catalog, "affiliates_enabled");
  const couponSchemaAvailable = !!catalog && Object.hasOwn(catalog, "product_coupons_enabled");

  const currency = resolveStoreCurrency(catalog?.currency);
  const money = (value: number) => formatMoney(value, currency);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["products", catalog?.id] });
    void queryClient.invalidateQueries({ queryKey: ["product-inventory", catalog?.id] });
  };

  async function copySaleLink(product: Product, priceOptionId?: string) {
    const ok = await writeToClipboard(productSaleLink(product, catalog!.slug, priceOptionId));
    if (ok) toast.success(t("products.overview.linkCopied"));
    else toast.error(t("panel.dashboard.copyError"));
  }

  const metaConnected =
    metaConn?.sync_status === "connected" || metaConn?.sync_status === "syncing";
  const mappingsByProduct = new Map((metaMappings ?? []).map((m) => [m.product_id, m.sync_state]));
  const inventoryByProduct = new Map((inventoryRows ?? []).map((row) => [row.product_id, row]));
  const visibleProducts = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
    const filtered = (products ?? []).filter((product) => {
      if (
        normalizedSearch &&
        !`${product.name} ${product.description ?? ""}`
          .toLocaleLowerCase()
          .includes(normalizedSearch)
      ) {
        return false;
      }
      if (categoryFilter !== "all" && product.category_id !== categoryFilter) return false;
      if (availabilityFilter === "available" && !product.available) return false;
      if (availabilityFilter === "unavailable" && product.available) return false;
      return true;
    });
    if (sortOrder === "name") {
      return filtered.sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortOrder === "price-ascending") {
      return filtered.sort((a, b) => productStartingPrice(a) - productStartingPrice(b));
    }
    if (sortOrder === "price-descending") {
      return filtered.sort((a, b) => productStartingPrice(b) - productStartingPrice(a));
    }
    return filtered.sort((a, b) => a.position - b.position);
  }, [products, searchQuery, categoryFilter, availabilityFilter, sortOrder]);

  if (!catalog || !user) return <EmptyCatalog />;

  async function remove(product: Product) {
    if (!window.confirm(t("products.actions.deleteConfirm", { name: product.name }))) return;
    const { data: existing } = await supabase
      .from("products")
      .select("video_path, video_poster_path")
      .eq("id", product.id)
      .maybeSingle();
    const { data: deleted, error } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id)
      .select("id")
      .maybeSingle();
    if (error && String(error.message).includes("VC_STOCK_HAS_ACTIVE_RESERVATIONS")) {
      toast.error(t("products.inventory.deleteHasReservations"));
    } else if (error || !deleted) toast.error(t("products.errors.deleteFailed"));
    else {
      void removeProductVideoAssetsIfUnused(existing?.video_path, existing?.video_poster_path);
      void refresh();
    }
  }

  async function move(list: Product[], index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    const a = list[index]!;
    const b = list[target]!;
    await Promise.all([
      supabase.from("products").update({ position: target }).eq("id", a.id),
      supabase.from("products").update({ position: index }).eq("id", b.id),
    ]);
    void refresh();
  }

  function edit(product: Product) {
    setDraft({
      id: product.id,
      name: product.name,
      description: product.description ?? "",
      price: String(product.price),
      sale_price: product.sale_price != null ? String(product.sale_price) : "",
      coupon_active: product.coupon_active ?? false,
      coupon_code: product.coupon_code ?? "",
      coupon_discount_percent:
        product.coupon_discount_percent != null ? String(product.coupon_discount_percent) : "",
      coupon_price_option_id: product.coupon_price_option_id ?? "",
      price_options: (product.price_options ?? []).map((option) => ({
        ...option,
        id: option.id || crypto.randomUUID(),
      })),
      checkout_link_overrides: product.checkout_link_overrides ?? {},
      affiliate_enabled: product.affiliate_enabled ?? false,
      affiliate_commission_percent:
        product.affiliate_commission_percent != null
          ? String(product.affiliate_commission_percent)
          : "10",
      category_id: product.category_id ?? "",
      images: product.images ?? [],
      video: product.video_path
        ? {
            path: product.video_path,
            posterPath: product.video_poster_path ?? null,
            sizeBytes: product.video_size_bytes ?? null,
            checksum: product.video_checksum ?? null,
            position: product.video_position ?? product.images?.length ?? 0,
          }
        : null,
      original_video_path: product.video_path ?? null,
      original_video_poster_path: product.video_poster_path ?? null,
      variations: normalizeVariationGroups(product.variations ?? []),
      available: product.available,
      is_new: product.is_new,
      is_bestseller: product.is_bestseller,
      product_type: product.product_type === "digital" ? "digital" : "fisico",
      digital_file_path: product.digital_file_path ?? null,
      digital_file_name: product.digital_file_name ?? null,
      digital_file_mime: product.digital_file_mime ?? null,
      digital_file_size: product.digital_file_size ?? null,
      digital_file_checksum: product.digital_file_checksum ?? null,
      digital_instructions: product.digital_instructions ?? "",
      digital_link_ttl_minutes: String(product.digital_link_ttl_minutes ?? 1440),
      digital_max_downloads: String(product.digital_max_downloads ?? 5),
      digital_delivery_mode: product.digital_delivery_mode === "link" ? "link" : "file",
      digital_external_url: product.digital_external_url ?? "",
      additional_info: product.additional_info ?? "",
      weight_grams: product.weight_grams != null ? String(product.weight_grams) : "",
      length_cm: product.length_cm != null ? String(product.length_cm) : "",
      width_cm: product.width_cm != null ? String(product.width_cm) : "",
      height_cm: product.height_cm != null ? String(product.height_cm) : "",
      manage_stock: inventoryByProduct.get(product.id)?.manage_stock ?? false,
      quantity_on_hand: String(inventoryByProduct.get(product.id)?.quantity_on_hand ?? 0),
      minimum_quantity: String(inventoryByProduct.get(product.id)?.minimum_quantity ?? 0),
      show_quantity: inventoryByProduct.get(product.id)?.show_quantity ?? false,
      ready_for_delivery: inventoryByProduct.get(product.id)?.ready_for_delivery ?? false,
      allow_oversell: inventoryByProduct.get(product.id)?.allow_oversell ?? false,
    });
  }

  return (
    <div className="px-5 pb-10 pt-10">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-foreground">{t("products.title")}</h1>
          <p className="text-sm text-muted-foreground">
            {tp("products.count", products?.length ?? 0)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            to="/painel/estoque"
            className="grid size-11 place-items-center rounded-2xl border border-border text-primary"
            aria-label={t("panel.nav.inventory")}
            title={t("panel.nav.inventory")}
          >
            <PackageCheck className="size-5" />
          </Link>
          <button
            onClick={() => setDraft({ ...emptyDraft })}
            className="flex items-center gap-1.5 rounded-2xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="size-4" /> {t("panel.nav.createProduct")}
          </button>
        </div>
      </header>

      <section className="mt-5 space-y-3" aria-label={t("products.filters.title")}>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t("products.filters.search")}
            aria-label={t("products.filters.search")}
            className="input-base pl-10"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label={t("products.filters.category")}
            className="input-base min-w-0 text-xs"
          >
            <option value="all">{t("products.filters.allCategories")}</option>
            {(categories ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <select
            value={availabilityFilter}
            onChange={(event) =>
              setAvailabilityFilter(event.target.value as ProductAvailabilityFilter)
            }
            aria-label={t("products.filters.status")}
            className="input-base min-w-0 text-xs"
          >
            <option value="all">{t("products.filters.allStatuses")}</option>
            <option value="available">{t("products.overview.active")}</option>
            <option value="unavailable">{t("products.overview.paused")}</option>
          </select>
          <select
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value as ProductSortOrder)}
            aria-label={t("products.filters.sort")}
            className="input-base col-span-2 min-w-0 text-xs"
          >
            <option value="position">{t("products.filters.storefrontOrder")}</option>
            <option value="name">{t("products.filters.name")}</option>
            <option value="price-ascending">{t("products.filters.priceLow")}</option>
            <option value="price-descending">{t("products.filters.priceHigh")}</option>
          </select>
        </div>
      </section>

      <div className="mt-4">
        {isLoading && <Loader2 className="mx-auto size-5 animate-spin text-primary" />}
        {!isLoading && products?.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {t("products.empty", { action: t("panel.nav.createProduct") })}
          </p>
        )}
        {!isLoading && (products?.length ?? 0) > 0 && visibleProducts.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">{t("products.filters.noResults")}</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setCategoryFilter("all");
                setAvailabilityFilter("all");
                setSortOrder("position");
              }}
              className="mt-3 text-sm font-semibold text-primary underline underline-offset-4"
            >
              {t("products.filters.clear")}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 min-[440px]:grid-cols-2">
          {visibleProducts.map((product) => {
            const storeIndex = (products ?? []).findIndex((item) => item.id === product.id);
            const syncState = mappingsByProduct.get(product.id);
            const syncTitle =
              syncState === "synced"
                ? t("products.sync.synced")
                : syncState === "error"
                  ? t("products.sync.error")
                  : syncState === "deleted"
                    ? t("products.sync.deleted")
                    : t("products.sync.pending");
            const videoPoster = product.video_poster_path
              ? productVideoPosterUrl(product.video_poster_path)
              : null;
            const coverImage = product.images?.[0] || videoPoster;
            const options = product.price_options ?? [];
            const priceRange =
              options.length > 1
                ? `${money(Math.min(...options.map((option) => option.price)))} – ${money(Math.max(...options.map((option) => option.price)))}`
                : options.length === 1
                  ? money(options[0]!.price)
                  : null;
            const price = productStartingPrice(product);
            const category = categories?.find((item) => item.id === product.category_id);
            const reorderEnabled =
              sortOrder === "position" &&
              categoryFilter === "all" &&
              availabilityFilter === "all" &&
              !searchQuery.trim();
            const saleLink = productSaleLink(product, catalog.slug);

            return (
              <article
                key={product.id}
                className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => setDetailsProduct(product)}
                  className="block w-full min-w-0 text-left"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-muted/50">
                    {coverImage ? (
                      <img
                        src={optimizedImageUrl(coverImage, IMAGE_WIDTHS.card) ?? coverImage}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        onError={imageFallback(coverImage)}
                        className="size-full object-contain"
                      />
                    ) : (
                      <div className="grid size-full place-items-center text-primary/70">
                        <ImagePlus className="size-9" />
                      </div>
                    )}
                    <span
                      className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-[10px] font-bold shadow-sm ${
                        product.available
                          ? "bg-emerald-100/95 text-emerald-800 dark:bg-emerald-900/90 dark:text-emerald-100"
                          : "bg-muted/95 text-muted-foreground"
                      }`}
                    >
                      {t(
                        product.available ? "products.overview.active" : "products.overview.paused",
                      )}
                    </span>
                    {metaConnected && (
                      <span
                        className={`absolute right-2 top-2 size-2.5 rounded-full ring-2 ring-white ${
                          syncState === "synced"
                            ? "bg-emerald-500"
                            : syncState === "error"
                              ? "bg-red-500"
                              : syncState === "deleted"
                                ? "bg-orange-400"
                                : "bg-slate-400"
                        }`}
                        title={syncTitle}
                      />
                    )}
                  </div>
                  <div className="min-w-0 p-3">
                    <h2 className="line-clamp-1 text-sm font-bold text-foreground">
                      {product.name}
                    </h2>
                    <p className="mt-1 line-clamp-2 min-h-8 text-xs leading-relaxed text-muted-foreground">
                      {product.description || t("products.overview.noDescription")}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
                        {t(
                          product.product_type === "digital"
                            ? "products.editor.digital"
                            : "products.editor.physical",
                        )}
                      </span>
                      {category && (
                        <span className="max-w-full truncate rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {category.name}
                        </span>
                      )}
                      {product.coupon_active && product.coupon_code && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-200">
                          {product.coupon_discount_percent}% OFF
                        </span>
                      )}
                      {product.affiliate_enabled &&
                        (product.affiliate_commission_percent ?? 0) > 0 && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                            {t("affiliates.commission", {
                              percent: product.affiliate_commission_percent,
                            })}
                          </span>
                        )}
                    </div>
                    <div className="mt-3 min-w-0">
                      {priceRange ? (
                        <p className="truncate text-lg font-extrabold tracking-tight text-primary">
                          {priceRange}
                        </p>
                      ) : product.sale_price != null && product.sale_price > 0 ? (
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="text-xs text-muted-foreground line-through">
                            {money(Number(product.price))}
                          </span>
                          <span className="text-lg font-extrabold tracking-tight text-primary">
                            {money(Number(product.sale_price))}
                          </span>
                        </div>
                      ) : (
                        <p className="text-lg font-extrabold tracking-tight text-primary">
                          {money(price)}
                        </p>
                      )}
                    </div>
                  </div>
                </button>

                <div className="mt-auto space-y-2 px-3 pb-3">
                  <button
                    type="button"
                    onClick={() => edit(product)}
                    className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-primary-foreground shadow-sm transition hover:opacity-90"
                  >
                    <Pencil className="size-3.5" />
                    {t("products.overview.editProduct")}
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-accent"
                      >
                        <MoreHorizontal className="size-4" />
                        {t("products.actions.more")}
                        <ChevronDown className="size-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <DropdownMenuItem onSelect={() => setDetailsProduct(product)}>
                        <Eye />
                        {t("products.actions.details")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => window.open(saleLink, "_blank", "noopener,noreferrer")}
                      >
                        <ExternalLink />
                        {t("products.actions.viewInStore")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void copySaleLink(product)}>
                        <Copy />
                        {t("products.actions.copySaleLink")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setCheckoutProduct(product)}>
                        <Palette />
                        {t("products.editor.customizeCheckout")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={!reorderEnabled || storeIndex <= 0}
                        onSelect={() => void move(products ?? [], storeIndex, -1)}
                      >
                        <ArrowUp />
                        {t("products.actions.moveUp")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={!reorderEnabled || storeIndex >= (products?.length ?? 0) - 1}
                        onSelect={() => void move(products ?? [], storeIndex, 1)}
                      >
                        <ArrowDown />
                        {t("products.actions.moveDown")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onSelect={() => void remove(product)}
                      >
                        <Trash2 />
                        {t("products.actions.delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {draft && (
        <ProductEditor
          draft={draft}
          setDraft={setDraft}
          userId={user.id}
          catalogId={catalog.id}
          catalogSlug={catalog.slug}
          currency={currency}
          categories={categories ?? []}
          affiliateSchemaAvailable={affiliateSchemaAvailable}
          couponSchemaAvailable={couponSchemaAvailable}
          inventoryConfigured={!!draft.id && inventoryByProduct.has(draft.id)}
          nextPosition={products?.length ?? 0}
          onSaved={() => {
            setDraft(null);
            void refresh();
          }}
        />
      )}

      {checkoutProduct && (
        <CheckoutDesignEditor
          product={checkoutProduct}
          catalogId={catalog.id}
          storeName={catalog.store_name}
          currency={currency}
          onClose={() => {
            setCheckoutProduct(null);
            void refresh();
          }}
        />
      )}

      {detailsProduct && (
        <ProductOverviewSheet
          product={detailsProduct}
          catalogSlug={catalog.slug}
          categoryName={
            categories?.find((category) => category.id === detailsProduct.category_id)?.name ??
            t("products.overview.uncategorized")
          }
          currency={currency}
          onClose={() => setDetailsProduct(null)}
          onEdit={() => {
            const current = detailsProduct;
            setDetailsProduct(null);
            edit(current);
          }}
          onCustomizeCheckout={() => {
            setCheckoutProduct(detailsProduct);
            setDetailsProduct(null);
          }}
          onCopyLink={copySaleLink}
        />
      )}
    </div>
  );
}

function ProductOverviewSheet({
  product,
  catalogSlug,
  categoryName,
  currency,
  onClose,
  onEdit,
  onCustomizeCheckout,
  onCopyLink,
}: {
  product: Product;
  catalogSlug: string;
  categoryName: string;
  currency: string;
  onClose: () => void;
  onEdit: () => void;
  onCustomizeCheckout: () => void;
  onCopyLink: (product: Product, priceOptionId?: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const options = product.price_options ?? [];
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);
  const videoPoster = product.video_poster_path
    ? productVideoPosterUrl(product.video_poster_path)
    : null;
  const cover = product.images?.[0] || videoPoster;
  const mainLink = productSaleLink(product, catalogSlug);
  const digitalDelivery =
    product.digital_delivery_mode === "link"
      ? t("products.digital.modeLink")
      : product.digital_file_name || t("products.digital.fileTitle");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("products.overview.title")}
      className="fixed inset-0 z-[80] flex items-end justify-center bg-foreground/40 p-2 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <section
        className="flex max-h-[92dvh] w-full max-w-[30rem] flex-col overflow-hidden rounded-t-3xl bg-background shadow-2xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="truncate text-lg font-bold text-foreground">
            {t("products.overview.title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-border text-muted-foreground hover:bg-accent"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="flex items-center gap-3">
            <div className="size-20 shrink-0 overflow-hidden rounded-2xl bg-muted">
              {cover ? (
                <img
                  src={optimizedImageUrl(cover, IMAGE_WIDTHS.thumb) ?? cover}
                  alt={product.name}
                  onError={imageFallback(cover)}
                  className="size-full object-contain"
                />
              ) : (
                <div className="grid size-full place-items-center text-primary">
                  <ImagePlus className="size-7" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="line-clamp-2 font-bold text-foreground">{product.name}</h3>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    product.available
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {t(product.available ? "products.overview.active" : "products.overview.paused")}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  product.product_type === "digital"
                    ? "products.editor.digital"
                    : "products.editor.physical",
                )}
                {" · "}
                {categoryName}
              </p>
              <p className="mt-2 text-lg font-extrabold text-primary">
                {options.length > 1
                  ? `${formatMoney(Math.min(...options.map((option) => option.price)), currency)} – ${formatMoney(Math.max(...options.map((option) => option.price)), currency)}`
                  : formatMoney(
                      options.length === 1 ? options[0]!.price : productStartingPrice(product),
                      currency,
                    )}
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">
                {t("products.overview.mainLink")}
              </p>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                {t("products.overview.saleLink")}
              </span>
            </div>
            <p className="mt-2 truncate rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
              {mainLink}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void onCopyLink(product)}
                className="flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-accent"
              >
                <Copy className="size-4" />
                {t("products.overview.copyLink")}
              </button>
              <a
                href={mainLink}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-accent"
              >
                <ExternalLink className="size-4" />
                {t("products.overview.openLink")}
              </a>
            </div>
          </section>

          {options.length > 0 && (
            <section className="rounded-2xl border border-border bg-card p-4">
              <h3 className="text-sm font-semibold text-foreground">
                {t("products.overview.options")}
              </h3>
              <div className="mt-3 space-y-2">
                {options.map((option) => {
                  return (
                    <div
                      key={option.id}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {option.label}
                        </p>
                        <p className="text-xs font-semibold text-primary">
                          {formatMoney(Number(option.price), currency)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onCopyLink(product, option.id)}
                        aria-label={t("products.overview.copyOptionLink", {
                          option: option.label,
                        })}
                        className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground hover:text-primary"
                      >
                        <Copy className="size-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-border bg-card p-4">
            <h3 className="text-sm font-semibold text-foreground">
              {t("products.overview.productDetails")}
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-muted-foreground">{t("products.overview.type")}</p>
                <p className="mt-1 font-semibold text-foreground">
                  {t(
                    product.product_type === "digital"
                      ? "products.editor.digital"
                      : "products.editor.physical",
                  )}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">{t("products.overview.category")}</p>
                <p className="mt-1 truncate font-semibold text-foreground">{categoryName}</p>
              </div>
              <div>
                <p className="text-muted-foreground">{t("products.overview.media")}</p>
                <p className="mt-1 font-semibold text-foreground">
                  {t("products.overview.photosCount", {
                    count: (product.images?.length ?? 0) + (product.video_path ? 1 : 0),
                  })}
                  {product.video_path && ` · ${t("products.overview.videoIncluded")}`}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">{t("products.overview.delivery")}</p>
                <p className="mt-1 truncate font-semibold text-foreground">
                  {product.product_type === "digital"
                    ? digitalDelivery
                    : t("products.editor.physical")}
                </p>
              </div>
            </div>
            {product.description && (
              <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                {product.description}
              </p>
            )}
          </section>
        </div>

        <footer className="grid grid-cols-2 gap-2 border-t border-border bg-background p-4">
          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground"
          >
            <Pencil className="size-4" />
            {t("products.overview.editProduct")}
          </button>
          <button
            type="button"
            onClick={onCustomizeCheckout}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-foreground"
          >
            <Palette className="size-4" />
            {t("products.overview.customizeCheckout")}
          </button>
        </footer>
      </section>
    </div>
  );
}

function ProductEditor({
  draft,
  setDraft,
  userId,
  catalogId,
  catalogSlug,
  currency,
  categories,
  affiliateSchemaAvailable,
  couponSchemaAvailable,
  nextPosition,
  inventoryConfigured,
  onSaved,
}: {
  draft: Draft;
  setDraft: (d: Draft | null) => void;
  userId: string;
  catalogId: string;
  catalogSlug: string;
  currency: string;
  categories: { id: string; name: string }[];
  affiliateSchemaAvailable: boolean;
  couponSchemaAvailable: boolean;
  nextPosition: number;
  inventoryConfigured: boolean;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { t } = useI18n();
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft({ ...draft, [key]: value });
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [checkoutLinksDirty, setCheckoutLinksDirty] = useState(false);
  const checkoutLinkInputs = useRef<Record<string, HTMLInputElement | null>>({});
  /** Texto bruto dos valores das opções: preserva a vírgula enquanto o usuário digita. */
  const [priceOptionInputs, setPriceOptionInputs] = useState<Record<string, string>>({});
  const [pendingCoupons, setPendingCoupons] = useState<ProductCouponDraft[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponPercent, setCouponPercent] = useState("");
  const [couponPriceOptionId, setCouponPriceOptionId] = useState("");
  const [couponHidden, setCouponHidden] = useState(false);
  const [couponPhoneInput, setCouponPhoneInput] = useState("");
  const [couponSaving, setCouponSaving] = useState(false);
  const queryClient = useQueryClient();
  const productCouponsQuery = useQuery({
    queryKey: ["product-coupons", catalogId, draft.id ?? "new"],
    enabled: couponSchemaAvailable && Boolean(draft.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_coupons")
        .select("id,code,discount_percent,price_option_id,active,hidden")
        .eq("catalog_id", catalogId)
        .eq("product_id", draft.id!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ProductCouponRow[];
    },
  });

  useEffect(() => {
    setCheckoutLinksDirty(false);
  }, [draft.id, catalogSlug]);

  /** Link direto do produto (ou de uma opção de valor), já salvo no catálogo. */
  const checkoutLink = (priceOptionId?: string) =>
    draft.id
      ? buildProductCheckoutUrl(
          SITE_URL,
          catalogSlug,
          draft.id,
          priceOptionId,
          catalogSlug === "meell-criativa" &&
            draft.id === AGENDA_CREATOR_PRODUCT_ID &&
            !!priceOptionId,
        )
      : "";

  const editableCheckoutLink = (key: string, priceOptionId?: string) =>
    draft.checkout_link_overrides[key] ?? checkoutLink(priceOptionId);

  const updateCheckoutLink = (key: string, value: string) => {
    const overrides = { ...draft.checkout_link_overrides };
    if (value.trim()) overrides[key] = value;
    else delete overrides[key];
    setDraft({ ...draft, checkout_link_overrides: overrides });
    setCheckoutLinksDirty(true);
  };

  const focusCheckoutLink = (key: string) => {
    const input = checkoutLinkInputs.current[key];
    input?.focus();
    input?.select();
  };

  async function copyCheckoutLink(url: string, key: string) {
    if (!url) return;
    const ok = await writeToClipboard(url);
    if (!ok) {
      toast.error(t("panel.dashboard.copyError"));
      return;
    }
    setCopiedLink(key);
    toast.success(t("common.copied"));
    window.setTimeout(() => setCopiedLink((current) => (current === key ? null : current)), 2000);
  }

  async function handleDigitalFile(file: File | undefined) {
    if (!file) return;
    setUploadingFile(true);
    try {
      const meta = await uploadDigitalFile({
        file,
        userId,
        catalogId,
        productId: draft.id ?? null,
      });
      if (draft.digital_file_path && draft.digital_file_path !== meta.path) {
        await removeDigitalFile(draft.digital_file_path);
      }
      setDraft({
        ...draft,
        digital_file_path: meta.path,
        digital_file_name: meta.name,
        digital_file_mime: meta.mime,
        digital_file_size: meta.size,
        digital_file_checksum: meta.checksum,
      });
      toast.success(t("products.digital.fileUploaded"));
    } catch {
      toast.error(t("products.digital.fileUploadFailed"));
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function clearDigitalFile() {
    await removeDigitalFile(draft.digital_file_path);
    setDraft({
      ...draft,
      digital_file_path: null,
      digital_file_name: null,
      digital_file_mime: null,
      digital_file_size: null,
      digital_file_checksum: null,
    });
  }

  function updateVariation(index: number, patch: Partial<VariationGroup>) {
    const next = draft.variations.map((v, i) => (i === index ? { ...v, ...patch } : v));
    set("variations", next);
  }

  async function addProductCoupon() {
    if (saving || couponSaving) return;
    const code = couponCode.trim().toUpperCase();
    const percent = Number(couponPercent);
    const priceOptionId = couponPriceOptionId || "";
    const phoneEntries = couponPhoneInput
      .split(/[,\n;]+/)
      .map((phone) => phone.trim())
      .filter(Boolean);
    const phoneNumbers = [...new Set(phoneEntries.map(normalizeCouponPhone))];
    const hasInvalidPhone = phoneNumbers.some((phone) => phone.length < 8 || phone.length > 15);
    const validOption =
      !priceOptionId || draft.price_options.some((option) => option.id === priceOptionId);

    if (
      !/^[A-Z0-9_-]{3,32}$/.test(code) ||
      !Number.isInteger(percent) ||
      percent < 1 ||
      percent > 90 ||
      !validOption ||
      (couponHidden && (!phoneNumbers.length || hasInvalidPhone))
    ) {
      toast.error(
        couponHidden && (!phoneNumbers.length || hasInvalidPhone)
          ? t("panel.coupons.phoneInvalid")
          : t("panel.coupons.invalid"),
      );
      return;
    }

    const duplicate =
      productCouponsQuery.data?.some((coupon) => coupon.code.toUpperCase() === code) ||
      pendingCoupons.some((coupon) => coupon.code.toUpperCase() === code);
    if (duplicate) {
      toast.error(t("panel.coupons.duplicateProductCode"));
      return;
    }

    const coupon: ProductCouponDraft = {
      code,
      percent: String(percent),
      priceOptionId,
      hidden: couponHidden,
      phoneNumbers: couponHidden ? phoneNumbers : [],
    };

    if (!draft.id) {
      setPendingCoupons((current) => [...current, coupon]);
      toast.success(t("panel.coupons.queuedForProduct"));
    } else {
      setCouponSaving(true);
      try {
        const { error } = await supabase.rpc("save_product_coupon", {
          p_catalog_id: catalogId,
          p_product_id: draft.id,
          p_code: coupon.code,
          p_discount_percent: Number(coupon.percent),
          p_coupon_id: null,
          p_price_option_id: coupon.priceOptionId || null,
          p_active: true,
          p_hidden: coupon.hidden,
          p_customer_phones: coupon.phoneNumbers,
        });
        if (error) throw error;
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["product-coupons", catalogId] }),
          queryClient.invalidateQueries({ queryKey: ["products", catalogId] }),
          queryClient.invalidateQueries({ queryKey: ["public-catalog"] }),
        ]);
        toast.success(t("panel.coupons.saved"));
      } catch (error) {
        console.error("[produtos] falha ao criar cupom:", error);
        toast.error(t("panel.coupons.saveError"));
        return;
      } finally {
        setCouponSaving(false);
      }
    }

    setCouponCode("");
    setCouponPercent("");
    setCouponPriceOptionId("");
    setCouponHidden(false);
    setCouponPhoneInput("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const isPhysical = draft.product_type !== "digital";
    if (isPhysical) {
      const dims = {
        [t("products.validation.weightGrams")]: draft.weight_grams,
        [t("products.validation.lengthCm")]: draft.length_cm,
        [t("products.validation.widthCm")]: draft.width_cm,
        [t("products.validation.heightCm")]: draft.height_cm,
      };
      const missing = Object.entries(dims).find(([, v]) => !String(v).trim());
      if (missing) {
        toast.error(t("products.errors.physicalMissingField", { field: missing[0] }));
        return;
      }
    }
    const isLinkMode = !isPhysical && draft.digital_delivery_mode === "link";
    let externalUrl: string | null = null;
    if (isLinkMode) {
      const candidate = draft.digital_external_url.trim();
      if (!isValidExternalUrl(candidate)) {
        toast.error(t("products.digital.externalInvalid"));
        return;
      }
      externalUrl = candidate;
    }
    const savedPriceOptions = draft.price_options
      .map((o) => {
        const raw = priceOptionInputs[o.id];
        const price = raw == null ? o.price : parseDecimalInput(raw);
        return { ...o, price: Number.isNaN(price) ? 0 : price };
      })
      .filter((o) => o.label.trim() && o.price > 0);
    const couponCode = draft.coupon_code.trim().toUpperCase();
    const couponPercentText = draft.coupon_discount_percent.trim();
    const couponPercent = couponPercentText ? Number(couponPercentText) : null;
    const couponPriceOptionId = draft.coupon_price_option_id.trim() || null;
    const savedOptionIds = new Set(savedPriceOptions.map((option) => option.id));
    if (
      couponSchemaAvailable &&
      pendingCoupons.some(
        (coupon) => coupon.priceOptionId && !savedOptionIds.has(coupon.priceOptionId),
      )
    ) {
      toast.error(t("panel.coupons.invalid"));
      return;
    }
    const affiliateCommissionPercent = Number(draft.affiliate_commission_percent.replace(",", "."));
    if (
      !couponSchemaAvailable &&
      ((couponCode && !/^[A-Z0-9_-]{3,32}$/.test(couponCode)) ||
        (couponPercentText &&
          (!Number.isInteger(couponPercent) ||
            Number(couponPercent) < 1 ||
            Number(couponPercent) > 90)) ||
        (draft.coupon_active && (!couponCode || couponPercent == null)) ||
        (draft.coupon_active &&
          couponPriceOptionId !== null &&
          !savedOptionIds.has(couponPriceOptionId)))
    ) {
      toast.error(t("products.editor.couponInvalid"));
      return;
    }
    if (
      affiliateSchemaAvailable &&
      draft.affiliate_enabled &&
      (!Number.isFinite(affiliateCommissionPercent) ||
        affiliateCommissionPercent <= 0 ||
        affiliateCommissionPercent > 90)
    ) {
      toast.error(t("affiliates.product.invalidCommission"));
      return;
    }
    const checkoutLinkOverrides = Object.fromEntries(
      Object.entries(draft.checkout_link_overrides).filter(([key]) => {
        if (key === "product") return true;
        return key.startsWith("value:") && savedOptionIds.has(key.slice("value:".length));
      }),
    );
    if (Object.values(checkoutLinkOverrides).some((url) => !isValidExternalUrl(url))) {
      toast.error(t("products.errors.checkoutLinkInvalid"));
      return;
    }
    setSaving(true);
    let uploadedVideo: Awaited<ReturnType<typeof uploadProductVideoAssets>> | null = null;
    let productSaved = false;
    try {
      if (draft.video?.file && draft.video.posterFile) {
        uploadedVideo = await uploadProductVideoAssets(
          draft.video.file,
          draft.video.posterFile,
          userId,
        );
      }
      const videoPath = uploadedVideo?.videoPath ?? draft.video?.path ?? null;
      const videoPosterPath = uploadedVideo?.posterPath ?? draft.video?.posterPath ?? null;
      const videoSizeBytes = uploadedVideo?.sizeBytes ?? draft.video?.sizeBytes ?? null;
      const videoChecksum = uploadedVideo?.checksum ?? draft.video?.checksum ?? null;
      const videoPosition = videoPath
        ? Math.max(
            0,
            Math.min(draft.images.length, Math.floor(draft.video?.position ?? draft.images.length)),
          )
        : null;
      const payload = {
        catalog_id: catalogId,
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        price: Number(draft.price.replace(",", ".")) || 0,
        sale_price: draft.sale_price ? Number(draft.sale_price.replace(",", ".")) : null,
        price_options: savedPriceOptions,
        category_id: draft.category_id || null,
        images: draft.images,
        video_path: videoPath,
        video_poster_path: videoPosterPath,
        video_position: videoPosition,
        video_size_bytes: videoSizeBytes,
        video_checksum: videoChecksum,
        variations: normalizeVariationGroups(draft.variations),
        available: draft.available,
        is_new: draft.is_new,
        is_bestseller: draft.is_bestseller,
        product_type: isPhysical ? "fisico" : "digital",
        additional_info: draft.additional_info.trim() || null,
        digital_delivery_mode: isPhysical ? "file" : isLinkMode ? "link" : "file",
        digital_external_url: externalUrl,
        digital_file_path: isPhysical || isLinkMode ? null : draft.digital_file_path,
        digital_file_name: isPhysical || isLinkMode ? null : draft.digital_file_name,
        digital_file_mime: isPhysical || isLinkMode ? null : draft.digital_file_mime,
        digital_file_size: isPhysical || isLinkMode ? null : draft.digital_file_size,
        digital_file_checksum: isPhysical || isLinkMode ? null : draft.digital_file_checksum,
        digital_instructions: isPhysical ? null : draft.digital_instructions.trim() || null,
        digital_link_ttl_minutes: isPhysical
          ? null
          : Math.min(10080, Math.max(5, Number(draft.digital_link_ttl_minutes) || 1440)),
        digital_max_downloads: isPhysical
          ? null
          : Math.min(100, Math.max(1, Number(draft.digital_max_downloads) || 5)),
        weight_grams:
          isPhysical && draft.weight_grams ? Number(draft.weight_grams.replace(",", ".")) : null,
        length_cm: isPhysical && draft.length_cm ? Number(draft.length_cm.replace(",", ".")) : null,
        width_cm: isPhysical && draft.width_cm ? Number(draft.width_cm.replace(",", ".")) : null,
        height_cm: isPhysical && draft.height_cm ? Number(draft.height_cm.replace(",", ".")) : null,
        ...(checkoutLinksDirty ? { checkout_link_overrides: checkoutLinkOverrides } : {}),
        ...(!couponSchemaAvailable
          ? {
              coupon_active: draft.coupon_active,
              coupon_code: couponCode || null,
              coupon_discount_percent: couponPercent,
              coupon_price_option_id: draft.coupon_active ? couponPriceOptionId : null,
            }
          : {}),
        ...(affiliateSchemaAvailable
          ? {
              affiliate_enabled: draft.affiliate_enabled,
              affiliate_commission_percent: Number.isFinite(affiliateCommissionPercent)
                ? affiliateCommissionPercent
                : 0,
            }
          : {}),
      };
      const savedProduct = draft.id
        ? await supabase.from("products").update(payload).eq("id", draft.id).select("id").single()
        : await supabase
            .from("products")
            .insert({ ...payload, position: nextPosition })
            .select("id")
            .single();
      const { data: saved, error } = savedProduct;
      if (error) {
        console.error("[produtos] falha ao salvar:", error);
        if (
          /checkout_link_overrides/i.test(error.message) &&
          /42703|schema cache|does not exist/i.test(error.message)
        ) {
          toast.error(t("products.errors.checkoutLinkMigrationRequired"));
          return;
        }
        toast.error(t("products.errors.saveFailed"));
        return;
      }
      productSaved = true;
      if (
        draft.original_video_path !== videoPath ||
        draft.original_video_poster_path !== videoPosterPath
      ) {
        void removeProductVideoAssetsIfUnused(
          draft.original_video_path,
          draft.original_video_poster_path,
        );
      }
      const productId = String(saved?.id ?? draft.id ?? "");
      if (productId && productId !== draft.id) setDraft({ ...draft, id: productId });
      if (productId && (draft.manage_stock || inventoryConfigured)) {
        const quantity = Number(draft.quantity_on_hand);
        const minimum = Number(draft.minimum_quantity);
        if (
          !Number.isInteger(quantity) ||
          quantity < 0 ||
          !Number.isInteger(minimum) ||
          minimum < 0
        ) {
          toast.error(t("products.inventory.invalidQuantity"));
          return;
        }
        const inventoryResult = await saveProductInventorySettings({
          productId,
          enabled: draft.manage_stock,
          quantityOnHand: quantity,
          minimumQuantity: minimum,
          showQuantity: draft.show_quantity,
          readyForDelivery: draft.ready_for_delivery,
          allowOversell: draft.allow_oversell,
          operationId: crypto.randomUUID(),
        });
        if (inventoryResult.error) {
          console.error("[produtos] falha ao salvar estoque:", inventoryResult.error);
          toast.error(`${t("products.inventory.saveFailed")} ${inventoryResult.error}`);
          return;
        }
      }
      if (productId && couponSchemaAvailable && pendingCoupons.length > 0) {
        const failedCoupons: ProductCouponDraft[] = [];
        for (const coupon of pendingCoupons) {
          const { error: couponError } = await supabase.rpc("save_product_coupon", {
            p_catalog_id: catalogId,
            p_product_id: productId,
            p_code: coupon.code,
            p_discount_percent: Number(coupon.percent),
            p_coupon_id: null,
            p_price_option_id: coupon.priceOptionId || null,
            p_active: true,
            p_hidden: coupon.hidden,
            p_customer_phones: coupon.phoneNumbers,
          });
          if (couponError) {
            console.error("[produtos] falha ao salvar cupom:", couponError);
            failedCoupons.push(coupon);
          }
        }
        setPendingCoupons(failedCoupons);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["product-coupons", catalogId] }),
          queryClient.invalidateQueries({ queryKey: ["products", catalogId] }),
          queryClient.invalidateQueries({ queryKey: ["public-catalog"] }),
        ]);
        if (failedCoupons.length > 0) {
          toast.error(t("panel.coupons.saveError"));
          return;
        }
      }
      toast.success(t("products.saved"));
      onSaved();
    } catch (error) {
      // Nunca deixa a exceção escapar: o Start/Worker converteria em página de erro.
      console.error("[produtos] erro inesperado ao salvar:", error);
      toast.error(t("products.errors.saveFailed"));
    } finally {
      if (!productSaved && uploadedVideo) {
        await removeProductVideoAssetsIfUnused(uploadedVideo.videoPath, uploadedVideo.posterPath);
      }
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-foreground/40">
      <div className="mt-10 flex w-full max-w-[30rem] flex-col rounded-t-3xl bg-background">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-5 py-4">
          <h2 className="truncate text-lg font-bold text-foreground">
            {draft.id ? t("products.editor.titleEdit") : t("products.editor.titleNew")}
          </h2>
          <button
            onClick={() => setDraft(null)}
            aria-label={t("products.editor.close")}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-border text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </header>

        <form onSubmit={save} className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <div>
            <label className="text-sm font-semibold text-foreground">
              {t("products.editor.photos")}
            </label>
            <div className="mt-2">
              <ImageUploader
                userId={userId}
                value={draft.images}
                onChange={(v) => set("images", v)}
                coverUrl={draft.images[0]}
                onSetCover={(url) => set("images", selectProductCover(draft.images, url))}
                max={30}
                label={t("products.editor.photo")}
              />
            </div>
          </div>
          <ProductVideoEditor
            value={draft.video}
            imageCount={draft.images.length}
            uploading={saving && !!draft.video?.file}
            onChange={(video) => set("video", video)}
          />

          <input
            required
            placeholder={t("products.editor.namePlaceholder")}
            value={draft.name}
            onChange={(e) => set("name", e.target.value)}
            className="input-base"
          />

          <textarea
            placeholder={t("products.editor.descriptionPlaceholder")}
            rows={3}
            value={draft.description}
            onChange={(e) => set("description", e.target.value)}
            className="input-base resize-none"
          />

          <textarea
            placeholder={t("products.editor.additionalInfoPlaceholder")}
            rows={2}
            value={draft.additional_info}
            onChange={(e) => set("additional_info", e.target.value)}
            className="input-base resize-none"
          />

          <div className="grid grid-cols-2 gap-3">
            <input
              inputMode="decimal"
              placeholder={t("products.editor.pricePlaceholder", { currency })}
              value={draft.price}
              onChange={(e) => set("price", e.target.value)}
              className="input-base"
            />
            <input
              inputMode="decimal"
              placeholder={t("products.editor.salePricePlaceholder", { currency })}
              value={draft.sale_price}
              onChange={(e) => set("sale_price", e.target.value)}
              className="input-base"
            />
          </div>

          {affiliateSchemaAvailable && (
            <section className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={draft.affiliate_enabled}
                  onChange={(event) => set("affiliate_enabled", event.target.checked)}
                  className="mt-1 size-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-semibold text-foreground">
                    {t("affiliates.product.allow")}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {t("affiliates.product.allowHint")}
                  </span>
                </span>
              </label>
              {draft.affiliate_enabled && (
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-foreground">
                    {t("affiliates.product.percent")}
                  </span>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={draft.affiliate_commission_percent}
                      onChange={(event) => set("affiliate_commission_percent", event.target.value)}
                      aria-label={t("affiliates.product.percent")}
                      className="input-base pr-8"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      %
                    </span>
                  </div>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {t("affiliates.product.percentHint")}
                  </span>
                </label>
              )}
            </section>
          )}

          {couponSchemaAvailable ? (
            <section className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {t("panel.coupons.inlineTitle")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("panel.coupons.inlineHint")}
                </p>
              </div>

              {draft.id && productCouponsQuery.isLoading && (
                <Loader2
                  className="size-4 animate-spin text-muted-foreground"
                  aria-label={t("common.loading")}
                />
              )}
              {draft.id && productCouponsQuery.isError && (
                <p className="text-xs text-destructive">{t("panel.coupons.loadError")}</p>
              )}
              {(productCouponsQuery.data ?? []).map((coupon) => (
                <div
                  key={coupon.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {coupon.code} · {coupon.discount_percent}%
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {coupon.hidden
                        ? t("panel.coupons.privateBadge")
                        : t("panel.coupons.publicBadge")}
                      {" · "}
                      {t(coupon.active ? "panel.coupons.active" : "panel.coupons.paused")}
                    </span>
                  </span>
                </div>
              ))}
              {pendingCoupons.map((coupon, index) => (
                <div
                  key={`${coupon.code}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-primary/40 bg-background px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {coupon.code} · {coupon.percent}%
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t("panel.coupons.pendingForProduct")}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingCoupons((current) => current.filter((_, item) => item !== index))
                    }
                    aria-label={t("panel.coupons.remove")}
                    className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}

              <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
                <label className="min-w-0">
                  <span className="mb-1 block text-xs font-semibold text-foreground">
                    {t("panel.coupons.code")}
                  </span>
                  <input
                    value={couponCode}
                    onChange={(event) =>
                      setCouponCode(event.target.value.toUpperCase().replace(/\s/g, ""))
                    }
                    autoComplete="off"
                    maxLength={32}
                    placeholder={t("panel.coupons.codePlaceholder")}
                    className="input-base min-w-0"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-semibold text-foreground">
                    {t("panel.coupons.percent")}
                  </span>
                  <div className="relative">
                    <input
                      inputMode="numeric"
                      value={couponPercent}
                      onChange={(event) =>
                        setCouponPercent(event.target.value.replace(/\D/g, "").slice(0, 3))
                      }
                      placeholder={t("panel.coupons.percentPlaceholder")}
                      className="input-base pr-7"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      %
                    </span>
                  </div>
                </label>
              </div>

              {draft.price_options.length > 0 && (
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-foreground">
                    {t("panel.coupons.scope")}
                  </span>
                  <select
                    value={couponPriceOptionId}
                    onChange={(event) => setCouponPriceOptionId(event.target.value)}
                    className="input-base"
                  >
                    <option value="">{t("panel.coupons.allOptions")}</option>
                    {draft.price_options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label.trim() || t("panel.coupons.unnamedOption")}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex items-start gap-3 rounded-xl border border-border bg-background px-3 py-3">
                <input
                  type="checkbox"
                  checked={couponHidden}
                  onChange={(event) => setCouponHidden(event.target.checked)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    {t("panel.coupons.privateCoupon")}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {t("panel.coupons.privateHint")}
                  </span>
                </span>
              </label>
              {couponHidden && (
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-foreground">
                    {t("panel.coupons.privatePhoneNumbers")}
                  </span>
                  <textarea
                    value={couponPhoneInput}
                    onChange={(event) => setCouponPhoneInput(event.target.value)}
                    placeholder={t("panel.coupons.privatePhoneNumbersPlaceholder")}
                    rows={2}
                    className="input-base resize-y"
                  />
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {t("panel.coupons.privatePhoneNumbersHint")}
                  </span>
                </label>
              )}

              <button
                type="button"
                onClick={() => void addProductCoupon()}
                disabled={
                  saving ||
                  couponSaving ||
                  Boolean(
                    draft.id && (productCouponsQuery.isLoading || productCouponsQuery.isError),
                  )
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary/30 bg-background px-3 py-2.5 text-sm font-semibold text-primary hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {couponSaving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                {t("panel.coupons.create")}
              </button>
              <p className="text-xs text-muted-foreground">{t("panel.coupons.multiCouponsHint")}</p>
              <Link
                to="/painel/cupons"
                className="inline-flex text-sm font-semibold text-primary underline underline-offset-4"
              >
                {t("panel.coupons.manageAll")}
              </Link>
            </section>
          ) : (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 dark:border-rose-900 dark:bg-rose-950/30">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={draft.coupon_active}
                  onChange={(event) => set("coupon_active", event.target.checked)}
                  className="mt-1 size-4 accent-primary"
                />
                <span>
                  <span className="block text-sm font-semibold text-foreground">
                    {t("products.editor.couponTitle")}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {t("products.editor.couponHint")}
                  </span>
                </span>
              </label>
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
                <input
                  value={draft.coupon_code}
                  onChange={(event) =>
                    set("coupon_code", event.target.value.toUpperCase().replace(/\s/g, ""))
                  }
                  autoComplete="off"
                  maxLength={32}
                  placeholder={t("products.editor.couponCodePlaceholder")}
                  className="input-base min-w-0"
                />
                <div className="relative">
                  <input
                    inputMode="numeric"
                    value={draft.coupon_discount_percent}
                    onChange={(event) =>
                      set(
                        "coupon_discount_percent",
                        event.target.value.replace(/\D/g, "").slice(0, 3),
                      )
                    }
                    placeholder={t("products.editor.couponPercentPlaceholder")}
                    className="input-base pr-7"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    %
                  </span>
                </div>
              </div>
              <label className="mt-3 block">
                <span className="mb-1 block text-xs font-semibold text-foreground">
                  {t("products.editor.couponScopeLabel")}
                </span>
                <select
                  value={draft.coupon_price_option_id}
                  onChange={(event) => set("coupon_price_option_id", event.target.value)}
                  className="input-base"
                >
                  <option value="">{t("products.editor.couponScopeAll")}</option>
                  {draft.price_options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label.trim() || t("products.editor.optionNamePlaceholder")}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {t("products.editor.couponScopeHint")}
                </span>
              </label>
            </div>
          )}

          <div className="rounded-2xl border border-border p-4">
            <p className="text-sm font-semibold text-foreground">
              {t("products.editor.priceOptionsTitle", { currency })}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("products.editor.priceOptionsHint", { symbol: getCurrencySymbol(currency) })}
            </p>
            <div className="mt-3 space-y-2">
              {draft.price_options.map((opt, index) => (
                <div key={opt.id} className="flex items-center gap-2">
                  <input
                    placeholder={t("products.editor.optionNamePlaceholder")}
                    value={opt.label}
                    onChange={(e) => {
                      const next = draft.price_options.map((o, i) =>
                        i === index ? { ...o, label: e.target.value } : o,
                      );
                      set("price_options", next);
                    }}
                    className="input-base min-w-0 flex-1 py-2 text-sm"
                  />
                  <input
                    inputMode="decimal"
                    placeholder={t("products.editor.optionPricePlaceholder")}
                    value={priceOptionInputs[opt.id] ?? (opt.price ? String(opt.price) : "")}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setPriceOptionInputs((current) => ({ ...current, [opt.id]: raw }));
                      const parsed = parseDecimalInput(raw);
                      const next = draft.price_options.map((o, i) =>
                        i === index ? { ...o, price: Number.isNaN(parsed) ? 0 : parsed } : o,
                      );
                      set("price_options", next);
                    }}
                    onBlur={() => {
                      const raw = priceOptionInputs[opt.id];
                      if (raw == null) return;
                      setPriceOptionInputs((current) => ({
                        ...current,
                        [opt.id]: normalizeDecimalInput(raw),
                      }));
                    }}
                    className="input-base w-24 py-2 text-sm"
                  />
                  <button
                    type="button"
                    aria-label={t("products.editor.copyValueLink")}
                    title={t("products.editor.copyValueLink")}
                    disabled={!draft.id}
                    onClick={() =>
                      void copyCheckoutLink(editableCheckoutLink(`value:${opt.id}`, opt.id), opt.id)
                    }
                    className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground disabled:opacity-40"
                  >
                    {copiedLink === opt.id ? (
                      <Check className="size-4 text-green-600" />
                    ) : (
                      <Link2 className="size-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={t("products.editor.removeOption")}
                    onClick={() =>
                      set(
                        "price_options",
                        draft.price_options.filter((_, i) => i !== index),
                      )
                    }
                    className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                set("price_options", [
                  ...draft.price_options,
                  { id: crypto.randomUUID(), label: "", price: 0 },
                ])
              }
              className="mt-3 w-full rounded-xl border border-dashed border-border py-2.5 text-sm font-semibold text-muted-foreground"
            >
              {t("products.editor.addOption")}
            </button>
          </div>

          <div className="rounded-2xl border border-border bg-muted/30 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Link2 className="size-4" /> {t("products.editor.checkoutLinksTitle")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("products.editor.checkoutLinksHint")}
            </p>
            {!draft.id ? (
              <p className="mt-3 text-xs font-medium text-muted-foreground">
                {t("products.editor.saveToGenerateLink")}
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <span className="block truncate text-xs font-medium text-foreground">
                    {t("products.editor.productLinkLabel")}
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      ref={(input) => {
                        checkoutLinkInputs.current["product"] = input;
                      }}
                      type="text"
                      inputMode="url"
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      aria-label={t("products.editor.copyProductLink")}
                      value={editableCheckoutLink("product")}
                      onChange={(e) => updateCheckoutLink("product", e.target.value)}
                      onFocus={(e) => e.currentTarget.select()}
                      className="input-base min-w-0 flex-1 cursor-text py-2 text-xs"
                    />
                    <button
                      type="button"
                      aria-label={t("products.editor.editCheckoutLink")}
                      title={t("products.editor.editCheckoutLink")}
                      onClick={() => focusCheckoutLink("product")}
                      className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("products.editor.copyProductLink")}
                      title={t("products.editor.copyProductLink")}
                      onClick={() =>
                        void copyCheckoutLink(editableCheckoutLink("product"), "product")
                      }
                      className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground"
                    >
                      {copiedLink === "product" ? (
                        <Check className="size-4 text-green-600" />
                      ) : (
                        <Copy className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
                {draft.price_options.map((opt) => (
                  <div key={opt.id} className="space-y-1.5">
                    <span className="block truncate text-xs font-medium text-foreground">
                      {opt.label.trim() || "—"}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        ref={(input) => {
                          checkoutLinkInputs.current[`value:${opt.id}`] = input;
                        }}
                        type="text"
                        inputMode="url"
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        aria-label={t("products.editor.copyValueLink")}
                        value={editableCheckoutLink(`value:${opt.id}`, opt.id)}
                        onChange={(e) => updateCheckoutLink(`value:${opt.id}`, e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        className="input-base min-w-0 flex-1 cursor-text py-2 text-xs"
                      />
                      <button
                        type="button"
                        aria-label={t("products.editor.editCheckoutLink")}
                        title={t("products.editor.editCheckoutLink")}
                        onClick={() => focusCheckoutLink(`value:${opt.id}`)}
                        className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground"
                      >
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={t("products.editor.copyValueLink")}
                        title={t("products.editor.copyValueLink")}
                        onClick={() =>
                          void copyCheckoutLink(
                            editableCheckoutLink(`value:${opt.id}`, opt.id),
                            opt.id,
                          )
                        }
                        className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground"
                      >
                        {copiedLink === opt.id ? (
                          <Check className="size-4 text-green-600" />
                        ) : (
                          <Copy className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <select
            value={draft.category_id}
            onChange={(e) => set("category_id", e.target.value)}
            className="input-base"
          >
            <option value="">{t("products.editor.noCategory")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="rounded-2xl border border-border p-4">
            <p className="text-sm font-semibold text-foreground">
              {t("products.editor.productType")}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => set("product_type", "fisico")}
                className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                  draft.product_type === "fisico"
                    ? "border-[var(--shop-primary)] bg-[var(--shop-accent)] text-foreground"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {t("products.editor.physical")}
              </button>
              <button
                type="button"
                onClick={() => set("product_type", "digital")}
                className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                  draft.product_type === "digital"
                    ? "border-[var(--shop-primary)] bg-[var(--shop-accent)] text-foreground"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {t("products.editor.digital")}
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-border p-4">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {t("products.inventory.title")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("products.inventory.optionalHint")}
              </p>
            </div>
            <Toggle
              label={t("products.inventory.manageStock")}
              checked={draft.manage_stock}
              onChange={(v) => set("manage_stock", v)}
            />
            {draft.manage_stock && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-foreground">
                      {t("products.inventory.quantity")}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={draft.quantity_on_hand}
                      onChange={(e) => set("quantity_on_hand", e.target.value)}
                      className="input-base"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-foreground">
                      {t("products.inventory.minimum")}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={draft.minimum_quantity}
                      onChange={(e) => set("minimum_quantity", e.target.value)}
                      className="input-base"
                    />
                  </label>
                </div>
                <Toggle
                  label={t("products.inventory.showQuantity")}
                  checked={draft.show_quantity}
                  onChange={(v) => set("show_quantity", v)}
                />
                <Toggle
                  label={t("products.inventory.readyForDelivery")}
                  checked={draft.ready_for_delivery}
                  onChange={(v) => set("ready_for_delivery", v)}
                />
                <Toggle
                  label={t("products.inventory.allowOversell")}
                  checked={draft.allow_oversell}
                  onChange={(v) => set("allow_oversell", v)}
                />
              </>
            )}
          </div>

          {draft.product_type === "digital" && (
            <div className="space-y-3 rounded-2xl border border-border p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {t("products.digital.modeTitle")}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => set("digital_delivery_mode", "file")}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                      draft.digital_delivery_mode === "file"
                        ? "border-[var(--shop-primary)] bg-[var(--shop-accent)] text-foreground"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {t("products.digital.modeFile")}
                  </button>
                  <button
                    type="button"
                    onClick={() => set("digital_delivery_mode", "link")}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                      draft.digital_delivery_mode === "link"
                        ? "border-[var(--shop-primary)] bg-[var(--shop-accent)] text-foreground"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {t("products.digital.modeLink")}
                  </button>
                </div>
              </div>

              {draft.digital_delivery_mode === "file" && (
                <>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {t("products.digital.fileTitle")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("products.digital.fileHint")}
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.zip,.7z,.rar,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.gif,.mp4,.mp3,.m4a"
                    onChange={(e) => void handleDigitalFile(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full rounded-xl border border-dashed border-border py-3 text-sm font-semibold text-muted-foreground disabled:opacity-60"
                  >
                    {uploadingFile
                      ? t("products.digital.uploading")
                      : draft.digital_file_name
                        ? t("products.digital.replaceFile")
                        : t("products.digital.chooseFile")}
                  </button>

                  {draft.digital_file_name && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {draft.digital_file_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatFileSize(draft.digital_file_size)}
                          {draft.digital_file_mime ? ` · ${draft.digital_file_mime}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={t("products.digital.removeFile")}
                        onClick={() => void clearDigitalFile()}
                        className="grid size-8 shrink-0 place-items-center rounded-lg border border-border text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  )}
                </>
              )}

              {draft.digital_delivery_mode === "link" && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-foreground">
                    {t("products.digital.externalTitle")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("products.digital.externalHint")}
                  </p>
                  <input
                    type="text"
                    inputMode="url"
                    autoCapitalize="off"
                    autoCorrect="off"
                    placeholder={t("products.digital.externalPlaceholder")}
                    value={draft.digital_external_url}
                    onChange={(e) => set("digital_external_url", e.target.value)}
                    className="input-base"
                  />
                </div>
              )}

              <textarea
                rows={2}
                placeholder={t("products.digital.instructionsPlaceholder")}
                value={draft.digital_instructions}
                onChange={(e) => set("digital_instructions", e.target.value)}
                className="input-base resize-none"
              />

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-foreground">
                    {t("products.digital.ttlLabel")}
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={10080}
                    value={draft.digital_link_ttl_minutes}
                    onChange={(e) => set("digital_link_ttl_minutes", e.target.value)}
                    className="input-base"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-foreground">
                    {t("products.digital.maxDownloadsLabel")}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={draft.digital_max_downloads}
                    onChange={(e) => set("digital_max_downloads", e.target.value)}
                    className="input-base"
                  />
                </label>
              </div>
              <p className="text-xs text-muted-foreground">{t("products.digital.limitsHint")}</p>
            </div>
          )}

          {draft.product_type !== "digital" && (
            <div className="rounded-2xl border border-border p-4">
              <p className="text-sm font-semibold text-foreground">
                {t("products.editor.shippingTitle")}
              </p>
              <p className="text-xs text-muted-foreground">{t("products.editor.shippingHint")}</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <input
                  inputMode="decimal"
                  placeholder={t("products.editor.weightPlaceholder")}
                  value={draft.weight_grams}
                  onChange={(e) => set("weight_grams", e.target.value)}
                  className="input-base"
                />
                <input
                  inputMode="decimal"
                  placeholder={t("products.editor.lengthPlaceholder")}
                  value={draft.length_cm}
                  onChange={(e) => set("length_cm", e.target.value)}
                  className="input-base"
                />
                <input
                  inputMode="decimal"
                  placeholder={t("products.editor.widthPlaceholder")}
                  value={draft.width_cm}
                  onChange={(e) => set("width_cm", e.target.value)}
                  className="input-base"
                />
                <input
                  inputMode="decimal"
                  placeholder={t("products.editor.heightPlaceholder")}
                  value={draft.height_cm}
                  onChange={(e) => set("height_cm", e.target.value)}
                  className="input-base"
                />
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-border p-4">
            <p className="text-sm font-semibold text-foreground">
              {t("products.editor.variationsTitle")}
            </p>
            <p className="text-xs text-muted-foreground">{t("products.editor.variationsHint")}</p>
            <div className="mt-3 space-y-3">
              {draft.variations.map((group, index) => (
                <div key={index} className="space-y-2 rounded-xl bg-muted/60 p-3">
                  <div className="flex gap-2">
                    <input
                      placeholder={t("products.editor.variationTypePlaceholder")}
                      value={group.name}
                      onChange={(e) => updateVariation(index, { name: e.target.value })}
                      className="input-base min-w-0 flex-1 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      aria-label={t("products.editor.removeVariation")}
                      onClick={() =>
                        set(
                          "variations",
                          draft.variations.filter((_, i) => i !== index),
                        )
                      }
                      className="grid size-10 shrink-0 place-items-center rounded-xl border border-border text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <input
                    placeholder={t("products.editor.variationOptionsPlaceholder")}
                    value={group.options.join(", ")}
                    onChange={(e) =>
                      updateVariation(index, {
                        options: e.target.value
                          .split(",")
                          .map((o) => o.trim())
                          .filter(Boolean),
                      })
                    }
                    className="input-base py-2.5 text-sm"
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => set("variations", [...draft.variations, { name: "", options: [] }])}
              className="mt-3 w-full rounded-xl border border-dashed border-border py-2.5 text-sm font-semibold text-muted-foreground"
            >
              {t("products.editor.addVariation")}
            </button>
          </div>

          <Toggle
            label={t("products.editor.available")}
            checked={draft.available}
            onChange={(v) => set("available", v)}
          />
          <Toggle
            label={t("products.editor.isNew")}
            checked={draft.is_new}
            onChange={(v) => set("is_new", v)}
          />
          <Toggle
            label={t("products.editor.bestseller")}
            checked={draft.is_bestseller}
            onChange={(v) => set("is_bestseller", v)}
          />

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-4 font-semibold text-primary-foreground disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            {t("products.editor.save")}
          </button>
        </form>
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between rounded-2xl border border-border px-4 py-3"
    >
      <span className="text-sm font-medium text-foreground">{label}</span>
      <span
        className={`relative h-6 w-11 rounded-full transition ${checked ? "bg-primary" : "bg-muted"}`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-card transition-all ${
            checked ? "left-[1.375rem]" : "left-0.5"
          }`}
        />
      </span>
    </button>
  );
}
