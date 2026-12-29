/**
 * Criação segura de pedidos.
 *
 * Substitui o INSERT anônimo direto em `orders`. O navegador envia apenas:
 *   catálogo, itens (id + quantidade + variação), dados do comprador e a
 *   modalidade de entrega escolhida. Preços, frete, moeda, subtotal e total são
 *   recalculados aqui, a partir dos dados oficiais do banco.
 */
import { adminClient, createCheckoutSession, type CatalogRow } from "./db.ts";
import { isValidEmail, normalizeEmail } from "../digital_delivery_pure.ts";
import {
  priceCart,
  computeTotals,
  percentageDiscountMinor,
  quoteProductCoupon,
  type CartItemInput,
  type OfficialProduct,
  type PricedItem,
} from "./pricing.ts";
import { fromMinorUnits, resolveStoreCurrency, toMinorUnits } from "../../../../src/lib/currency.ts";
import { notifySellerNewOrder } from "../seller_notifications.ts";

export type SecureOrderInput = {
  catalogId: string;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  note?: string | null;
  items: CartItemInput[];
  deliveryMethod?: string | null;
  shippingZip?: string | null;
  shippingService?: string | null;
  affiliateRef?: string | null;
  affiliateClickId?: string | null;
  couponCode?: string | null;
  /** Modalidade de pagamento usada por fluxos manuais (ex.: Pix manual). */
  paymentMethod?: "pix_manual" | null;
  address?: {
    street?: string | null;
    number?: string | null;
    complement?: string | null;
    district?: string | null;
    city?: string | null;
    state?: string | null;
  } | null;
};

export type SecureOrderResult =
  | {
      ok: true;
      orderId: string;
      checkoutToken: string;
      currency: string;
      subtotal: number;
      shippingCost: number;
      discount: number;
      total: number;
      couponCode: string | null;
      couponPercent: number | null;
      items: PricedItem[];
      catalog: { id: string; slug: string; storeName: string; whatsapp: string | null };
    }
  | { ok: false; status: number; code: string; error: string };

const MAX_NAME = 120;
const MAX_NOTE = 1000;
const AFFILIATE_CODE_RE = /^[A-F0-9]{8}$/i;
const AFFILIATE_CLICK_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STORE_AFFILIATE_LINK_RE = /^[a-f0-9]{32}$/i;
const STORE_AFFILIATE_ATTRIBUTION_MS = 30 * 24 * 60 * 60 * 1000;

function secureStoreAffiliateAttribution(item: CartItemInput | undefined) {
  const linkCode = String(item?.affiliate_link_code ?? "").trim().toLowerCase();
  const capturedAt = Date.parse(String(item?.affiliate_link_clicked_at ?? ""));
  const now = Date.now();
  if (
    !STORE_AFFILIATE_LINK_RE.test(linkCode) ||
    !Number.isFinite(capturedAt) ||
    capturedAt > now + 5 * 60 * 1000 ||
    capturedAt < now - STORE_AFFILIATE_ATTRIBUTION_MS
  ) {
    return {};
  }
  return {
    affiliate_link_code: linkCode,
    affiliate_link_clicked_at: new Date(capturedAt).toISOString(),
  };
}

type CouponQuote =
  | {
      ok: true;
      id: string;
      code: string;
      percent: number | null;
      discountMinor: number;
      discount: number;
      eligibleItemIndexes: number[];
      codesByItemIndex: string[];
    }
  | { ok: false; status: number; code: string; error: string };

function normalizeCouponCode(value: unknown): string {
  return String(value ?? "").trim().toUpperCase();
}

