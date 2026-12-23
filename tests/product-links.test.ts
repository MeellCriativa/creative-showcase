import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  buildProductCheckoutUrl,
  isValidDirectCheckoutTarget,
  parseProductCheckoutParams,
} from "../src/lib/productLinks.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

test("link de produto aponta para o checkout com o id do produto", () => {
  assert.equal(
    buildProductCheckoutUrl("https://loja.test/", "minha-loja", "prod-123"),
    "https://loja.test/c/minha-loja?produto=prod-123",
  );
});

test("link de valor acrescenta o id da opção escolhida", () => {
  assert.equal(
    buildProductCheckoutUrl("https://loja.test", "minha loja", "prod-123", "op 1"),
    "https://loja.test/c/minha%20loja?produto=prod-123&valor=op+1",
  );
});

test("link direto inclui checkout=1 sem alterar links normais", () => {
  assert.equal(
    buildProductCheckoutUrl(
      "https://vitrinecriativa.link",
      "meell-criativa",
      "687ad9e5-6fca-431d-ba4d-aa3bfac6771b",
      "f94b97d9-6c9c-43ef-8cb3-469f1ab69b67",
      true,
    ),
    "https://vitrinecriativa.link/c/meell-criativa?produto=687ad9e5-6fca-431d-ba4d-aa3bfac6771b&valor=f94b97d9-6c9c-43ef-8cb3-469f1ab69b67&checkout=1",
  );
});

test("parâmetros são lidos de volta, inclusive com outros parâmetros na URL", () => {
  assert.deepEqual(
    parseProductCheckoutParams("?payment=return&produto=prod-123&valor=op-1&checkout=1"),
    { productId: "prod-123", priceOptionId: "op-1", directCheckout: true },
  );
  assert.deepEqual(parseProductCheckoutParams("?produto=prod-123"), {
    productId: "prod-123",
    priceOptionId: null,
    directCheckout: false,
  });
  assert.deepEqual(parseProductCheckoutParams(""), {
    productId: null,
    priceOptionId: null,
    directCheckout: false,
  });
});

test("checkout direto exige produto disponível, opção existente e nenhuma variação pendente", () => {
  const product = {
    available: true,
    price_options: [{ id: "annual" }, { id: "lifetime" }],
    variations: [],
  };
  assert.equal(isValidDirectCheckoutTarget(product, "annual"), true);
  assert.equal(isValidDirectCheckoutTarget(product, "unknown"), false);
  assert.equal(isValidDirectCheckoutTarget(product, null), false);
  assert.equal(isValidDirectCheckoutTarget({ ...product, available: false }, "annual"), false);
  assert.equal(
    isValidDirectCheckoutTarget(
      { ...product, variations: [{ name: "Cor", options: ["Azul"] }] },
      "annual",
    ),
    false,
  );
  assert.equal(isValidDirectCheckoutTarget(null, "annual"), false);
});

test("checkout direto seleciona as opções oficiais anual e vitalícia pelos IDs do link", () => {
  const annualId = "f94b97d9-6c9c-43ef-8cb3-469f1ab69b67";
  const lifetimeId = "ce312c7c-e14d-46a9-af82-0a9dac493e90";
  const product = {
    available: true,
    price_options: [
      { id: annualId, label: "Anual", price: 100 },
      { id: lifetimeId, label: "Vitalício", price: 150 },
    ],
    variations: [],
  };
  const annualLink = parseProductCheckoutParams(
    `?produto=687ad9e5-6fca-431d-ba4d-aa3bfac6771b&valor=${annualId}&checkout=1`,
  );
  const lifetimeLink = parseProductCheckoutParams(
    `?produto=687ad9e5-6fca-431d-ba4d-aa3bfac6771b&valor=${lifetimeId}&checkout=1`,
  );

  assert.equal(annualLink.directCheckout, true);
  assert.equal(lifetimeLink.directCheckout, true);
  assert.equal(isValidDirectCheckoutTarget(product, annualLink.priceOptionId), true);
  assert.equal(isValidDirectCheckoutTarget(product, lifetimeLink.priceOptionId), true);
  assert.deepEqual(
    product.price_options.find((option) => option.id === annualLink.priceOptionId),
    { id: annualId, label: "Anual", price: 100 },
  );
  assert.deepEqual(
    product.price_options.find((option) => option.id === lifetimeLink.priceOptionId),
    { id: lifetimeId, label: "Vitalício", price: 150 },
  );
  assert.equal(
    isValidDirectCheckoutTarget(product, "not-a-real-price-option"),
    false,
    "um ID inválido não deve cair em outro plano",
  );
});

