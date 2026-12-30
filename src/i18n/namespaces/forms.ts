import { defineNamespace } from "../types.ts";

/** Textos de componentes de formulário compartilhados entre as telas. */
export const forms = defineNamespace({
  ptBR: {
    uploader: {
      addLabel: "Adicionar foto",
      takePhoto: "Tirar foto",
      chooseFromGallery: "Escolher da galeria",
      uploadedAlt: "Imagem enviada",
      remove: "Remover imagem",
      cover: "Capa",
      setAsCover: "Usar como capa",
      downloadFailed: "Não foi possível baixar a imagem. Tente novamente.",
      uploadFailed: "Não foi possível enviar a imagem.",
    },
    currencyPicker: {
      dialogTitle: "Escolher moeda",
      close: "Fechar",
      searchPlaceholder: "Nome, código (ISO) ou país",
      results: {
        one: "{{count}} de {{total}} moeda",
        other: "{{count}} de {{total}} moedas",
      },
      empty: "Nenhuma moeda encontrada.",
      international: "Internacional",
      noRate: "sem cotação agora",
    },
  },
  en: {
    uploader: {
      addLabel: "Add photo",
      takePhoto: "Take photo",
      chooseFromGallery: "Choose from gallery",
      uploadedAlt: "Uploaded image",
      remove: "Remove image",
      cover: "Cover",
      setAsCover: "Use as cover",
      downloadFailed: "Could not download the image. Please try again.",
      uploadFailed: "Could not upload the image.",
    },
    currencyPicker: {
      dialogTitle: "Choose currency",
      close: "Close",
      searchPlaceholder: "Name, code (ISO) or country",
      results: {
        one: "{{count}} of {{total}} currency",
        other: "{{count}} of {{total}} currencies",
      },
      empty: "No currency found.",
      international: "International",
      noRate: "no rate right now",
    },
  },
  es: {
    uploader: {
      addLabel: "Agregar foto",
      takePhoto: "Tomar foto",
      chooseFromGallery: "Elegir de la galería",
      uploadedAlt: "Imagen subida",
      remove: "Quitar imagen",
      cover: "Portada",
      setAsCover: "Usar como portada",
      downloadFailed: "No se pudo descargar la imagen. Inténtalo de nuevo.",
      uploadFailed: "No se pudo subir la imagen.",
    },
    currencyPicker: {
      dialogTitle: "Elegir moneda",
      close: "Cerrar",
      searchPlaceholder: "Nombre, código (ISO) o país",
      results: {
        one: "{{count}} de {{total}} moneda",
        other: "{{count}} de {{total}} monedas",
      },
      empty: "No se encontró ninguna moneda.",
      international: "Internacional",
      noRate: "sin cotización ahora",
    },
  },
});