async function couponQuote(
  catalogId: string,
  rawCode: unknown,
  rawCustomerPhone: unknown,
  products: OfficialProduct[],
  items: PricedItem[],
  requestedItems: CartItemInput[],
  currency: string,
): Promise<CouponQuote> {
  const requestedCodesByItemIndex = items.map((_, index) =>
    normalizeCouponCode(requestedItems[index]?.coupon_code || rawCode),
  );
  const codesByItemIndex = items.map(() => "");
  const requestedCodes = [...new Set(requestedCodesByItemIndex.filter(Boolean))];
  if (requestedCodes.length === 0) {
    return {
      ok: true,
      id: "",
      code: "",
      percent: 0,
      discountMinor: 0,
      discount: 0,
      eligibleItemIndexes: [],
      codesByItemIndex,
    };
  }

  const admin = adminClient();
  const productIds = [...new Set(items.map((item) => item.product_id))];
  const { data: couponRows, error: couponError } = await admin
    .from("product_coupons")
    .select("id,product_id,code,discount_percent,price_option_id,hidden,active")
    .eq("catalog_id", catalogId)
    .in("code", requestedCodes)
    .in("product_id", productIds);

  if (
    couponError &&
    (couponError.code === "42P01" ||
      couponError.code === "PGRST205" ||
      /product_coupons/i.test(couponError.message ?? ""))
  ) {
    // Before the additive migration is applied, preserve the existing single
    // product coupon path instead of silently dropping that discount.
    if (requestedCodes.length !== 1) {
      return {
        ok: false,
        status: 400,
        code: "invalid_coupon",
        error: "Cupom inválido ou indisponível.",
      };
    }
    const legacy = quoteProductCoupon(products, items, requestedCodes[0]!, currency);
    if (!legacy.ok) {
      return {
        ok: false,
        status: 400,
        code: "invalid_coupon",
        error: "Cupom inválido ou indisponível.",
      };
    }
    const legacyCodes = items.map((_, index) =>
      legacy.eligibleItemIndexes.includes(index) ? requestedCodes[0]! : "",
    );
    return {
      ok: true,
      id: "",
      code: requestedCodes[0]!,
      percent: legacy.percent,
      discountMinor: legacy.discountMinor,
      discount: fromMinorUnits(legacy.discountMinor, currency),
      eligibleItemIndexes: legacy.eligibleItemIndexes,
      codesByItemIndex: legacyCodes,
    };
  }

  if (couponError) {
    return {
      ok: false,
      status: 503,
      code: "coupon_unavailable",
      error: "Não foi possível verificar o cupom agora.",
    };
  }

  const hiddenCouponIds = (couponRows ?? [])
    .filter((coupon) => coupon.hidden && coupon.active)
    .map((coupon) => coupon.id);
  const allowedHiddenIds = new Set<string>();
  const normalizedPhone = normalizeCouponPhone(String(rawCustomerPhone ?? ""));
  if (hiddenCouponIds.length > 0 && normalizedPhone) {
    const { data: allowedRows, error: allowlistError } = await admin
      .from("product_coupon_customers")
      .select("coupon_id")
      .eq("catalog_id", catalogId)
      .eq("phone_normalized", normalizedPhone)
      .in("coupon_id", hiddenCouponIds);
    if (allowlistError) {
      return {
        ok: false,
        status: 503,
        code: "coupon_unavailable",
        error: "Não foi possível verificar o cupom agora.",
      };
    }
    for (const row of allowedRows ?? []) allowedHiddenIds.add(row.coupon_id);
  }

  const productsById = new Map(products.map((product) => [product.id, product]));
  const rowsByProductAndCode = new Map(
    (couponRows ?? []).map((row) => [`${row.product_id}:${normalizeCouponCode(row.code)}`, row]),
  );
  const discountByIndex = new Map<number, number>();
  const eligibleItemIndexes: number[] = [];
  const appliedCodes: string[] = [];

  for (const [index, item] of items.entries()) {
    const code = requestedCodesByItemIndex[index];
    if (!code) continue;
    const row = rowsByProductAndCode.get(`${item.product_id}:${code}`);
    const product = productsById.get(item.product_id);
    const explicitItemCode = normalizeCouponCode(requestedItems[index]?.coupon_code);
    let percent: number | null = null;

    if (row) {
      if (!row.active) {
        if (explicitItemCode) {
          return {
            ok: false,
            status: 400,
            code: "invalid_coupon",
            error: "Cupom inválido ou indisponível.",
          };
        }
        continue;
      }
      if (row.price_option_id && row.price_option_id !== item.price_option_id) {
        continue;
      }
      if (row.hidden && !allowedHiddenIds.has(row.id)) {
        if (explicitItemCode) {
          return {
            ok: false,
            status: 400,
            code: "invalid_coupon",
            error: "Cupom inválido ou indisponível.",
          };
        }
        continue;
      }
      percent = Number(row.discount_percent);
    } else if (
      product?.coupon_active &&
      normalizeCouponCode(product.coupon_code) === code &&
      (!product.coupon_price_option_id ||
        product.coupon_price_option_id === item.price_option_id)
    ) {
      // Compatibility for an older product coupon that was not backfilled.
      percent = Number(product.coupon_discount_percent);
    } else if (!explicitItemCode) {
      // A legacy/global code may belong to only one product in the cart.
      continue;
    }

    if (!Number.isInteger(percent) || percent! < 1 || percent! > 90) {
      return {
        ok: false,
        status: 400,
        code: "invalid_coupon",
        error: "Cupom inválido ou indisponível.",
      };
    }

    const lineMinor = toMinorUnits(item.line_total, currency);
    const lineDiscount = percentageDiscountMinor(lineMinor, percent!);
    if (lineDiscount <= 0) {
      return {
        ok: false,
        status: 400,
        code: "invalid_coupon",
        error: "Cupom inválido ou indisponível.",
      };
    }
    discountByIndex.set(index, lineDiscount);
    eligibleItemIndexes.push(index);
    codesByItemIndex[index] = code;
    appliedCodes.push(code);
  }

  if (eligibleItemIndexes.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "invalid_coupon",
      error: "Cupom inválido ou indisponível.",
    };
  }

  const discountMinor = [...discountByIndex.values()].reduce((sum, value) => sum + value, 0);
  const appliedPercentages = eligibleItemIndexes.map((index) => {
    const code = codesByItemIndex[index];
    const row = rowsByProductAndCode.get(`${items[index]!.product_id}:${code}`);
    return row
      ? Number(row.discount_percent)
      : Number(productsById.get(items[index]!.product_id)?.coupon_discount_percent ?? 0);
  });
  const percentages = [...new Set(appliedPercentages)];

  return {
    ok: true,
    id: "",
    code: [...new Set(appliedCodes)].join(", "),
    percent: percentages.length === 1 ? percentages[0]! : null,
    discountMinor,
    discount: fromMinorUnits(discountMinor, currency),
    eligibleItemIndexes,
    codesByItemIndex,
  };
}

