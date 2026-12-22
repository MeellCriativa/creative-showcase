import { supabase } from "@/integrations/supabase/client";

/**
 * Cliente da camada de pagamentos (Etapa 2).
 *
 * Nenhum token de provedor chega ao navegador: as respostas trazem apenas
 * identificadores mascarados, status e capacidades. Toda criação de pedido e
 * pagamento acontece no backend, que recalcula preços e frete.
 */

export const PAYMENTS_FUNCTIONS_URL = `${import.meta.env["VITE_SUPABASE_URL"]}/functions/v1`;

export type PaymentProviderKey = "paypal" | "mercadopago";

export type PaymentConnectionStatus = "pending" | "connected" | "expired" | "revoked" | "error";

export type PaymentConnectionView = {
  provider: PaymentProviderKey;
  label: string;
  configured: boolean;
  connected: boolean;
  enabled: boolean;
  status: PaymentConnectionStatus;
  environment: string;
  accountIdMasked: string | null;
  accountLabel: string | null;
  currency: string | null;
  currencySupported: boolean;
  currencyMessage: string | null;
  capabilities: Record<string, unknown>;
  connectedAt: string | null;
  lastVerifiedAt: string | null;
  needsReconnect: boolean;
  setupMessage: string | null;
};

export type PublicPaymentMethod = {
  provider: PaymentProviderKey;
  label: string;
  currency: string;
};

/**
 * Operação de reembolso pendente, do ponto de vista do painel (F-01).
 *
 * Vem do SERVIDOR (`pending_refunds`), não do navegador: depois de reload,
 * logout ou timeout o painel retoma exatamente a mesma operação — nunca cria
 * uma nova chave de idempotência para o mesmo dinheiro.
 */
export type PendingRefundView = {
  id: string;
  operation_id: string | null;
  amount: number;
  status: string;
  provider_refund_id: string | null;
  /** `true` quando o provedor já reconheceu o reembolso (aguarda confirmação). */
  provider_acknowledged: boolean;
  created_at: string;
};

export type PaymentTransaction = {
  id: string;
  order_id: string;
  provider: PaymentProviderKey;
  status: string;
  currency: string;
  amount: number;
  captured_amount: number;
  refunded_amount: number;
  created_at: string;
  updated_at: string;
  pending_refunds?: PendingRefundView[];
};

export type ApiResult<T> = T & { success: boolean; error?: string; code?: string };

async function authHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return {
    Authorization: `Bearer ${session?.access_token ?? ""}`,
    apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? "",
    "Content-Type": "application/json",
  };
}

