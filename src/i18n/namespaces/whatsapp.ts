import { defineNamespace } from "../types.ts";

/** Painel → WhatsApp Business (integração com o catálogo da Meta). */
export const whatsapp = defineNamespace({
  ptBR: {
    metaTitle: "WhatsApp Business — Vitrine Criativa",
    metaDescription: "Conecte sua loja ao catálogo do WhatsApp Business.",
    title: "WhatsApp Business",
    noCatalog: "Crie sua loja primeiro para configurar o WhatsApp Business.",
    connectingTitle: "Conectando sua conta...",
    connectingHint: "Aguarde enquanto configuramos a integração.",
    connected: "Conectado",
    integrationActive: "Integração ativa",
    number: "Número",
    catalogName: "Catálogo",
    syncedProducts: "Produtos sincronizados",
    lastSync: "Última sincronização",
    syncNow: "Sincronizar agora",
    syncing: "Sincronizando...",
    history: "Histórico",
    operationIncremental: "Sincronização",
    operationInitial: "Sync inicial",
    operationDisconnect: "Desconexão",
    syncResult: "{{created}} criados, {{updated}} atualizados",
    syncDoneToast: "Sincronização concluída: {{created}} criados, {{updated}} atualizados",
    syncPartialToast:
      "Sincronização parcial: {{failed}} item(ns) não foram confirmados pela Meta. Tente novamente.",
    subtitle:
      "Conecte seu WhatsApp Business para que os produtos do seu catálogo apareçam automaticamente na vitrine do WhatsApp.",
    newsTitle: "Como funciona",
    newsText:
      "Ao autorizar, sincronizamos os produtos da sua loja para o catálogo do WhatsApp Business. Você precisa ter um catálogo criado no Meta Commerce Manager e ser administrador dele. 💜",
    integrationInProgress: "Integração em desenvolvimento",
    comingSoonText:
      "A conexão direta com o WhatsApp Business estará disponível em uma das próximas atualizações.",
    authorize: "Autorizar e conectar",
    connectTitle: "Conecte seu catálogo",
    phoneLabel: "Número do WhatsApp Business",
    phoneHint: "Informe o número vinculado ao catálogo no Meta Commerce Manager (ex: 51999999999).",
    connectHint:
      "Você será direcionado ao Meta para autorizar a conexão. Crie um catálogo no Commerce Manager antes de continuar.",
    privacyNotice: "Ao conectar, você concorda com o tratamento dos dados conforme nossa",
    privacyPolicy: "Política de Privacidade",
    dataDeletion: "Como excluir seus dados",
    developmentWarningTitle: "Antes de conectar",
    developmentWarningText:
      'O app da Vitrine Criativa ainda está em modo de desenvolvimento na Meta. Se aparecer "Aplicativo inativo", a liberação oficial ainda não foi concluída; tente novamente após a aprovação do app.',
    connectionIssue:
      "A conexão anterior expirou ou falhou. Autorize novamente para continuar sincronizando.",
    reconnect: "Reconectar",
    disconnectTitle: "Desconectar WhatsApp Business?",
    disconnectText:
      "Sua loja será desconectada. Os produtos já sincronizados serão mantidos no catálogo do WhatsApp. Você pode reconectar a qualquer momento.",
    disconnect: "Desconectar",
    connectedToast: "WhatsApp Business conectado com sucesso!",
    connectError: "Não foi possível conectar. Verifique sua conta Meta e tente novamente.",
    phoneRequired: "Informe o número do WhatsApp Business.",
    phoneInvalid: "Número inválido. Use o formato: DDD + número (ex: 51999999999).",
    notConfigured:
      "A integração com a Meta ainda não está configurada. Entre em contato com o suporte.",
    connectStartError: "Não foi possível iniciar a conexão. Tente novamente.",
    syncError: "Erro na sincronização. Tente novamente.",
    disconnectedToast: "Desconectado. Produtos no catálogo do WhatsApp foram mantidos.",
    disconnectError: "Erro ao desconectar. Tente novamente.",
    revocationSkippedToast: "Loja desconectada. Nenhuma autorização foi revogada na Meta.",
    revocationFailedToast:
      "Desconectado da loja, mas a autorização na Meta não pôde ser revogada. Remova o app em Configurações → Apps e sites.",
    reviewInfoTitle: "Sobre a conexão e as permissões",
    reviewInfoText:
      "A Vitrine Criativa usa o acesso concedido apenas para manter o catálogo da sua loja atualizado. Nada é publicado sem a sua autorização.",
    permissionCatalog:
      "Catálogo: ler, criar, atualizar e remover produtos do catálogo conectado ao WhatsApp.",
    permissionBusiness: "Negócio: identificar o negócio e o catálogo que você escolheu conectar.",
    syncHint:
      "Após alterar produtos, use “Sincronizar agora”. Para encerrar o acesso, desconecte aqui e remova o app também nas configurações da sua conta Meta.",
  },
  en: {
    metaTitle: "WhatsApp Business — Vitrine Criativa",
    metaDescription: "Connect your store to the WhatsApp Business catalog.",
    title: "WhatsApp Business",
    noCatalog: "Create your store first to set up WhatsApp Business.",
    connectingTitle: "Connecting your account...",
    connectingHint: "Please wait while we set up the integration.",
    connected: "Connected",
    integrationActive: "Integration active",
    number: "Number",
    catalogName: "Catalog",
    syncedProducts: "Synced products",
    lastSync: "Last sync",
    syncNow: "Sync now",
    syncing: "Syncing...",
    history: "History",
    operationIncremental: "Sync",
    operationInitial: "Initial sync",
    operationDisconnect: "Disconnection",
    syncResult: "{{created}} created, {{updated}} updated",
    syncDoneToast: "Sync complete: {{created}} created, {{updated}} updated",
    syncPartialToast:
      "Partial sync: {{failed}} item(s) were not confirmed by Meta. Please try again.",
    subtitle:
      "Connect your WhatsApp Business so your catalog products show up automatically in the WhatsApp storefront.",
    newsTitle: "How it works",
    newsText:
      "Once authorized, we sync your store products to your WhatsApp Business catalog. You need a catalog created in Meta Commerce Manager and to be its admin. 💜",
    integrationInProgress: "Integration in progress",
    comingSoonText:
      "The direct connection to WhatsApp Business will be available in one of the next updates.",
    authorize: "Authorize and connect",
    connectTitle: "Connect your catalog",
    phoneLabel: "WhatsApp Business number",
    phoneHint:
      "Enter the number linked to the catalog in Meta Commerce Manager (e.g. 51999999999).",
    connectHint:
      "You will be redirected to Meta to authorize the connection. Create a catalog in Commerce Manager first.",
    privacyNotice: "By connecting, you agree to the processing of data described in our",
    privacyPolicy: "Privacy Policy",
    dataDeletion: "How to delete your data",
    developmentWarningTitle: "Before connecting",
    developmentWarningText:
      'The Vitrine Criativa app is still in development mode on Meta. If you see "App not active", the official release has not been completed yet; please try again after the app is approved.',
    connectionIssue: "The previous connection expired or failed. Authorize again to keep syncing.",
    reconnect: "Reconnect",
    disconnectTitle: "Disconnect WhatsApp Business?",
    disconnectText:
      "Your store will be disconnected. Products already synced to the WhatsApp catalog will be kept. You can reconnect at any time.",
    disconnect: "Disconnect",
    connectedToast: "WhatsApp Business connected successfully!",
    connectError: "Could not connect. Check your Meta account and try again.",
    phoneRequired: "Enter the WhatsApp Business number.",
    phoneInvalid: "Invalid number. Use the format: area code + number (e.g. 51999999999).",
    notConfigured: "The Meta integration is not configured yet. Please contact support.",
    connectStartError: "Could not start the connection. Please try again.",
    syncError: "Sync failed. Please try again.",
    disconnectedToast: "Disconnected. Products in the WhatsApp catalog were kept.",
    disconnectError: "Could not disconnect. Please try again.",
    revocationSkippedToast: "Store disconnected. No authorization was revoked on Meta.",
    revocationFailedToast:
      "Disconnected from your store, but the Meta authorization could not be revoked. Remove the app in Settings → Apps and Websites.",
    reviewInfoTitle: "About the connection and permissions",
    reviewInfoText:
      "Vitrine Criativa uses the access you grant only to keep your store catalog up to date. Nothing is published without your authorization.",
    permissionCatalog:
      "Catalog: read, create, update, and remove products in the catalog connected to WhatsApp.",
    permissionBusiness: "Business: identify the business and the catalog you chose to connect.",
    syncHint:
      "After changing products, use “Sync now”. To end access, disconnect here and also remove the app in your Meta account settings.",
  },
  es: {
    metaTitle: "WhatsApp Business — Vitrine Criativa",
    metaDescription: "Conecta tu tienda al catálogo de WhatsApp Business.",
    title: "WhatsApp Business",
    noCatalog: "Crea tu tienda primero para configurar WhatsApp Business.",
    connectingTitle: "Conectando tu cuenta...",
    connectingHint: "Espera mientras configuramos la integración.",
    connected: "Conectado",
    integrationActive: "Integración activa",
    number: "Número",
    catalogName: "Catálogo",
    syncedProducts: "Productos sincronizados",
    lastSync: "Última sincronización",
    syncNow: "Sincronizar ahora",
    syncing: "Sincronizando...",
    history: "Historial",
    operationIncremental: "Sincronización",
    operationInitial: "Sincronización inicial",
    operationDisconnect: "Desconexión",
    syncResult: "{{created}} creados, {{updated}} actualizados",
    syncDoneToast: "Sincronización completada: {{created}} creados, {{updated}} actualizados",
    syncPartialToast:
      "Sincronización parcial: {{failed}} elemento(s) no fueron confirmados por Meta. Inténtalo de nuevo.",
    subtitle:
      "Conecta tu WhatsApp Business para que los productos de tu catálogo aparezcan automáticamente en la vitrina de WhatsApp.",
    newsTitle: "Cómo funciona",
    newsText:
      "Al autorizar, sincronizamos los productos de tu tienda con el catálogo de WhatsApp Business. Necesitas un catálogo creado en Meta Commerce Manager y ser su administrador. 💜",
    integrationInProgress: "Integración en desarrollo",
    comingSoonText:
      "La conexión directa con WhatsApp Business estará disponible en una de las próximas actualizaciones.",
    authorize: "Autorizar y conectar",
    connectTitle: "Conecta tu catálogo",
    phoneLabel: "Número de WhatsApp Business",
    phoneHint:
      "Informa el número vinculado al catálogo en Meta Commerce Manager (ej.: 51999999999).",
    connectHint:
      "Serás redirigido a Meta para autorizar la conexión. Crea un catálogo en Commerce Manager antes de continuar.",
    privacyNotice: "Al conectar, aceptas el tratamiento de datos descrito en nuestra",
    privacyPolicy: "Política de privacidad",
    dataDeletion: "Cómo eliminar tus datos",
    developmentWarningTitle: "Antes de conectar",
    developmentWarningText:
      'La app de Vitrine Criativa todavía está en modo de desarrollo en Meta. Si aparece "Aplicación inactiva", la liberación oficial todavía no se completó; inténtalo de nuevo después de la aprobación de la app.',
    connectionIssue:
      "La conexión anterior expiró o falló. Autoriza de nuevo para seguir sincronizando.",
    reconnect: "Volver a conectar",
    disconnectTitle: "¿Desconectar WhatsApp Business?",
    disconnectText:
      "Se desconectará tu tienda. Los productos ya sincronizados se mantendrán en el catálogo de WhatsApp. Puedes volver a conectar en cualquier momento.",
    disconnect: "Desconectar",
    connectedToast: "¡WhatsApp Business conectado con éxito!",
    connectError: "No fue posible conectar. Verifica tu cuenta de Meta e inténtalo de nuevo.",
    phoneRequired: "Informa el número de WhatsApp Business.",
    phoneInvalid: "Número inválido. Usa el formato: código de área + número (ej.: 51999999999).",
    notConfigured:
      "La integración con Meta aún no está configurada. Ponte en contacto con el soporte.",
    connectStartError: "No fue posible iniciar la conexión. Inténtalo de nuevo.",
    syncError: "Error en la sincronización. Inténtalo de nuevo.",
    disconnectedToast: "Desconectado. Los productos del catálogo de WhatsApp se mantuvieron.",
    disconnectError: "Error al desconectar. Inténtalo de nuevo.",
    revocationSkippedToast: "Tienda desconectada. No se revocó ninguna autorización en Meta.",
    revocationFailedToast:
      "Desconectado de la tienda, pero no se pudo revocar la autorización en Meta. Elimina la app en Configuración → Aplicaciones y sitios web.",
    reviewInfoTitle: "Sobre la conexión y los permisos",
    reviewInfoText:
      "Vitrine Criativa usa el acceso que concedes solo para mantener actualizado el catálogo de tu tienda. No se publica nada sin tu autorización.",
    permissionCatalog:
      "Catálogo: leer, crear, actualizar y eliminar productos del catálogo conectado a WhatsApp.",
    permissionBusiness: "Negocio: identificar el negocio y el catálogo que elegiste conectar.",
    syncHint:
      "Tras cambiar productos, usa “Sincronizar ahora”. Para cerrar el acceso, desconecta aquí y elimina también la app en la configuración de tu cuenta de Meta.",
  },
});