function normalizeCouponPhone(value: string): string {
  const phone = digits(value);
  return phone.startsWith("55") && (phone.length === 12 || phone.length === 13)
    ? phone.slice(2)
    : phone;
}

/** Prévia pública do cupom: produtos e preços são sempre lidos do banco. */
export async function previewCoupon(input: {
  catalogId: string;
  items: CartItemInput[];
  couponCode: string;
  customerPhone?: string | null;
}) {
  const admin = adminClient();
  const { data: catalog } = await admin
    .from("catalogs")
    .select("id, currency")
    .eq("id", input.catalogId)
    .maybeSingle();
  if (!catalog) {
    return { ok: false as const, status: 404, code: "catalog_not_found", error: "Loja não encontrada." };
  }
  const currency = resolveStoreCurrency(catalog.currency);
  const ids = (input.items ?? [])
    .map((item) => String(item.product_id ?? item.productId ?? "").trim())
    .filter(Boolean);
  if (!ids.length) {
    return { ok: false as const, status: 400, code: "empty_cart", error: "O carrinho está vazio." };
  }
  const { data: products, error } = await admin
    .from("products")
    .select("id, catalog_id, name, price, sale_price, price_options, variations, available, product_type, weight_grams, length_cm, width_cm, height_cm, images, coupon_active, coupon_code, coupon_discount_percent, coupon_price_option_id")
    .eq("catalog_id", input.catalogId)
    .in("id", Array.from(new Set(ids)));
  if (error) {
    return { ok: false as const, status: 503, code: "products_unavailable", error: "Não foi possível validar o carrinho." };
  }
  const priced = priceCart((products ?? []) as OfficialProduct[], input.items, currency);
  if (!priced.ok) {
    return { ok: false as const, status: 400, code: priced.code, error: priced.error };
  }
  const quote = await couponQuote(
    input.catalogId,
    input.couponCode,
    input.customerPhone,
    (products ?? []) as OfficialProduct[],
    priced.items,
    input.items,
    currency,
  );
  if (!quote.ok) return quote;
  if (!quote.code) {
    return { ok: false as const, status: 400, code: "invalid_coupon", error: "Informe um cupom válido." };
  }
  return {
    ok: true as const,
    coupon_code: quote.code,
    discount_percent: quote.percent,
    discount_amount: quote.discount,
    subtotal: priced.subtotal,
  };
}

