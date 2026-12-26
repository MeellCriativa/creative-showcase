import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  Clipboard,
  ExternalLink,
  Handshake,
  Info,
  Loader2,
  LogIn,
  Search,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog } from "@/hooks/useCatalog";
import { supabase } from "@/integrations/supabase/client";
import { LanguageSelector, useI18n } from "@/i18n";
import { formatMoney } from "@/lib/currency";
import { writeToClipboard } from "@/lib/clipboard";
import { SITE_URL } from "@/lib/site";
import {
  buildStoreAffiliateCheckoutUrl,
  STORE_AFFILIATE_ATTRIBUTION_DAYS,
} from "@/lib/storeAffiliateAttribution";
import { IMAGE_WIDTHS, imageFallback, optimizedImageUrl } from "@/lib/imageUrls";

export const Route = createFileRoute("/afiliados/")({
  head: () => ({
    meta: [
      { title: "Vitrine de Afiliados — Vitrine Criativa" },
      {
        name: "description",
        content: "Encontre produtos para indicar e acompanhe suas comissões.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AffiliateMarketplace,
});

type AffiliateProduct = {
  catalog_id: string;
  store_slug: string;
  store_name: string;
  affiliate_approval_mode: "manual" | "automatic";
  currency: string;
  product_id: string;
  product_created_at: string;
  product_type: string | null;
  category_id: string | null;
  category_name: string | null;
  product_name: string;
  description: string | null;
  price: number;
  sale_price: number | null;
  price_options: unknown;
  variations: unknown;
  images: string[] | null;
  commission_percent: number;
};

type AffiliateMembership = {
  id: string;
  catalog_id: string;
  affiliate_user_id: string;
  status: "pending" | "approved" | "rejected" | "suspended";
};

type AffiliateLink = {
  id: string;
  catalog_affiliate_id: string;
  catalog_id: string;
  product_id: string;
  code: string;
  is_active: boolean;
};

type AffiliateCommission = {
  id: string;
  order_id: string;
  product_name: string;
  currency: string;
  product_amount: number;
  commission_amount: number;
  commission_percent: number;
  status: "pending_payment" | "payable" | "paid" | "void" | "review";
  created_at: string;
};

type AffiliateProfile = {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  pix_key: string;
};

type ProductPriceOption = { id?: string; label?: string; price?: number };

function pricesFor(product: AffiliateProduct): number[] {
  const options = Array.isArray(product.price_options)
    ? (product.price_options as ProductPriceOption[])
        .map((option) => Number(option.price))
        .filter((price) => Number.isFinite(price) && price > 0)
    : [];
  if (options.length) return options;
  return [Number(product.sale_price) > 0 ? Number(product.sale_price) : Number(product.price)];
}

function hasProductPriceOptions(product: AffiliateProduct): boolean {
  return (
    (Array.isArray(product.price_options) && product.price_options.length > 0) ||
    (Array.isArray(product.variations) && product.variations.length > 0)
  );
}

function priceLabel(product: AffiliateProduct): string {
  const prices = pricesFor(product);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const min = formatMoney(low, product.currency);
  return low === high ? min : `${min} – ${formatMoney(high, product.currency)}`;
}

function AffiliateMarketplace() {
  const { t } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const { data: ownedCatalog } = useMyCatalog(user?.id);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("newest");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profilePix, setProfilePix] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<AffiliateProduct | null>(null);

  const productsQuery = useQuery({
    queryKey: ["affiliate-marketplace-products"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_affiliate_products");
      if (error) throw error;
      return (data ?? []) as AffiliateProduct[];
    },
  });
  const profileQuery = useQuery({
    queryKey: ["affiliate-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affiliate_profiles")
        .select("*")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data as AffiliateProfile | null) ?? null;
    },
  });
  const membershipsQuery = useQuery({
    queryKey: ["affiliate-memberships", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("catalog_affiliates")
        .select("*")
        .eq("affiliate_user_id", user!.id)
        .order("applied_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as AffiliateMembership[];
    },
  });
  const affiliateIds = (membershipsQuery.data ?? []).map((membership) => membership.id);
  const linksQuery = useQuery({
    queryKey: ["affiliate-product-links", user?.id, affiliateIds.join(",")],
    enabled: !!user && affiliateIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affiliate_product_links")
        .select("*")
        .in("catalog_affiliate_id", affiliateIds);
      if (error) throw error;
      return (data ?? []) as AffiliateLink[];
    },
  });
  const commissionsQuery = useQuery({
    queryKey: ["affiliate-commissions-own", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("affiliate_commissions")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as AffiliateCommission[];
    },
  });

  useEffect(() => {
    const profile = profileQuery.data;
    if (profile) {
      setProfileName(profile.name);
      setProfilePhone(profile.phone);
      setProfilePix(profile.pix_key);
      setProfileSaved(true);
      return;
    }
    if (!user) return;
    const metadata = user.user_metadata as Record<string, unknown> | undefined;
    const googleName = String(metadata?.["full_name"] ?? metadata?.["name"] ?? "").trim();
    if (googleName) setProfileName((current) => current || googleName);
  }, [profileQuery.data, user]);

  useEffect(() => {
    if (!selectedProduct) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedProduct(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [selectedProduct]);

  useEffect(() => {
    if (!productsQuery.data?.length || typeof window === "undefined") return;
    const productId = new URLSearchParams(window.location.search).get("produto");
    if (!productId) return;
    const product = productsQuery.data.find((item) => item.product_id === productId);
    if (product) setSelectedProduct(product);
  }, [productsQuery.data, user?.id]);

  const membershipsByCatalog = new Map(
    (membershipsQuery.data ?? []).map((membership) => [membership.catalog_id, membership]),
  );
  const linksByProduct = new Map(
    (linksQuery.data ?? []).map((link) => [`${link.catalog_id}:${link.product_id}`, link]),
  );
  const categories = [
    ...new Set((productsQuery.data ?? []).map((product) => product.category_name)),
  ]
    .filter((name): name is string => !!name)
    .sort((a, b) => a.localeCompare(b));
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const filtered = (productsQuery.data ?? []).filter((product) => {
      const text =
        `${product.product_name} ${product.store_name} ${product.description ?? ""}`.toLocaleLowerCase();
      return (
        (!query || text.includes(query)) &&
        (category === "all" || product.category_name === category)
      );
    });
    if (sort === "commission") {
      return filtered.sort((a, b) => b.commission_percent - a.commission_percent);
    }
    if (sort === "price") {
      return filtered.sort((a, b) => Math.min(...pricesFor(a)) - Math.min(...pricesFor(b)));
    }
    return filtered.sort(
      (a, b) => new Date(b.product_created_at).getTime() - new Date(a.product_created_at).getTime(),
    );
  }, [productsQuery.data, search, category, sort]);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch {
      toast.error(t("affiliates.loginError"));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    try {
      const redirect = new URL("/afiliados", window.location.origin);
      const productId = new URLSearchParams(window.location.search).get("produto");
      if (productId) redirect.searchParams.set("produto", productId);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: redirect.toString() },
      });
      if (error) throw error;
    } catch {
      toast.error(t("affiliates.googleLoginError"));
      setBusy(false);
    }
  }

  async function signUp(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/afiliados` },
      });
      if (error) throw error;
      toast.success(t("affiliates.registerSent"), { duration: 8000 });
    } catch {
      toast.error(t("affiliates.registerError"));
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      const profile = {
        user_id: user.id,
        email: user.email ?? email,
        name: profileName.trim(),
        phone: profilePhone.trim(),
        pix_key: profilePix.trim(),
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase
        .from("affiliate_profiles")
        .upsert(profile, { onConflict: "user_id" });
      if (error) throw error;
      setProfileSaved(true);
      await queryClient.invalidateQueries({ queryKey: ["affiliate-profile", user.id] });
      toast.success(t("affiliates.profileSaved"));
    } catch {
      toast.error(t("affiliates.saveError"));
    } finally {
      setBusy(false);
    }
  }

  function showAffiliateFlowError(error: unknown, catalogId: string, fallback: string) {
    const errorMessage = error instanceof Error ? error.message : String(error ?? "");
    if (ownedCatalog?.id === catalogId) {
      toast.error(t("affiliates.ownStoreCannotAffiliate"));
    } else if (errorMessage.includes("affiliate_program_unavailable")) {
      toast.error(t("affiliates.programUnavailable"));
    } else if (errorMessage.includes("affiliate_profile_required")) {
      toast.error(t("affiliates.profileRequired"));
    } else if (errorMessage.includes("affiliate_product_unavailable")) {
      toast.error(t("affiliates.productUnavailable"));
    } else {
      toast.error(fallback);
    }
  }

  async function applyToStore(catalogId: string) {
    if (!user) return;
    if (ownedCatalog?.id === catalogId) {
      toast.error(t("affiliates.ownStoreCannotAffiliate"));
      return;
    }
    if (!profileSaved || !profileName.trim() || !profilePhone.trim() || !profilePix.trim()) {
      toast.error(t("affiliates.profileRequired"));
      document.getElementById("affiliate-profile")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc("request_catalog_affiliation", {
        p_catalog_id: catalogId,
      });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["affiliate-memberships", user.id] });
      toast.success(t("affiliates.applySuccess"));
    } catch (error) {
      showAffiliateFlowError(error, catalogId, t("affiliates.applyError"));
    } finally {
      setBusy(false);
    }
  }

  async function generateOrCopyLink(product: AffiliateProduct) {
    if (!user) return;
    const membership = membershipsByCatalog.get(product.catalog_id);
    if (!membership || membership.status !== "approved") return;
    setBusy(true);
    try {
      await createAndCopyAffiliateLink(product, membership.id);
    } catch (error) {
      showAffiliateFlowError(error, product.catalog_id, t("affiliates.linkError"));
    } finally {
      setBusy(false);
    }
  }

  async function createAndCopyAffiliateLink(product: AffiliateProduct, membershipId: string) {
    let link = linksByProduct.get(`${product.catalog_id}:${product.product_id}`);
    if (!link) {
      const { data, error } = await supabase.rpc("create_affiliate_product_link", {
        p_catalog_affiliate_id: membershipId,
        p_product_id: product.product_id,
      });
      if (error) throw error;
      const created = data?.[0];
      if (!created) throw new Error("link_not_created");
      link = {
        id: created.link_id,
        code: created.link_code,
        catalog_affiliate_id: membershipId,
        catalog_id: product.catalog_id,
        product_id: product.product_id,
        is_active: true,
      };
    }
    const url = buildStoreAffiliateCheckoutUrl(
      SITE_URL,
      product.store_slug,
      product.product_id,
      link.code,
      null,
      !hasProductPriceOptions(product),
    );
    const copied = await writeToClipboard(url);
    if (user) {
      await queryClient.invalidateQueries({ queryKey: ["affiliate-product-links", user.id] });
    }
    if (copied) toast.success(t("affiliates.linkCopied"));
    else toast.info(t("affiliates.linkCopyFailed"));
  }

  async function obtainAutomaticLink(product: AffiliateProduct) {
    if (!user) return;
    if (ownedCatalog?.id === product.catalog_id) {
      toast.error(t("affiliates.ownStoreCannotAffiliate"));
      return;
    }
    if (!profileSaved || !profileName.trim() || !profilePhone.trim() || !profilePix.trim()) {
      toast.error(t("affiliates.profileRequired"));
      document.getElementById("affiliate-profile")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("request_catalog_affiliation", {
        p_catalog_id: product.catalog_id,
      });
      if (error) throw error;
      const membership = data?.[0];
      if (!membership?.affiliate_id) throw new Error("affiliate_membership_not_created");
      await queryClient.invalidateQueries({ queryKey: ["affiliate-memberships", user.id] });

      if (membership.affiliate_status !== "approved") {
        toast.success(t("affiliates.applySuccess"));
        return;
      }

      await createAndCopyAffiliateLink(product, membership.affiliate_id);
    } catch (error) {
      showAffiliateFlowError(error, product.catalog_id, t("affiliates.linkError"));
    } finally {
      setBusy(false);
    }
  }

  async function copyExistingLink(product: AffiliateProduct, link: AffiliateLink) {
    const url = buildStoreAffiliateCheckoutUrl(
      SITE_URL,
      product.store_slug,
      product.product_id,
      link.code,
      null,
      !hasProductPriceOptions(product),
    );
    if (await writeToClipboard(url)) toast.success(t("affiliates.linkCopied"));
    else toast.info(t("affiliates.linkCopyFailed"));
  }

  async function copyAffiliateAreaLink() {
    if (await writeToClipboard(`${SITE_URL}/afiliados`)) {
      toast.success(t("affiliates.marketplaceLinkCopied"));
    } else {
      toast.error(t("panel.dashboard.copyError"));
    }
  }

  const payableByCurrency = new Map<string, number>();
  for (const commission of commissionsQuery.data ?? []) {
    if (commission.status !== "payable") continue;
    payableByCurrency.set(
      commission.currency,
      (payableByCurrency.get(commission.currency) ?? 0) + Number(commission.commission_amount),
    );
  }

  const statusText = (status: AffiliateMembership["status"]) =>
    t(
      status === "approved"
        ? "affiliates.applicationApproved"
        : status === "rejected"
          ? "affiliates.applicationRejected"
          : status === "suspended"
            ? "affiliates.applicationSuspended"
            : "affiliates.applicationPending",
    );
  const selectedMembership = selectedProduct
    ? membershipsByCatalog.get(selectedProduct.catalog_id)
    : null;
  const selectedLink = selectedProduct
    ? linksByProduct.get(`${selectedProduct.catalog_id}:${selectedProduct.product_id}`)
    : null;
  const selectedSalesUrl =
    selectedProduct && selectedMembership?.status === "approved" && selectedLink
      ? buildStoreAffiliateCheckoutUrl(
          SITE_URL,
          selectedProduct.store_slug,
          selectedProduct.product_id,
          selectedLink.code,
          null,
          !hasProductPriceOptions(selectedProduct),
        )
      : null;

  return (
    <main className="min-h-screen bg-[#0b0c10] text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0b0c10]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a href="/afiliados" className="flex items-center gap-2 font-extrabold tracking-tight">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Handshake className="size-5" />
            </span>
            <span className="hidden sm:inline">Vitrine Criativa</span>
          </a>
          <div className="flex items-center gap-3">
            {user && (
              <button
                type="button"
                onClick={() => void supabase.auth.signOut()}
                className="text-xs font-semibold text-white/60 hover:text-white"
              >
                {t("affiliates.logout")}
              </button>
            )}
            <LanguageSelector />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[90rem] gap-6 px-3 py-6 sm:px-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:py-8">
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-2">
            <div className="mb-5 px-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
                Vitrine Criativa
              </p>
              <h2 className="mt-2 text-lg font-bold">{t("affiliates.title")}</h2>
            </div>
            <a
              href="#marketplace"
              className="flex items-center gap-3 rounded-xl bg-primary/15 px-3 py-3 text-sm font-semibold text-primary"
            >
              <Store className="size-4" />
              {t("affiliates.title")}
            </a>
            {user && (
              <>
                <a
                  href="#affiliate-profile"
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-white/60 hover:bg-white/5 hover:text-white"
                >
                  <BadgeCheck className="size-4" />
                  {t("affiliates.profileTitle")}
                </a>
                <a
                  href="#affiliate-commissions"
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-white/60 hover:bg-white/5 hover:text-white"
                >
                  <Wallet className="size-4" />
                  {t("affiliates.myCommissions")}
                </a>
              </>
            )}
          </div>
        </aside>

        <div className="min-w-0 space-y-6">
          {user && (
            <section
              id="affiliate-profile"
              className="rounded-2xl border border-white/10 bg-[#14161b] p-4 sm:p-5"
            >
              <h1 className="text-xl font-bold">{t("affiliates.profileTitle")}</h1>
              <p className="mt-1 text-sm text-white/55">{user.email}</p>
              {profileQuery.isError ? (
                <p className="mt-4 text-sm text-amber-300">{t("affiliates.errors.migration")}</p>
              ) : (
                <form onSubmit={saveProfile} className="mt-4 grid gap-3 sm:grid-cols-3">
                  <input
                    required
                    value={profileName}
                    onChange={(event) => setProfileName(event.target.value)}
                    placeholder={t("affiliates.name")}
                    aria-label={t("affiliates.name")}
                    className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white placeholder:text-white/35"
                  />
                  <input
                    required
                    value={profilePhone}
                    onChange={(event) => setProfilePhone(event.target.value)}
                    placeholder={t("affiliates.phone")}
                    aria-label={t("affiliates.phone")}
                    className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white placeholder:text-white/35"
                  />
                  <input
                    required
                    value={profilePix}
                    onChange={(event) => setProfilePix(event.target.value)}
                    placeholder={t("affiliates.pixKey")}
                    aria-label={t("affiliates.pixKey")}
                    className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white placeholder:text-white/35"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60 sm:col-span-3 sm:justify-self-end"
                  >
                    {t("affiliates.saveProfile")}
                  </button>
                </form>
              )}
            </section>
          )}

          {!user && !authLoading && (
            <section className="rounded-2xl border border-white/10 bg-[#14161b] p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-primary/15 text-primary">
                  <LogIn className="size-5" />
                </span>
                <div>
                  <h1 className="text-lg font-bold">{t("affiliates.loginTitle")}</h1>
                  <p className="text-xs text-white/55">{t("affiliates.loginHint")}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void signInWithGoogle()}
                className="mt-4 flex w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
              >
                <span aria-hidden className="text-lg font-extrabold text-[#4285f4]">
                  G
                </span>
                {t("affiliates.googleSignIn")}
              </button>
              <div className="my-3 flex items-center gap-3 text-[10px] uppercase tracking-wider text-white/40">
                <span className="h-px flex-1 bg-white/10" />
                {t("affiliates.orEmail")}
                <span className="h-px flex-1 bg-white/10" />
              </div>
              <form onSubmit={signIn} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("affiliates.email")}
                  aria-label={t("affiliates.email")}
                  className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white placeholder:text-white/35"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={t("affiliates.password")}
                  aria-label={t("affiliates.password")}
                  className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white placeholder:text-white/35"
                />
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
                  >
                    {t("affiliates.login")}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !email || password.length < 6}
                    onClick={() => void signUp({ preventDefault: () => {} } as React.FormEvent)}
                    className="rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    {t("affiliates.register")}
                  </button>
                </div>
              </form>
            </section>
          )}

          {payableByCurrency.size > 0 && (
            <section className="flex items-center justify-between rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4">
              <span className="text-sm font-semibold text-emerald-100">
                {t("affiliates.totalPayable")}
              </span>
              <span className="text-right text-xl font-extrabold text-emerald-300">
                {[...payableByCurrency.entries()]
                  .map(([code, amount]) => formatMoney(amount, code))
                  .join(" · ")}
              </span>
            </section>
          )}

          <section
            id="marketplace"
            className="rounded-3xl border border-white/10 bg-[#14161b] p-3 sm:p-5"
          >
            <div className="mb-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-primary">
                Vitrine Criativa
              </p>
              <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">{t("affiliates.title")}</h1>
              <p className="mt-1 text-sm text-white/55">{t("affiliates.subtitle")}</p>
            </div>

            <div className="grid gap-2 sm:grid-cols-[minmax(12rem,1.4fr)_minmax(10rem,1fr)_minmax(10rem,1fr)]">
              <label className="relative">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("affiliates.search")}
                  aria-label={t("affiliates.search")}
                  className="w-full rounded-xl border border-white/10 bg-black/30 py-3 pl-10 pr-3 text-sm text-white placeholder:text-white/35"
                />
              </label>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                aria-label={t("affiliates.categoryAll")}
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white"
              >
                <option value="all">{t("affiliates.categoryAll")}</option>
                {categories.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label={t("affiliates.sort")}
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white"
              >
                <option value="newest">{t("affiliates.newest")}</option>
                <option value="commission">{t("affiliates.commissionHigh")}</option>
                <option value="price">{t("affiliates.productPriceLow")}</option>
              </select>
            </div>

            {productsQuery.isLoading ? (
              <div className="grid min-h-40 place-items-center">
                <Loader2 className="size-6 animate-spin text-primary" />
              </div>
            ) : productsQuery.isError ? (
              <p className="mt-5 rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm text-amber-200">
                {t("affiliates.errors.load")}
              </p>
            ) : visibleProducts.length === 0 ? (
              <p className="mt-5 rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-white/55">
                {t("affiliates.emptyMarketplace")}
              </p>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {visibleProducts.map((product) => {
                  const membership = membershipsByCatalog.get(product.catalog_id);
                  const link = linksByProduct.get(`${product.catalog_id}:${product.product_id}`);
                  const image = product.images?.[0] ?? null;
                  return (
                    <article
                      key={`${product.catalog_id}:${product.product_id}`}
                      className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d0f13] shadow-xl"
                    >
                      <div className="relative aspect-[4/3] bg-black/40">
                        {image ? (
                          <img
                            src={optimizedImageUrl(image, IMAGE_WIDTHS.card) ?? image}
                            alt={product.product_name}
                            loading="lazy"
                            decoding="async"
                            onError={imageFallback(image)}
                            className="size-full object-contain"
                          />
                        ) : (
                          <div className="grid size-full place-items-center text-xs text-white/35">
                            {t("affiliates.noImage")}
                          </div>
                        )}
                        <span className="absolute right-2 top-2 rounded-full bg-emerald-400/15 px-2 py-1 text-[10px] font-bold text-emerald-300">
                          {t("affiliates.commission", { percent: product.commission_percent })}
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col p-3">
                        <p className="line-clamp-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                          {product.store_name}
                        </p>
                        <h2 className="mt-1 line-clamp-2 min-h-10 text-sm font-bold text-white">
                          {product.product_name}
                        </h2>
                        <p className="mt-1 line-clamp-2 min-h-8 text-[11px] leading-relaxed text-white/50">
                          {product.description}
                        </p>
                        {product.category_name && (
                          <span className="mt-2 w-fit max-w-full truncate rounded-full border border-white/10 px-2 py-1 text-[10px] text-white/60">
                            {product.category_name}
                          </span>
                        )}
                        <div className="mt-3 border-t border-white/10 pt-3">
                          <p className="text-[10px] text-white/45">{t("affiliates.earn")}</p>
                          <p className="text-xl font-extrabold text-emerald-300">
                            {formatMoney(
                              (Math.min(...pricesFor(product)) * product.commission_percent) / 100,
                              product.currency,
                            )}
                          </p>
                          <p className="text-[11px] text-white/50">
                            {priceLabel(product)} · {product.commission_percent}%
                          </p>
                        </div>
                        <div className="mt-auto space-y-2 pt-3">
                          <button
                            type="button"
                            onClick={() => setSelectedProduct(product)}
                            className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 px-2 text-xs font-semibold text-white/80 transition hover:border-primary/60 hover:text-white"
                          >
                            <Info className="size-3.5" />
                            {t("affiliates.affiliateArea")}
                          </button>
                          {!user ? (
                            <a
                              href="#"
                              onClick={(event) => {
                                event.preventDefault();
                                document.querySelector("input[type=email]")?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "center",
                                });
                              }}
                              className="flex min-h-10 items-center justify-center rounded-xl bg-primary px-2 text-center text-xs font-bold text-primary-foreground"
                            >
                              {t("affiliates.loginTitle")}
                            </a>
                          ) : !membership || membership.status === "rejected" ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                product.affiliate_approval_mode === "automatic"
                                  ? void obtainAutomaticLink(product)
                                  : void applyToStore(product.catalog_id)
                              }
                              className="min-h-10 w-full rounded-xl bg-primary px-2 text-xs font-bold text-primary-foreground disabled:opacity-50"
                            >
                              {product.affiliate_approval_mode === "automatic"
                                ? t("affiliates.obtainAffiliateLink")
                                : membership
                                  ? t("affiliates.applyAgain")
                                  : t("affiliates.apply")}
                            </button>
                          ) : membership.status === "approved" ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                link
                                  ? void copyExistingLink(product, link)
                                  : void generateOrCopyLink(product)
                              }
                              className="flex min-h-10 w-full items-center justify-center gap-1 rounded-xl bg-primary px-2 text-xs font-bold text-primary-foreground disabled:opacity-50"
                            >
                              <Clipboard className="size-3.5" />
                              {link ? t("affiliates.copyLink") : t("affiliates.generateLink")}
                            </button>
                          ) : (
                            <span className="flex min-h-10 items-center justify-center rounded-xl border border-white/10 px-2 text-center text-[10px] font-semibold text-white/60">
                              {statusText(membership.status)}
                            </span>
                          )}
                          <a
                            href={`${SITE_URL}/c/${product.store_slug}?produto=${product.product_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-center gap-1 text-[10px] font-medium text-white/40 hover:text-white/80"
                          >
                            <ExternalLink className="size-3" />
                            {t("affiliates.productLink")}
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {user && (
            <section
              id="affiliate-commissions"
              className="rounded-2xl border border-white/10 bg-[#14161b] p-4 sm:p-5"
            >
              <h2 className="text-lg font-bold">{t("affiliates.myCommissions")}</h2>
              {commissionsQuery.isLoading ? (
                <Loader2 className="mt-4 size-5 animate-spin text-primary" />
              ) : commissionsQuery.isError ? (
                <p className="mt-3 text-sm text-amber-300">{t("affiliates.errors.migration")}</p>
              ) : (commissionsQuery.data?.length ?? 0) === 0 ? (
                <p className="mt-3 text-sm text-white/50">{t("affiliates.noCommissions")}</p>
              ) : (
                <div className="mt-3 divide-y divide-white/10">
                  {commissionsQuery.data?.map((commission) => (
                    <div
                      key={commission.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {commission.product_name}
                        </p>
                        <p className="mt-1 text-xs text-white/45">
                          {t("affiliates.order")} {commission.order_id.slice(0, 8)} ·{" "}
                          {new Date(commission.created_at).toLocaleDateString()}
                        </p>
                        <p className="mt-1 text-xs text-white/55">
                          {t(
                            commission.status === "payable"
                              ? "affiliates.payable"
                              : commission.status === "paid"
                                ? "affiliates.paid"
                                : commission.status === "void"
                                  ? "affiliates.void"
                                  : commission.status === "review"
                                    ? "affiliates.review"
                                    : "affiliates.pendingPayment",
                          )}
                        </p>
                      </div>
                      <p className="font-bold text-emerald-300">
                        {formatMoney(Number(commission.commission_amount), commission.currency)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75"
          onClick={() => setSelectedProduct(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t("affiliates.detailsTitle")}
            className="flex h-full w-full max-w-[27rem] flex-col border-l border-white/10 bg-[#101216] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                  {t("affiliates.affiliateArea")}
                </p>
                <h2 className="mt-1 truncate text-base font-bold text-white">
                  {t("affiliates.detailsTitle")}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label={t("common.close")}
                className="grid size-9 shrink-0 place-items-center rounded-full border border-white/10 text-white/70 hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <div className="flex items-center gap-3">
                <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-black/40">
                  {selectedProduct.images?.[0] ? (
                    <img
                      src={
                        optimizedImageUrl(selectedProduct.images[0], IMAGE_WIDTHS.thumb) ??
                        selectedProduct.images[0]
                      }
                      alt={selectedProduct.product_name}
                      onError={imageFallback(selectedProduct.images[0])}
                      className="size-full object-contain"
                    />
                  ) : (
                    <div className="grid size-full place-items-center text-[10px] text-white/35">
                      {t("affiliates.noImage")}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[10px] font-bold uppercase tracking-wide text-primary">
                    {selectedProduct.store_name}
                  </p>
                  <h3 className="mt-1 line-clamp-2 font-bold text-white">
                    {selectedProduct.product_name}
                  </h3>
                  <p className="mt-1 text-lg font-extrabold text-white">
                    {priceLabel(selectedProduct)}
                  </p>
                </div>
              </div>

              <section className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-100">
                    {t("affiliates.commissionRate")}
                  </span>
                  <span className="rounded-full bg-emerald-400/15 px-2 py-1 text-xs font-bold text-emerald-300">
                    {selectedProduct.commission_percent}%
                  </span>
                </div>
                <p className="mt-2 text-[10px] text-white/55">{t("affiliates.earn")}</p>
                <p className="text-2xl font-extrabold text-emerald-300">
                  {formatMoney(
                    (Math.min(...pricesFor(selectedProduct)) * selectedProduct.commission_percent) /
                      100,
                    selectedProduct.currency,
                  )}
                </p>
              </section>

              <section className="rounded-xl border border-white/10 bg-black/20 p-3">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-primary">
                  {t("affiliates.productLabel")}
                </h3>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/50">{t("affiliates.productCategory")}</dt>
                    <dd className="text-right font-medium text-white">
                      {selectedProduct.category_name ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/50">{t("affiliates.productType")}</dt>
                    <dd className="text-right font-medium text-white">
                      {t(
                        selectedProduct.product_type === "digital"
                          ? "products.editor.digital"
                          : "products.editor.physical",
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/50">{t("affiliates.productValue")}</dt>
                    <dd className="text-right font-medium text-white">
                      {priceLabel(selectedProduct)}
                    </dd>
                  </div>
                </dl>
                {selectedProduct.description && (
                  <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-white/70">
                    {selectedProduct.description}
                  </p>
                )}
              </section>

              <section className="rounded-xl border border-white/10 bg-black/20 p-3">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-primary">
                  {t("affiliates.attribution")}
                </h3>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/50">{t("affiliates.lastClick")}</dt>
                    <dd className="font-semibold text-white">{t("affiliates.lastClick")}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/50">{t("affiliates.cookieDuration")}</dt>
                    <dd className="font-semibold text-white">
                      {t("affiliates.days", { count: STORE_AFFILIATE_ATTRIBUTION_DAYS })}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/50">{t("affiliates.approvalRequirement")}</dt>
                    <dd className="text-right font-semibold text-white">
                      {t(
                        selectedProduct.affiliate_approval_mode === "automatic"
                          ? "affiliates.automaticReview"
                          : "affiliates.manualReview",
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-primary">
                    {t("affiliates.affiliatePage")}
                  </p>
                  <p className="mt-1 break-all text-[11px] text-white/55">{SITE_URL}/afiliados</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyAffiliateAreaLink()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/75 hover:bg-white/5"
                >
                  <Clipboard className="size-3.5" />
                  {t("affiliates.copyAffiliatePage")}
                </button>
              </section>

              {selectedSalesUrl ? (
                <section className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-primary">
                      {t("affiliates.salesPage")}
                    </p>
                    <p className="mt-1 break-all font-mono text-[10px] text-white/55">
                      {selectedSalesUrl}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void copyExistingLink(selectedProduct, selectedLink!)}
                      className="flex items-center justify-center gap-2 rounded-lg border border-white/10 px-2 py-2 text-xs font-semibold text-white/75 hover:bg-white/5"
                    >
                      <Clipboard className="size-3.5" />
                      {t("affiliates.copySalesPage")}
                    </button>
                    <a
                      href={selectedSalesUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-2 rounded-lg border border-white/10 px-2 py-2 text-xs font-semibold text-white/75 hover:bg-white/5"
                    >
                      <ExternalLink className="size-3.5" />
                      {t("affiliates.openSalesPage")}
                    </a>
                  </div>
                </section>
              ) : selectedMembership?.status === "approved" ? (
                <p className="rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-white/55">
                  {t("affiliates.noSalesLinkYet")}
                </p>
              ) : null}
            </div>

            <footer className="border-t border-white/10 bg-[#101216] p-4">
              {!user ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProduct(null);
                    document.querySelector("input[type=email]")?.scrollIntoView({
                      behavior: "smooth",
                      block: "center",
                    });
                  }}
                  className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground"
                >
                  {t("affiliates.loginTitle")}
                </button>
              ) : !selectedMembership || selectedMembership.status === "rejected" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    selectedProduct.affiliate_approval_mode === "automatic"
                      ? void obtainAutomaticLink(selectedProduct)
                      : void applyToStore(selectedProduct.catalog_id)
                  }
                  className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
                >
                  {selectedProduct.affiliate_approval_mode === "automatic"
                    ? t("affiliates.obtainAffiliateLink")
                    : selectedMembership
                      ? t("affiliates.applyAgain")
                      : t("affiliates.apply")}
                </button>
              ) : selectedMembership.status === "approved" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    selectedLink
                      ? void copyExistingLink(selectedProduct, selectedLink)
                      : void generateOrCopyLink(selectedProduct)
                  }
                  className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
                >
                  {selectedLink ? t("affiliates.copyLink") : t("affiliates.obtainAffiliateLink")}
                </button>
              ) : (
                <p className="rounded-xl border border-white/10 px-4 py-3 text-center text-xs font-semibold text-white/65">
                  {statusText(selectedMembership.status)}
                </p>
              )}
            </footer>
          </aside>
        </div>
      )}
    </main>
  );
}
