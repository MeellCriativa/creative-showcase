import { defineNamespace } from "../types.ts";

/** Tela de categorias do painel + aviso de catálogo inexistente. */
export const categories = defineNamespace({
  ptBR: {
    title: "Categorias",
    subtitle: "Organize seus produtos e escolha a ordem dos filtros e categorias na vitrine.",
    filterOrderTitle: "Ordem das categorias na vitrine",
    filterOrderHint:
      "Use as setas para escolher a posição de Todas, Novidades, Mais vendidas, Promoções e das suas categorias.",
    builtInFilter: "Filtro da vitrine",
    namePlaceholder: "Nome da categoria",
    add: "Adicionar categoria",
    empty: "Nenhuma categoria ainda.",
    moveUp: "Subir",
    moveDown: "Descer",
    delete: "Excluir",
    errors: {
      createFailed: "Não foi possível criar a categoria.",
      deleteFailed: "Erro ao excluir.",
      orderFailed: "Não foi possível salvar a ordem das categorias.",
    },
    emptyCatalog: "Crie seu catálogo na aba Início antes de continuar.",
  },
  en: {
    title: "Categories",
    subtitle: "Organize your products and choose the order of filters and categories in your storefront.",
    filterOrderTitle: "Storefront category order",
    filterOrderHint:
      "Use the arrows to position All, New arrivals, Bestsellers, Sales, and your own categories.",
    builtInFilter: "Storefront filter",
    namePlaceholder: "Category name",
    add: "Add category",
    empty: "No categories yet.",
    moveUp: "Move up",
    moveDown: "Move down",
    delete: "Delete",
    errors: {
      createFailed: "Could not create the category.",
      deleteFailed: "Could not delete.",
      orderFailed: "Could not save the category order.",
    },
    emptyCatalog: "Create your catalog in the Home tab before continuing.",
  },
  es: {
    title: "Categorías",
    subtitle: "Organiza tus productos y elige el orden de los filtros y categorías en la vitrina.",
    filterOrderTitle: "Orden de categorías en la vitrina",
    filterOrderHint:
      "Usa las flechas para ordenar Todos, Novedades, Más vendidos, Ofertas y tus categorías.",
    builtInFilter: "Filtro de la vitrina",
    namePlaceholder: "Nombre de la categoría",
    add: "Agregar categoría",
    empty: "Todavía no hay categorías.",
    moveUp: "Subir",
    moveDown: "Bajar",
    delete: "Eliminar",
    errors: {
      createFailed: "No se pudo crear la categoría.",
      deleteFailed: "No se pudo eliminar.",
      orderFailed: "No se pudo guardar el orden de las categorías.",
    },
    emptyCatalog: "Crea tu catálogo en la pestaña Inicio antes de continuar.",
  },
});