function digits(value: string | null | undefined): string {
  return String(value ?? "").replace(/\D/g, "");
}

function cleanText(value: string | null | undefined, max: number): string | null {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

type QuoteItem = {
  product_type?: string | null;
  weight_grams?: number | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  quantity: number;
  unit_price?: number;
};

/** Re-cota o frete no backend (nunca confia no valor enviado pelo navegador). */
async function reQuoteShipping(input: {
  catalogId: string;
  destinationZip: string;
  items: QuoteItem[];
  includeDigital?: boolean;
}): Promise<{ ok: true; quotes: Array<{ serviceId: string; name: string; price: number; delivery_min: number | null; delivery_text: string | null }> } | { ok: false; error: string }> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return { ok: false, error: "Serviço de frete indisponível." };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    const res = await fetch(`${supabaseUrl}/functions/v1/melhor-envio?action=quote`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        catalog_id: input.catalogId,
        destination_zip: input.destinationZip,
        items: input.items,
        include_digital: input.includeDigital === true,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return {
        ok: false,
        error:
          data?.error ||
          "Não foi possível confirmar o frete agora. Tente novamente em instantes.",
      };
    }
    const quotes = Array.isArray(data.quotes)
      ? data.quotes.map((q: Record<string, unknown>) => ({
          serviceId: String(q.serviceId ?? ""),
          name: String(q.name ?? ""),
          price: Number(q.price ?? 0),
          delivery_min: q.delivery_min == null ? null : Number(q.delivery_min),
          delivery_text: (q.delivery_text as string | null) ?? null,
        }))
      : [];
    return { ok: true, quotes };
  } catch (error) {
    console.error("[orders] re-quote falhou", (error as Error).message);
    return {
      ok: false,
      error: "Não foi possível confirmar o frete agora. Tente novamente em instantes.",
    };
  }
}