test("checkout abre produto/valor, preserva carrinho e evita pedido até o clique de pagar", () => {
  const checkout = read("src/routes/c.$slug.tsx");
  assert.match(checkout, /parseProductCheckoutParams\([\s\S]{0,100}window\.location\.search/);
  assert.match(checkout, /setSelected\(product\)/);
  assert.match(checkout, /initialPriceOptionId/);
  assert.match(checkout, /setCartOpen\(true\)/);
  assert.match(checkout, /directCheckoutOnPurchase=\{loadedCatalog\.slug === "meell-criativa"\}/);
  assert.match(checkout, /onBuyNow=\{buyNow\}/);
  assert.match(checkout, /onBuyNow\(item\)/);
  assert.match(
    checkout,
    /const buyNow = useCallback\(\(item: CartItem\) => \{[\s\S]*?setEntryOverride\(true\);[\s\S]*?\}, \[\]\);/,
  );
  assert.doesNotMatch(checkout, /setEntered/);
  assert.match(checkout, /catalog\.product\.buyNowWithPrice/);
  assert.match(checkout, /isValidDirectCheckoutTarget\(product/);
  assert.match(checkout, /price_option_id: i\.priceOptionId \?\? null/);
  assert.match(checkout, /directCheckoutOnlineHint/);
  assert.match(checkout, /directCheckoutPhoneHint/);
  assert.match(
    checkout,
    /if \(!isValidDirectCheckoutTarget\(product \?\? null, priceOptionId\)\) \{\s*setDirectCheckoutError\(true\);[\s\S]*?return;\s*\}/,
  );
  assert.match(checkout, /if \(handledDeepLink\.current === key\) return/);
  assert.match(checkout, /current\.some\(\(existing\) => existing\.key === item\.key\)/);
  assert.match(checkout, /directCheckoutAddedWithExisting/);
  assert.match(checkout, /if \(directCheckoutActive\) setDirectCheckoutActive\(false\)/);
  const directLinkEffect = checkout.slice(
    checkout.indexOf("/** Link antigo abre a ficha"),
    checkout.indexOf("/**\n   * Confirmação no retorno"),
  );
  assert.match(directLinkEffect, /handledDeepLink\.current === key/);
  assert.match(directLinkEffect, /current\.some\(\(existing\) => existing\.key === item\.key\)/);
  assert.doesNotMatch(directLinkEffect, /createSecureOrder|createPayment|createPixOrder/);
  assert.match(directLinkEffect, /setDirectCheckoutError\(true\)/);
  assert.match(
    checkout,
    /onlinePaymentAvailable=\{\(paymentMethods\?\.length \?\? 0\) > 0 \|\| !!pixConfig\?\.available\}/,
  );
  assert.match(checkout, /if \(!payment && onlinePaymentAvailable\)/);
  assert.match(checkout, /effectiveProvider \? \{ provider: effectiveProvider \} : null/);
  assert.match(checkout, /!directCheckoutActive && !directCheckoutError/);
  assert.match(checkout, /directCheckoutBackToSales/);
  assert.match(checkout, /https:\/\/agendacreator\.lovable\.app\/agenda-creator-pro/);
  assert.match(checkout, /priceOptionId\s*\?\s*\(product!\.price_options\.find/);
  assert.match(
    checkout,
    /unitPrice: priceOption \? Number\(priceOption\.price\) : finalPrice\(product!\)/,
  );
  assert.match(checkout, /PRODUCT_QUERY_COLUMNS_LEGACY/);
  assert.match(checkout, /42703\|PGRST204\|does not exist\|schema cache/);

  const panel = read("src/routes/painel.produtos.tsx");
  assert.match(panel, /buildProductCheckoutUrl\(/);
  assert.match(panel, /catalogSlug/);
  assert.match(panel, /products\.editor\.checkoutLinksTitle/);
  assert.match(panel, /products\.editor\.copyValueLink/);
  assert.match(panel, /catalogSlug === "meell-criativa"[\s\S]*AGENDA_CREATOR_PRODUCT_ID[\s\S]*!!priceOptionId/);
  assert.match(panel, /checkout_link_overrides: product\.checkout_link_overrides \?\? \{\}/);
  assert.match(panel, /checkout_link_overrides: checkoutLinkOverrides/);
  assert.match(panel, /checkoutLinksDirty/);
  assert.match(panel, /editableCheckoutLink\("product"\)/);
  assert.match(panel, /editableCheckoutLink\(`value:\$\{opt\.id\}`, opt\.id\)/);
  assert.match(panel, /updateCheckoutLink\("product", e\.target\.value\)/);
  assert.match(panel, /updateCheckoutLink\(`value:\$\{opt\.id\}`, e\.target\.value\)/);
  assert.doesNotMatch(panel, /readOnly[\s\S]{0,100}products\.editor\.copyProductLink/);
  assert.match(panel, /copyCheckoutLink\(editableCheckoutLink\("product"\), "product"\)/);
  assert.match(panel, /copyCheckoutLink\(\s*editableCheckoutLink\(`value:\$\{opt\.id\}`, opt\.id\)/);
  assert.match(panel, /inputMode="url"/);
  assert.match(panel, /focusCheckoutLink\("product"\)/);
  assert.match(panel, /focusCheckoutLink\(`value:\$\{opt\.id\}`\)/);
  assert.match(panel, /products\.editor\.editCheckoutLink/);

  const migration = read("supabase/migrations/20261218100000_product_checkout_link_overrides.sql");
  assert.match(
    migration,
    /add column if not exists checkout_link_overrides jsonb not null default '\{\}'::jsonb/i,
  );
  assert.match(migration, /begin;[\s\S]*commit;/i);
});