async function call<T>(
  action: string,
  options: { method?: "GET" | "POST"; body?: Record<string, unknown>; query?: Record<string, string>; auth?: boolean } = {},
): Promise<ApiResult<T>> {
  const method = options.method ?? "POST";
  const params = new URLSearchParams({ action, ...(options.query ?? {}) });
  const headers = options.auth === false
    ? {
        apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? "",
        "Content-Type": "application/json",
      }
    : await authHeaders();

  let res: Response;
  try {
    res = await fetch(`${PAYMENTS_FUNCTIONS_URL}/payments?${params.toString()}`, {
      method,
      headers,
      ...(method === "POST" ? { body: JSON.stringify(options.body ?? {}) } : {}),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[payments] fetch falhou (${action}):`, error);
    return { success: false, error: `Erro de rede ao chamar o servidor. (${message})` } as ApiResult<T>;
  }

  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    return {
      success: false,
      error: `Resposta inválida do servidor (status ${res.status}).`,
    } as ApiResult<T>;
  }

  if (!res.ok || data["success"] === false) {
    return {
      success: false,
      error: String(data["error"] ?? `Falha na operação (status ${res.status}).`),
      code: data["code"] ? String(data["code"]) : undefined,
      ...data,
    } as ApiResult<T>;
  }
  return data as ApiResult<T>;
}

/* ── Comprador (público) ─────────────────────────────────────────────── */

export type MethodsResult = {
  catalog_id: string;
  currency: string;
  methods: PublicPaymentMethod[];
};

export function listPaymentMethods(input: { catalogId?: string; slug?: string }) {
  return call<MethodsResult>("methods", {
    method: "GET",
    auth: false,
    query: {
      ...(input.catalogId ? { catalog_id: input.catalogId } : {}),
      ...(input.slug ? { slug: input.slug } : {}),
    },
  });
}

export type CreateOrderItem = {
  product_id: string;
  quantity: number;
  variation?: string | null;
  /** Opção de preço validada contra o catálogo oficial pelo servidor. */
  price_option_id?: string | null;
};

export type CreateOrderResult = {
  order_id: string;
  checkout_token: string;
  currency: string;
  subtotal: number;
  shipping_cost: number;
  discount_amount: number;
  coupon_code: string | null;
  coupon_percent: number | null;
  total: number;
  items: Array<Record<string, unknown>>;
  store: { id: string; slug: string; storeName: string; whatsapp: string | null };
  payment_methods: PublicPaymentMethod[];
};

export function createSecureOrder(input: {
  catalogId: string;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  note?: string | null;
  items: CreateOrderItem[];
  deliveryMethod?: string | null;
  shippingZip?: string | null;
  shippingService?: string | null;
  affiliateRef?: string | null;
  affiliateClickId?: string | null;
  metaAttribution?: Record<string, string | undefined> | null;
  couponCode?: string | null;
  address?: Record<string, string | null> | null;
}) {
  return call<CreateOrderResult>("create_order", {
    auth: false,
    body: {
      catalog_id: input.catalogId,
      customer_name: input.customerName,
      customer_phone: input.customerPhone ?? null,
      customer_email: input.customerEmail ?? null,
      note: input.note ?? null,
      items: input.items,
      delivery_method: input.deliveryMethod ?? null,
      shipping_zip: input.shippingZip ?? null,
      shipping_service: input.shippingService ?? null,
      ...(input.affiliateRef ? { affiliate_ref: input.affiliateRef } : {}),
      ...(input.affiliateClickId ? { affiliate_click_id: input.affiliateClickId } : {}),
      ...(input.metaAttribution ? { meta_attribution: input.metaAttribution } : {}),
      ...(input.couponCode ? { coupon_code: input.couponCode } : {}),
      address: input.address ?? null,
    },
  });
}

export function validateCoupon(input: {
  catalogId: string;
  couponCode: string;
  items: CreateOrderItem[];
}) {
  return call<{
    coupon_code: string;
    discount_percent: number | null;
    discount_amount: number;
    subtotal: number;
  }>("validate_coupon", {
    auth: false,
    body: {
      catalog_id: input.catalogId,
      coupon_code: input.couponCode,
      items: input.items,
    },
  });
}

export type CreatePaymentResult = {
  provider: PaymentProviderKey;
  checkout_url: string;
  transaction_id: string | null;
  status: string;
  currency: string;
  total: number;
  /**
   * `true` quando o backend reaproveitou uma cobrança ainda ativa do pedido
   * (clique duplo, retry, outra aba). Nesse caso a URL é a mesma de antes.
   */
  reused?: boolean;
};

export function createPayment(input: {
  orderId: string;
  checkoutToken: string;
  provider: PaymentProviderKey;
  returnUrl?: string;
  cancelUrl?: string;
}) {
  return call<CreatePaymentResult>("create_payment", {
    auth: false,
    body: {
      order_id: input.orderId,
      checkout_token: input.checkoutToken,
      provider: input.provider,
      ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
      ...(input.cancelUrl ? { cancel_url: input.cancelUrl } : {}),
    },
  });
}

export type PaymentStatusResult = {
  order_id: string;
  total: number;
  currency: string;
  payment_status: string;
  paid_amount: number | null;
  payment_provider: PaymentProviderKey | null;
  transaction_id: string | null;
  /** `true` quando esta consulta disparou uma captura oficial (PayPal). */
  captured: boolean;
  /** Pagamento concluído (não precisa mais esperar o webhook). */
  settled: boolean;
  /** Pagamento recusado/cancelado — o comprador deve refazer o pedido. */
  failed: boolean;
};

/**
 * Consulta o estado financeiro do pedido.
 *
 * `refresh: true` pede uma verificação oficial ao provedor (usado quando o
 * comprador volta do checkout): sem isso, ele poderia ver "aguardando" até o
 * webhook chegar.
 */
export function getPaymentStatus(input: {
  orderId: string;
  checkoutToken: string;
  refresh?: boolean;
}) {
  return call<PaymentStatusResult>("payment_status", {
    method: "GET",
    auth: false,
    query: {
      order_id: input.orderId,
      token: input.checkoutToken,
      ...(input.refresh ? { refresh: "1" } : {}),
    },
  });
}

/* ── Vendedor (autenticado) ──────────────────────────────────────────── */

export type ProviderStatusResult = {
  currency: string;
  encryption_configured: boolean;
  environment: string;
  providers: PaymentConnectionView[];
};

export function getProviderStatus(catalogId: string) {
  return call<ProviderStatusResult>("status", {
    method: "GET",
    query: { catalog_id: catalogId },
  });
}

export function connectProvider(catalogId: string, provider: PaymentProviderKey) {
  return call<{ url: string; provider: PaymentProviderKey }>("connect", {
    body: { catalog_id: catalogId, provider },
  });
}

/**
 * M3: desconectar SEMPRE remove a conexão local. `remoteRevoked` só é `true`
 * quando o provedor confirmou; caso contrário o vendedor precisa revogar o
 * aplicativo na própria conta (nunca exibimos texto cru do provedor).
 */
export type PaymentRevocationView = {
  remoteRevoked: boolean;
  manualRequired: boolean;
  reason?: string;
};

export function disconnectProvider(catalogId: string, provider: PaymentProviderKey) {
  return call<{ revocation?: PaymentRevocationView }>("disconnect", {
    body: { catalog_id: catalogId, provider },
  });
}

export function verifyProvider(catalogId: string, provider: PaymentProviderKey) {
  return call<{ verified: boolean; connection?: PaymentConnectionView }>("verify", {
    body: { catalog_id: catalogId, provider },
  });
}

export function setProviderEnabled(
  catalogId: string,
  provider: PaymentProviderKey,
  enabled: boolean,
) {
  return call<{ connection: PaymentConnectionView }>("set_enabled", {
    body: { catalog_id: catalogId, provider, enabled },
  });
}

export function listTransactions(catalogId: string) {
  return call<{ transactions: PaymentTransaction[] }>("transactions", {
    method: "GET",
    query: { catalog_id: catalogId },
  });
}

/**
 * Identificador de uma operação de reembolso (R-01).
 *
 * Cada tentativa NOVA recebe um id; retries da mesma tentativa reusam o id já
 * gerado. É o id que vira a chave de idempotência no provedor.
 */
export function newRefundOperationId(): string {
  const cryptoImpl = globalThis.crypto;
  if (cryptoImpl && typeof cryptoImpl.randomUUID === "function") {
    return cryptoImpl.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function refundTransaction(input: {
  transactionId: string;
  amount?: number;
  reason?: string;
  /** Operação de reembolso (retry reusa o mesmo id). */
  operationId: string;
}) {
  return call<{
    status: string;
    amount: number;
    provider_refund_id: string | null;
    payment_status: string;
    /** Reembolso aguardando confirmação do provedor (não altera o saldo). */
    pending: boolean;
    /** `true` quando o pedido já tinha esse reembolso pendente. */
    reused?: boolean;
    /** Operação usada pelo backend (para retry seguro). */
    operation_id?: string;
    /** Saldo consolidado devolvido pelo backend (fonte da verdade). */
    refunded_amount?: number;
    remaining_amount?: number;
    /**
     * `true` quando o provedor EXECUTOU o reembolso e apenas a gravação local
     * falhou. O painel NUNCA deve induzir uma nova tentativa nesse caso.
     */
    provider_executed?: boolean;
    /** `true` quando repetir a MESMA operação é seguro. */
    retryable?: boolean;
    /** Operação pendente que o painel deve retomar (em vez de criar outra). */
    pending_operation?: PendingRefundView;
  }>("refund", {
    body: {
      transaction_id: input.transactionId,
      operation_id: input.operationId,
      ...(input.amount === undefined ? {} : { amount: input.amount }),
      ...(input.reason ? { reason: input.reason } : {}),
    },
  });
}

export function refreshPayment(transactionId: string) {
  return call<{
    status: string;
    provider_status: string | null;
    captured_amount: number;
    refunded_amount: number;
    /**
     * `false` quando o provedor não informou um total confiável (F-06B).
     * Nesse caso o valor exibido preserva o que já era conhecido.
     */
    refunded_amount_known?: boolean;
    /** Quantas pendências foram aprovadas pela conciliação. */
    approved_refunds?: number;
    amount: number;
    currency: string;
    captured: boolean;
  }>("refresh_payment", {
    body: { transaction_id: transactionId },
  });
}

export function confirmOfflineOrderPayment(orderId: string) {
  return call<{ order_id: string; payment_status: string }>("confirm_offline_payment", {
    body: { order_id: orderId },
  });
}

export const PROVIDER_LABELS: Record<PaymentProviderKey, string> = {
  paypal: "PayPal",
  mercadopago: "Mercado Pago",
};

/**
 * Provedores oferecidos ao comprador e ao lojista.
 *
 * PayPal permanece no tipo apenas para interpretar registros históricos;
 * nenhuma opção nova de PayPal é exibida no checkout ou no painel.
 */
export const VISIBLE_PAYMENT_PROVIDERS: PaymentProviderKey[] = ["mercadopago"];

export function isVisiblePaymentProvider(provider: PaymentProviderKey): boolean {
  return VISIBLE_PAYMENT_PROVIDERS.includes(provider);
}

export function describePaymentStatus(status: string): string {
  switch (status) {
    case "pending":
      return "Aguardando pagamento";
    case "approved":
      return "Aprovado";
    case "authorized":
      return "Autorizado";
    case "captured":
      return "Pago";
    case "failed":
      return "Recusado";
    case "cancelled":
      return "Cancelado";
    case "refunded":
      return "Reembolsado";
    case "partially_refunded":
      return "Reembolsado parcialmente";
    case "disputed":
      return "Em disputa";
    default:
      return status;
  }
}
