import { defineNamespace } from "../types.ts";

/** Painel: estatísticas de visitas do catálogo. */
export const stats = defineNamespace({
  ptBR: {
    title: "Estatísticas",
    subtitle: "Veja quantas pessoas visitaram seu catálogo nos últimos dias.",
    networkTitle: "Métricas das lojas clientes",
    networkSubtitle: "Visualizações diárias agregadas dos catálogos clientes da Vitrine Criativa.",
    networkTotal: "Visualizações (30 dias)",
    networkChartTitle: "Visualizações diárias das lojas clientes — últimos 14 dias",
    networkError: "Não foi possível carregar as métricas agregadas.",
    total: "Total",
    today: "Hoje",
    last7Days: "Últimos 7 dias",
    last30Days: "Últimos 30 dias",
    chartTitle: "Visitas — últimos 14 dias",
  },
  en: {
    title: "Statistics",
    subtitle: "See how many people visited your catalog over the last few days.",
    networkTitle: "Client storefront metrics",
    networkSubtitle: "Daily aggregated views across Vitrine Criativa customer catalogs.",
    networkTotal: "Views (30 days)",
    networkChartTitle: "Daily client storefront views — last 14 days",
    networkError: "Could not load aggregated metrics.",
    total: "Total",
    today: "Today",
    last7Days: "Last 7 days",
    last30Days: "Last 30 days",
    chartTitle: "Visits — last 14 days",
  },
  es: {
    title: "Estadísticas",
    subtitle: "Mira cuántas personas visitaron tu catálogo en los últimos días.",
    networkTitle: "Métricas de las tiendas clientes",
    networkSubtitle:
      "Visualizaciones diarias agregadas de los catálogos clientes de Vitrine Criativa.",
    networkTotal: "Visualizaciones (30 días)",
    networkChartTitle: "Visualizaciones diarias de las tiendas clientes — últimos 14 días",
    networkError: "No se pudieron cargar las métricas agregadas.",
    total: "Total",
    today: "Hoy",
    last7Days: "Últimos 7 días",
    last30Days: "Últimos 30 días",
    chartTitle: "Visitas — últimos 14 días",
  },
});
