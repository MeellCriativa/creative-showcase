import { defineNamespace } from "../types.ts";

/** Política de privacidade e instruções de exclusão de dados (App Review). */
export const legal = defineNamespace({
  ptBR: {
    backHome: "Voltar ao início",
    privacyTitle: "Política de Privacidade",
    updated: "Última atualização: 28 de novembro de 2026.",
    intro:
      "Esta política explica quais dados a Vitrine Criativa trata quando você cria uma loja, conecta sua conta Meta/WhatsApp ou faz um pedido em uma vitrine publicada.",
    controllerTitle: "Quem é a controladora",
    controller:
      "A controladora é Meell Criativa. Você pode falar com o responsável pelo tratamento dos dados pelo e-mail vitrinecriativameell@gmail.com.",
    sellerDataTitle: "Dados do lojista",
    sellerData:
      "Coletamos e-mail de cadastro, nome da loja, slug, logo, capa, descrição, WhatsApp de atendimento, chave Pix e configurações de pagamento e entrega. Quando você conecta o Melhor Envio, também guardamos o token daquela integração e o endereço do remetente.",
    buyerDataTitle: "Dados do comprador",
    buyerData:
      "No checkout podemos coletar nome, telefone/WhatsApp, e-mail, CEP e endereço de entrega, observações do pedido, itens comprados, valor, status e comprovantes de pagamento. Compradores não precisam criar conta.",
    metaDataTitle: "Dados do Meta e do WhatsApp Business",
    metaData:
      "Com sua autorização, guardamos o ID da sua conta Facebook, o ID e nome do negócio, o ID e nome do catálogo, o número informado, o token de acesso e a data de expiração. O token fica cifrado em repouso e nunca é enviado ao navegador. Usamos esses dados apenas para sincronizar os produtos da sua loja ao catálogo conectado ao WhatsApp.",
    purposesTitle: "Para que usamos os dados",
    purposes:
      "Para criar e manter sua vitrine, sincronizar produtos, calcular frete, processar pagamentos, entregar produtos digitais, enviar avisos de pedido, gerar estatísticas de visitas e cumprir obrigações legais e fiscais.",
    sharingTitle: "Compartilhamento",
    sharing:
      "Usamos Supabase para banco e autenticação, Cloudflare para hospedagem, Meta Graph API para o catálogo, ViaCEP para preencher endereço a partir do CEP, Melhor Envio para cotação e envio, Mercado Pago ou PayPal para pagamentos e Brevo para e-mails transacionais. Não vendemos seus dados.",
    retentionTitle: "Retenção",
    retention:
      "Os dados da loja são mantidos enquanto a conta estiver ativa. Pedidos e registros fiscais podem ser retidos pelo prazo exigido pela lei. Logs de sincronização e estados de autorização são mantidos por tempo limitado para auditoria e segurança.",
    rightsTitle: "Seus direitos",
    rights:
      "Você pode pedir acesso, correção, exportação ou exclusão dos seus dados pessoais, além de revogar autorizações concedidas ao Meta. Escreva para vitrinecriativameell@gmail.com para exercer esses direitos.",
    cookiesTitle: "Cookies e armazenamento local",
    cookies:
      "Usamos um cookie para lembrar o idioma, armazenamento local para sessão e preferências do navegador, e sessionStorage para avisos temporários de pagamento. Não usamos cookies de publicidade.",
    contactTitle: "Contato",
    contact:
      "Dúvidas sobre esta política ou sobre tratamento de dados: vitrinecriativameell@gmail.com.",
    deletionTitle: "Exclusão de dados",
    deletionIntro:
      "Você pode pedir a exclusão dos dados que a Vitrine Criativa guarda sobre você ou sobre sua loja. Escolha uma das opções abaixo.",
    deletionStep1:
      "1. No painel da sua loja, desconecte a integração WhatsApp/Meta. Isso apaga o token local e revoga a autorização na Meta quando possível.",
    deletionStep2:
      "2. Envie um e-mail para vitrinecriativameell@gmail.com com o e-mail da conta, o slug da loja e a frase 'Solicitação de exclusão de dados'.",
    deletionStep3:
      "3. Se você autorizou o app pelo Facebook, também pode remover o aplicativo em Configurações → Apps e sites e clicar em 'Enviar solicitação' para pedir a exclusão dos dados mantidos pela Meta.",
    deletionStep4:
      "4. Confirmaremos o recebimento, verificaremos a titularidade da solicitação e executaremos a exclusão dos dados que não precisam ser retidos por obrigação legal.",
    deletionNoteTitle: "O que pode ser mantido",
    deletionNote:
      "Registros fiscais e de pagamento, pedidos já concluídos e informações necessárias para resolver disputas podem ser retidos conforme a legislação aplicável. Itens já publicados no catálogo da Meta continuam sob o controle da sua conta Meta e podem precisar ser removidos lá.",
    deletionContact: "Fale com a Vitrine Criativa",
  },
  en: {
    backHome: "Back to home",
    privacyTitle: "Privacy Policy",
    updated: "Last updated: November 28, 2026.",
    intro:
      "This policy explains what data Vitrine Criativa processes when you create a store, connect your Meta/WhatsApp account, or place an order on a published storefront.",
    controllerTitle: "Who is the controller",
    controller:
      "The controller is Meell Criativa. You can contact the data protection owner at vitrinecriativameell@gmail.com.",
    sellerDataTitle: "Seller data",
    sellerData:
      "We collect your signup email, store name, slug, logo, cover, description, support WhatsApp number, Pix key, and payment/delivery settings. When you connect Melhor Envio, we also store that integration token and the sender address.",
    buyerDataTitle: "Buyer data",
    buyerData:
      "At checkout we may collect name, phone/WhatsApp, email, ZIP code and delivery address, order notes, purchased items, amount, status, and payment receipts. Buyers do not need an account.",
    metaDataTitle: "Meta and WhatsApp Business data",
    metaData:
      "With your authorization, we store your Facebook user ID, business ID and name, catalog ID and name, the phone number you entered, the access token, and its expiration date. The token is encrypted at rest and never sent to the browser. We use this data only to sync your store products to the catalog connected to WhatsApp.",
    purposesTitle: "How we use data",
    purposes:
      "To create and maintain your storefront, sync products, calculate shipping, process payments, deliver digital products, send order alerts, generate visit statistics, and comply with legal and tax obligations.",
    sharingTitle: "Sharing",
    sharing:
      "We use Supabase for database and authentication, Cloudflare for hosting, the Meta Graph API for the catalog, ViaCEP to fill addresses from ZIP codes, Melhor Envio for shipping, Mercado Pago or PayPal for payments, and Brevo for transactional email. We do not sell your data.",
    retentionTitle: "Retention",
    retention:
      "Store data is kept while the account is active. Orders and tax records may be retained for the period required by law. Sync logs and authorization states are kept for a limited time for audit and security.",
    rightsTitle: "Your rights",
    rights:
      "You may request access, correction, export, or deletion of your personal data, and revoke permissions granted to Meta. Write to vitrinecriativameell@gmail.com to exercise these rights.",
    cookiesTitle: "Cookies and local storage",
    cookies:
      "We use a cookie to remember the language, local storage for session and browser preferences, and sessionStorage for temporary payment notices. We do not use advertising cookies.",
    contactTitle: "Contact",
    contact: "Questions about this policy or data handling: vitrinecriativameell@gmail.com.",
    deletionTitle: "Data deletion",
    deletionIntro:
      "You can request deletion of data Vitrine Criativa holds about you or your store. Choose one of the options below.",
    deletionStep1:
      "1. In your store panel, disconnect the WhatsApp/Meta integration. This clears the local token and revokes authorization with Meta when possible.",
    deletionStep2:
      "2. Email vitrinecriativameell@gmail.com with your account email, store slug, and the phrase 'Data deletion request'.",
    deletionStep3:
      "3. If you authorized the app through Facebook, you can also remove the app in Settings → Apps and Websites and click 'Send Request' to ask Meta to delete its data.",
    deletionStep4:
      "4. We will acknowledge your request, verify ownership, and delete data that does not need to be retained by law.",
    deletionNoteTitle: "What may be kept",
    deletionNote:
      "Tax and payment records, completed orders, and information needed to resolve disputes may be retained as required by law. Items already published in your Meta catalog remain under your Meta account and may need to be removed there.",
    deletionContact: "Contact Vitrine Criativa",
  },
  es: {
    backHome: "Volver al inicio",
    privacyTitle: "Política de privacidad",
    updated: "Última actualización: 28 de noviembre de 2026.",
    intro:
      "Esta política explica qué datos trata Vitrine Criativa cuando creas una tienda, conectas tu cuenta Meta/WhatsApp o haces un pedido en una vitrina publicada.",
    controllerTitle: "Quién es la responsable",
    controller:
      "La responsable es Meell Criativa. Puedes contactar con la persona responsable del tratamiento en vitrinecriativameell@gmail.com.",
    sellerDataTitle: "Datos del vendedor",
    sellerData:
      "Recopilamos el correo de registro, nombre de la tienda, slug, logo, portada, descripción, WhatsApp de atención, clave Pix y ajustes de pago y envío. Al conectar Melhor Envio, también guardamos el token de esa integración y la dirección del remitente.",
    buyerDataTitle: "Datos del comprador",
    buyerData:
      "En el checkout podemos recopilar nombre, teléfono/WhatsApp, correo, código postal y dirección de entrega, notas del pedido, artículos comprados, importe, estado y comprobantes de pago. Los compradores no necesitan cuenta.",
    metaDataTitle: "Datos de Meta y WhatsApp Business",
    metaData:
      "Con tu autorización guardamos el ID de tu cuenta de Facebook, el ID y nombre del negocio, el ID y nombre del catálogo, el número informado, el token de acceso y su fecha de caducidad. El token se cifra en reposo y nunca se envía al navegador. Usamos estos datos solo para sincronizar los productos de tu tienda con el catálogo conectado a WhatsApp.",
    purposesTitle: "Para qué usamos los datos",
    purposes:
      "Para crear y mantener tu vitrina, sincronizar productos, calcular envíos, procesar pagos, entregar productos digitales, enviar avisos de pedido, generar estadísticas de visitas y cumplir obligaciones legales y fiscales.",
    sharingTitle: "Compartición",
    sharing:
      "Usamos Supabase para base de datos y autenticación, Cloudflare para alojamiento, la API Graph de Meta para el catálogo, ViaCEP para completar direcciones desde el código postal, Melhor Envio para envíos, Mercado Pago o PayPal para pagos y Brevo para correos transaccionales. No vendemos tus datos.",
    retentionTitle: "Conservación",
    retention:
      "Los datos de la tienda se mantienen mientras la cuenta esté activa. Los pedidos y registros fiscales pueden conservarse el plazo exigido por ley. Los registros de sincronización y estados de autorización se conservan por tiempo limitado para auditoría y seguridad.",
    rightsTitle: "Tus derechos",
    rights:
      "Puedes solicitar acceso, corrección, exportación o eliminación de tus datos personales, además de revocar permisos concedidos a Meta. Escribe a vitrinecriativameell@gmail.com para ejercer estos derechos.",
    cookiesTitle: "Cookies y almacenamiento local",
    cookies:
      "Usamos una cookie para recordar el idioma, almacenamiento local para la sesión y preferencias del navegador, y sessionStorage para avisos temporales de pago. No usamos cookies publicitarias.",
    contactTitle: "Contacto",
    contact:
      "Dudas sobre esta política o sobre el tratamiento de datos: vitrinecriativameell@gmail.com.",
    deletionTitle: "Eliminación de datos",
    deletionIntro:
      "Puedes pedir la eliminación de los datos que Vitrine Criativa guarda sobre ti o tu tienda. Elige una de las opciones siguientes.",
    deletionStep1:
      "1. En el panel de tu tienda, desconecta la integración de WhatsApp/Meta. Eso borra el token local y revoca la autorización en Meta cuando es posible.",
    deletionStep2:
      "2. Envía un correo a vitrinecriativameell@gmail.com con el correo de la cuenta, el slug de la tienda y la frase 'Solicitud de eliminación de datos'.",
    deletionStep3:
      "3. Si autorizaste la app mediante Facebook, también puedes quitarla en Configuración → Aplicaciones y sitios web y hacer clic en 'Enviar solicitud' para pedir a Meta que elimine sus datos.",
    deletionStep4:
      "4. Confirmaremos la recepción, verificaremos la titularidad de la solicitud y eliminaremos los datos que no deban conservarse por ley.",
    deletionNoteTitle: "Qué puede conservarse",
    deletionNote:
      "Los registros fiscales y de pago, pedidos finalizados y la información necesaria para resolver disputas pueden conservarse según la ley. Los artículos ya publicados en tu catálogo de Meta siguen bajo tu cuenta y pueden requerir eliminación allí.",
    deletionContact: "Contactar con Vitrine Criativa",
  },
});