export async function createSecureOrder(input: SecureOrderInput): Promise<SecureOrderResult> {
  const admin = adminClient();

  const { data: catalogData } = await admin
    .from("catalogs")
    .select("id, user_id, slug, store_name, whatsapp, currency, payment_methods, delivery_methods, shipping_origin_zip")
    .eq("id", input.catalogId)
    .maybeSingle();
  const catalog = catalogData as CatalogRow | null;
  if (!catalog) {
    return { ok: false, status: 404, code: "catalog_not_found", error: "Loja não encontrada." };
  }

  const currency = resolveStoreCurrency(catalog.currency);
  const customerName = cleanText(input.customerName, MAX_NAME);
  if (!customerName) {
    return { ok: false, status: 400, code: "missing_customer_name", error: "Informe seu nome para continuar." };
  }
  const customerPhone = cleanText(input.customerPhone, 40);
  const customerPhoneDigits = digits(customerPhone);
  if (customerPhoneDigits.length < 10 || customerPhoneDigits.length > 13) {
    return {
      ok: false,
      status: 400,
      code: "invalid_customer_phone",
      error: "Informe um número de WhatsApp válido para continuar.",
    };
  }

  const requestedIds = (input.items ?? [])
    .map((item) => String(item.product_id ?? item.productId ?? "").trim())
    .filter(Boolean);
  if (requestedIds.length === 0) {
    return { ok: false, status: 400, code: "empty_cart", error: "O carrinho está vazio." };
  }

  const { data: productsData, error: productsError } = await admin
    .from("products")
    .select("id, catalog_id, name, price, sale_price, price_options, variations, available, product_type, weight_grams, length_cm, width_cm, height_cm, images, coupon_active, coupon_code, coupon_discount_percent, coupon_price_option_id")
    .eq("catalog_id", catalog.id)
    .in("id", Array.from(new Set(requestedIds)));
  if (productsError) {
    return { ok: false, status: 500, code: "products_unavailable", error: "Não foi possível validar os produtos." };
  }

  const priced = priceCart((productsData ?? []) as OfficialProduct[], input.items ?? [], currency);
  if (!priced.ok) {
    return { ok: false, status: 400, code: priced.code, error: priced.error };
  }

  const coupon = await couponQuote(
    catalog.id,
    input.couponCode,
    customerPhone,
    (productsData ?? []) as OfficialProduct[],
    priced.items,
    input.items ?? [],
    currency,
  );
  if (!coupon.ok) return coupon;

  // E-mail é obrigatório para entrega digital; em pedidos somente físicos,
  // fica opcional e não impede a criação do pedido.
  const customerEmail = normalizeEmail(String(input.customerEmail ?? ""));
  const hasDigitalProduct = priced.items.some((item) => item.product_type === "digital");
  if ((hasDigitalProduct && !customerEmail) || (customerEmail && !isValidEmail(customerEmail))) {
    return {
      ok: false,
      status: 400,
      code: "invalid_customer_email",
      error: hasDigitalProduct
        ? "Informe um e-mail válido para receber a entrega digital."
        : "Informe um e-mail válido.",
    };
  }

  // ── Entrega ──────────────────────────────────────────────────────────────
  const deliveryMethods = Array.isArray(catalog.delivery_methods)
    ? (catalog.delivery_methods as string[])
    : [];
  const deliveryMethod = cleanText(input.deliveryMethod, 40);
  /** Carrinho só com itens digitais pode ser entregue por e-mail sem configurar a loja. */
  const orderAllDigital =
    priced.items.length > 0 && priced.items.every((item) => item.product_type === "digital");

  let shippingMinor = 0;
  let shippingService: string | null = null;
  let shippingServiceName: string | null = null;
  let shippingEtaDays: number | null = null;
  let shippingEtaText: string | null = null;
  let shippingZip: string | null = null;

  if (deliveryMethod) {
    if (deliveryMethod === "digital_email" && !orderAllDigital) {
      return {
        ok: false,
        status: 400,
        code: "invalid_delivery_method",
        error: "A entrega por e-mail está disponível somente para pedidos com produtos digitais.",
      };
    }
    if (!deliveryMethods.includes(deliveryMethod)) {
      /**
       * O checkout oferece frete automaticamente para produtos físicos quando
       * a loja conectou o Melhor Envio, mesmo que "Envio" não esteja marcado
       * em `delivery_methods`. Aceitamos a modalidade nesse caso — desde que
       * a conta realmente esteja conectada. A cotação oficial abaixo ainda
       * valida CEP, serviço, pesos e dimensões antes de gravar o pedido.
       */
      const meEnabled =
        deliveryMethod === "melhor_envio" &&
        (await admin
          .from("melhor_envio_accounts")
          .select("connected")
          .eq("catalog_id", catalog.id)
          .maybeSingle()
          .then(({ data }) => !!data?.connected));
      /** A entrega por e-mail é oferecida pelo checkout para carrinhos digitais. */
      const digitalEmailEnabled = deliveryMethod === "digital_email" && orderAllDigital;
      if (!meEnabled && !digitalEmailEnabled) {
        return {
          ok: false,
          status: 400,
          code: "invalid_delivery_method",
          error: "Modalidade de entrega não disponível nesta loja.",
        };
      }
    }
    if (deliveryMethod === "melhor_envio") {
      const physical = priced.items.filter((item) => item.product_type !== "digital");
      // Lojas que marcaram "Envio" podem cobrar frete mesmo em carrinho só de
      // itens digitais (material impresso, por exemplo). O volume padrão é
      // aplicado pela Edge Function de frete.
      const digitalOnlyShipping = physical.length === 0 && deliveryMethods.includes("melhor_envio");
      const zip = digits(input.shippingZip).slice(0, 8);
      if (physical.length > 0 || digitalOnlyShipping) {
        if (zip.length !== 8) {
          return { ok: false, status: 400, code: "invalid_zip", error: "Informe um CEP válido para o envio." };
        }
        const requestedService = cleanText(input.shippingService, 60);
        if (!requestedService) {
          return { ok: false, status: 400, code: "missing_shipping_service", error: "Escolha uma modalidade de envio." };
        }
        const requote = await reQuoteShipping({
          catalogId: catalog.id,
          destinationZip: zip,
          includeDigital: digitalOnlyShipping,
          items: priced.items.map((item) => ({
            product_type: item.product_type,
            weight_grams: item.weight_grams,
            length_cm: item.length_cm,
            width_cm: item.width_cm,
            height_cm: item.height_cm,
            quantity: item.quantity,
            unit_price: item.unitPrice,
          })),
        });
        if (!requote.ok) {
          return { ok: false, status: 502, code: "shipping_unavailable", error: requote.error };
        }
        const chosen =
          requote.quotes.find((q) => q.serviceId === requestedService) ??
          requote.quotes.find((q) => q.name === requestedService) ??
          null;
        if (!chosen) {
          return {
            ok: false,
            status: 409,
            code: "shipping_changed",
            error: "O valor do frete mudou. Recalcule o frete e tente novamente.",
          };
        }
        shippingMinor = toMinorUnits(chosen.price, currency);
        shippingService = chosen.serviceId;
        shippingServiceName = chosen.name;
        shippingEtaDays = chosen.delivery_min;
        shippingEtaText = chosen.delivery_text;
        shippingZip = zip;
      } else {
        shippingZip = zip.length === 8 ? zip : null;
      }
    }
  }

  const totals = computeTotals({
    currency,
    subtotalMinor: priced.subtotal_minor,
    shippingMinor,
    discountMinor: coupon.discountMinor,
  });

  const address = input.address ?? null;
  const affiliateRef = String(input.affiliateRef ?? "").trim().toUpperCase();
  const affiliateClickId = String(input.affiliateClickId ?? "").trim().toLowerCase();
  const attribution = AFFILIATE_CODE_RE.test(affiliateRef)
    ? {
        affiliate_ref: affiliateRef,
        ...(AFFILIATE_CLICK_RE.test(affiliateClickId)
          ? { affiliate_click_id: affiliateClickId }
          : {}),
      }
    : {};
  const insertPayload = {
    catalog_id: catalog.id,
    customer_name: customerName,
    customer_phone: customerPhone,
    customer_email: customerEmail || null,
    items: priced.items.map((item, index) => ({
      ...item,
      coupon_eligible: coupon.eligibleItemIndexes.includes(index),
      coupon_code: coupon.codesByItemIndex[index] || null,
      ...secureStoreAffiliateAttribution(input.items?.[index]),
    })),
    note: cleanText(input.note, MAX_NOTE),
    subtotal: totals.subtotal,
    coupon_id: coupon.id || null,
    coupon_code: coupon.code || null,
    discount_amount: totals.discount,
    total: totals.total,
    status: "novo",
    payment_status: "pending",
    ...(input.paymentMethod ? { payment_method: input.paymentMethod } : {}),
    currency,
    delivery_method: deliveryMethod,
    shipping_zip: shippingZip,
    shipping_service: shippingService,
    shipping_service_name: shippingServiceName,
    shipping_cost: totals.shipping > 0 ? totals.shipping : null,
    shipping_eta_days: shippingEtaDays,
    shipping_eta_text: shippingEtaText,
    customer_street: cleanText(address?.street, 160),
    customer_number: cleanText(address?.number, 20),
    customer_complement: cleanText(address?.complement, 120),
    customer_district: cleanText(address?.district, 80),
    customer_city: cleanText(address?.city, 80),
    customer_state: cleanText(address?.state, 40),
    ...attribution,
  };

  let { data: order, error: orderError } = await admin
    .from("orders")
    .insert(insertPayload)
    .select("id")
    .maybeSingle();

  // Implantação segura em etapas: se o app atualizar antes da migration, o
  // pedido continua sendo gravado normalmente, embora sem atribuição naquele
  // pedido. A migration adiciona somente essas duas colunas opcionais.
  if (
    orderError &&
    "affiliate_ref" in attribution &&
    (orderError.code === "42703" || orderError.code === "PGRST204") &&
    /affiliate_(ref|click_id)/i.test(orderError.message ?? "")
  ) {
    const legacyPayload = { ...insertPayload } as Record<string, unknown>;
    delete legacyPayload.affiliate_ref;
    delete legacyPayload.affiliate_click_id;
    ({ data: order, error: orderError } = await admin
      .from("orders")
      .insert(legacyPayload as never)
      .select("id")
      .maybeSingle());
    console.warn("[orders] referral fields unavailable until migration is applied");
  }

  if (orderError || !order) {
    const insertFailure = `${orderError?.message ?? ""} ${orderError?.details ?? ""}`;
    if (insertFailure.includes("VC_STOCK_INSUFFICIENT")) {
      return {
        ok: false,
        status: 409,
        code: "stock_insufficient",
        error: "A quantidade disponível mudou. Ajuste a quantidade no carrinho e tente novamente.",
      };
    }
    if (insertFailure.includes("VC_PRODUCT_UNAVAILABLE")) {
      return {
        ok: false,
        status: 409,
        code: "product_unavailable",
        error: "Um produto do pedido não está mais disponível.",
      };
    }
    console.error("[orders] insert", orderError?.message);
    return {
      ok: false,
      status: 500,
      code: "order_insert_failed",
      error: "Não foi possível registrar o pedido. Tente novamente.",
    };
  }

  const orderId = order.id as string;
  // Best-effort: falha no e-mail nunca impede a criação do pedido.
  await notifySellerNewOrder(orderId);

  let checkoutToken = "";
  try {
    checkoutToken = await createCheckoutSession(orderId, catalog.id);
  } catch (error) {
    console.error("[orders] checkout session", (error as Error).message);
    return {
      ok: false,
      status: 500,
      code: "checkout_session_failed",
      error: "Pedido registrado, mas o pagamento não pôde ser iniciado. Tente novamente.",
    };
  }

  return {
    ok: true,
    orderId,
    checkoutToken,
    currency,
    subtotal: totals.subtotal,
    shippingCost: totals.shipping,
    discount: totals.discount,
    total: totals.total,
    couponCode: coupon.code || null,
    couponPercent: coupon.percent || null,
    items: priced.items,
    catalog: {
      id: catalog.id,
      slug: catalog.slug,
      storeName: catalog.store_name,
      whatsapp: catalog.whatsapp,
    },
  };
}

export { fromMinorUnits };
