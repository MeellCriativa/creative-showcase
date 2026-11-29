import { defineNamespace } from "../types.ts";

/** Política de privacidade, termos de serviço e exclusão de dados (App Review). */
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
    termsTitle: "Termos de Serviço",
    termsUpdated: "Última atualização: 29 de novembro de 2026.",
    termsIntro:
      "Estes termos explicam as regras de uso da Vitrine Criativa. Ao criar uma loja, comprar em uma vitrine publicada ou usar qualquer funcionalidade da plataforma, você declara estar ciente destas regras.",
    termsPlatformTitle: "1. A plataforma",
    termsPlatform:
      "A Vitrine Criativa é uma plataforma mantida por Meell Criativa para criar e publicar vitrines online, apresentar produtos e receber pedidos pelos canais disponíveis, incluindo WhatsApp. Estes termos se aplicam a lojistas e compradores.",
    termsAccountTitle: "2. Cadastro e utilização",
    termsAccount:
      "Para criar uma loja, o lojista informa os dados solicitados e mantém válido o e-mail usado no cadastro. Quem usa a conta deve preservar o sigilo das credenciais e comunicar qualquer uso indevido conhecido. O uso da plataforma deve respeitar a legislação aplicável e não pode prejudicar a Vitrine Criativa, outros usuários ou terceiros.",
    termsSellerTitle: "3. Responsabilidades dos lojistas",
    termsSeller:
      "O lojista é responsável pelas informações da loja e dos produtos, como nome, descrição, preços, imagens, disponibilidade e estoque, pelo atendimento aos compradores e pelo cumprimento das condições de venda que apresenta. Também responde pelas obrigações fiscais, tributárias e de documentação aplicáveis à sua operação e pelas autorizações que concede a integrações.",
    termsBuyerTitle: "4. Responsabilidades dos compradores",
    termsBuyer:
      "O comprador deve conferir produto, preço, endereço e demais dados antes de finalizar o pedido, informar informações corretas para contato e entrega e utilizar os meios de pagamento disponíveis. Compradores não precisam criar conta para fazer pedidos.",
    termsProductsTitle: "5. Produtos físicos e digitais",
    termsProducts:
      "A vitrine pode apresentar produtos físicos e digitais. Produtos físicos dependem de estoque, endereço de entrega e serviço de transporte disponível. Produtos digitais são entregues conforme a configuração do lojista, por download, link externo ou página do produto na vitrine. A natureza do produto e as condições de entrega devem ser apresentadas ao comprador antes da conclusão do pedido.",
    termsPaymentsTitle: "6. Pagamentos e integrações de terceiros",
    termsPayments:
      "A plataforma pode utilizar Mercado Pago, PayPal, Pix manual e outros meios disponíveis, além de serviços como Melhor Envio, ViaCEP, Brevo e Meta/WhatsApp. Esses serviços possuem regras próprias e podem exigir contas ou autorizações separadas. A Vitrine Criativa não substitui as condições desses provedores e não garante resultados que dependam deles.",
    termsDeliveryTitle: "7. Entregas e envio",
    termsDelivery:
      "Cotações de frete e prazos são estimativas geradas pelos provedores a partir dos dados informados. A conclusão da entrega de produtos físicos depende do lojista, do serviço de transporte e das informações fornecidas pelo comprador. Para produtos digitais, o acesso é liberado conforme a configuração do produto e as instruções enviadas ao comprador.",
    termsPrivacyTitle: "8. Privacidade e tratamento de dados",
    termsPrivacy:
      "A Vitrine Criativa trata dados pessoais para operar a plataforma, processar pedidos e manter integrações, conforme descrito na Política de Privacidade. Para exercer direitos ou pedir exclusão de dados, utilize os canais indicados nas páginas listadas ao final deste documento.",
    termsIntellectualTitle: "9. Propriedade intelectual",
    termsIntellectual:
      "Marcas, software, layout, textos e demais elementos da plataforma pertencem à Meell Criativa ou a seus licenciadores e não podem ser copiados, modificados ou distribuídos sem autorização. O conteúdo inserido pelo lojista continua sob sua responsabilidade; ao utilizá-lo na plataforma, o lojista autoriza a Vitrine Criativa a hospedá-lo, exibi-lo e enviá-lo às integrações contratadas para operar o serviço.",
    termsTerminationTitle: "10. Suspensão e encerramento de contas",
    termsTermination:
      "A Vitrine Criativa pode limitar ou encerrar o uso da plataforma em casos de violação destes termos, indícios de fraude, risco a usuários ou exigência legal, observando a legislação aplicável. O lojista pode desconectar integrações e solicitar a exclusão de dados conforme a página de exclusão. Dados que precisem ser retidos por obrigação legal podem ser mantidos conforme a Política de Privacidade.",
    termsLiabilityTitle: "11. Limitação de responsabilidade",
    termsLiability:
      "A plataforma oferece ferramentas para publicação de vitrines e gestão de pedidos. Não responde pelo conteúdo publicado pelo lojista, pela qualidade ou legalidade dos produtos, por descumprimento de prazos, por disputas de pagamento ou por falhas de serviços de terceiros. Nada nestes termos exclui direitos não renunciáveis previstos na legislação aplicável.",
    termsChangesTitle: "12. Alterações dos termos",
    termsChanges:
      "A versão vigente será sempre a publicada nesta página, com a data de atualização indicada no início. Quando houver alteração relevante, buscaremos comunicar pelos canais disponíveis da plataforma. Recomendamos conferir esta página periodicamente; se você não concordar com uma alteração, pode encerrar o uso e solicitar a exclusão dos dados.",
    termsSupportTitle: "13. Contato e suporte",
    termsSupport:
      "Dúvidas sobre estes termos ou sobre o uso da plataforma podem ser enviadas para vitrinecriativameell@gmail.com. Para questões de privacidade e para solicitações de exclusão, consulte as páginas indicadas ao final.",
    termsRelatedTitle: "Páginas relacionadas",
    termsRelatedIntro: "Para detalhes sobre tratamento de dados e exclusão, consulte:",
    termsPrivacyLink: "Política de Privacidade",
    termsDeletionLink: "Exclusão de dados",
    footerLabel: "Links legais",
    footerPrivacy: "Política de Privacidade",
    footerTerms: "Termos de Serviço",
    footerDeletion: "Exclusão de Dados",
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
    termsTitle: "Terms of Service",
    termsUpdated: "Last updated: November 29, 2026.",
    termsIntro:
      "These terms explain the rules for using Vitrine Criativa. By creating a store, buying from a published storefront, or using any platform feature, you declare that you are aware of these rules.",
    termsPlatformTitle: "1. The platform",
    termsPlatform:
      "Vitrine Criativa is a platform maintained by Meell Criativa for creating and publishing online storefronts, presenting products, and receiving orders through the available channels, including WhatsApp. These terms apply to sellers and buyers.",
    termsAccountTitle: "2. Registration and use",
    termsAccount:
      "To create a store, the seller provides the requested information and keeps the signup email valid. Anyone using the account must keep credentials confidential and report any known unauthorized use. Use of the platform must comply with applicable law and must not harm Vitrine Criativa, other users, or third parties.",
    termsSellerTitle: "3. Seller responsibilities",
    termsSeller:
      "The seller is responsible for store and product information, such as name, description, prices, images, availability, and stock, for assisting buyers, and for honoring the sales conditions they present. The seller is also responsible for tax, fiscal, and documentation obligations applicable to their operation and for the authorizations they grant to integrations.",
    termsBuyerTitle: "4. Buyer responsibilities",
    termsBuyer:
      "Buyers must check the product, price, address, and other details before completing an order, provide correct contact and delivery information, and use the available payment methods. Buyers do not need an account to place orders.",
    termsProductsTitle: "5. Physical and digital products",
    termsProducts:
      "The storefront may present physical and digital products. Physical products depend on stock, delivery address, and an available shipping service. Digital products are delivered according to the seller's settings, by download, external link, or the product page in the storefront. The nature of the product and delivery conditions must be presented to the buyer before the order is completed.",
    termsPaymentsTitle: "6. Payments and third-party integrations",
    termsPayments:
      "The platform may use Mercado Pago, PayPal, manual Pix, and other available methods, as well as services such as Melhor Envio, ViaCEP, Brevo, and Meta/WhatsApp. These services have their own rules and may require separate accounts or authorizations. Vitrine Criativa does not replace those providers' terms and does not guarantee results that depend on them.",
    termsDeliveryTitle: "7. Delivery and shipping",
    termsDelivery:
      "Shipping quotes and delivery times are estimates generated by providers from the information provided. Completion of physical delivery depends on the seller, the shipping service, and the information supplied by the buyer. For digital products, access is granted according to the product settings and the instructions sent to the buyer.",
    termsPrivacyTitle: "8. Privacy and data processing",
    termsPrivacy:
      "Vitrine Criativa processes personal data to operate the platform, process orders, and maintain integrations, as described in the Privacy Policy. To exercise rights or request data deletion, use the channels indicated on the pages listed at the end of this document.",
    termsIntellectualTitle: "9. Intellectual property",
    termsIntellectual:
      "Trademarks, software, layout, text, and other platform elements belong to Meell Criativa or its licensors and may not be copied, modified, or distributed without authorization. Content added by the seller remains their responsibility; by using it on the platform, the seller authorizes Vitrine Criativa to host it, display it, and send it to contracted integrations in order to operate the service.",
    termsTerminationTitle: "10. Suspension and account termination",
    termsTermination:
      "Vitrine Criativa may limit or terminate use of the platform in cases of violation of these terms, suspected fraud, risk to users, or legal requirement, in accordance with applicable law. The seller may disconnect integrations and request data deletion through the deletion page. Data that must be retained by legal obligation may be kept as described in the Privacy Policy.",
    termsLiabilityTitle: "11. Limitation of liability",
    termsLiability:
      "The platform provides tools for publishing storefronts and managing orders. It is not responsible for content published by the seller, product quality or legality, missed deadlines, payment disputes, or failures of third-party services. Nothing in these terms excludes non-waivable rights provided by applicable law.",
    termsChangesTitle: "12. Changes to these terms",
    termsChanges:
      "The current version is always the one published on this page, with the update date shown at the top. When there is a material change, we will seek to communicate it through the channels available on the platform. We recommend checking this page periodically; if you disagree with a change, you may stop using the service and request data deletion.",
    termsSupportTitle: "13. Contact and support",
    termsSupport:
      "Questions about these terms or about using the platform can be sent to vitrinecriativameell@gmail.com. For privacy matters and deletion requests, see the pages listed at the end.",
    termsRelatedTitle: "Related pages",
    termsRelatedIntro: "For details about data processing and deletion, see:",
    termsPrivacyLink: "Privacy Policy",
    termsDeletionLink: "Data deletion",
    footerLabel: "Legal links",
    footerPrivacy: "Privacy Policy",
    footerTerms: "Terms of Service",
    footerDeletion: "Data Deletion",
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
    termsTitle: "Términos de servicio",
    termsUpdated: "Última actualización: 29 de noviembre de 2026.",
    termsIntro:
      "Estos términos explican las reglas de uso de Vitrine Criativa. Al crear una tienda, comprar en una vitrina publicada o usar cualquier función de la plataforma, declaras conocer estas reglas.",
    termsPlatformTitle: "1. La plataforma",
    termsPlatform:
      "Vitrine Criativa es una plataforma mantenida por Meell Criativa para crear y publicar vitrinas en línea, presentar productos y recibir pedidos mediante los canales disponibles, incluido WhatsApp. Estos términos se aplican a vendedores y compradores.",
    termsAccountTitle: "2. Registro y uso",
    termsAccount:
      "Para crear una tienda, el vendedor informa los datos solicitados y mantiene válido el correo de registro. Quien use la cuenta debe conservar la confidencialidad de las credenciales y comunicar cualquier uso indebido conocido. El uso de la plataforma debe respetar la legislación aplicable y no puede perjudicar a Vitrine Criativa, a otros usuarios ni a terceros.",
    termsSellerTitle: "3. Responsabilidades del vendedor",
    termsSeller:
      "El vendedor es responsable de la información de la tienda y de los productos, como nombre, descripción, precios, imágenes, disponibilidad y stock, de la atención a los compradores y de cumplir las condiciones de venta que presenta. También responde por las obligaciones fiscales, tributarias y de documentación aplicables a su operación y por las autorizaciones que concede a las integraciones.",
    termsBuyerTitle: "4. Responsabilidades del comprador",
    termsBuyer:
      "El comprador debe revisar el producto, el precio, la dirección y demás datos antes de finalizar el pedido, proporcionar información correcta de contacto y entrega y utilizar los métodos de pago disponibles. Los compradores no necesitan cuenta para realizar pedidos.",
    termsProductsTitle: "5. Productos físicos y digitales",
    termsProducts:
      "La vitrina puede presentar productos físicos y digitales. Los productos físicos dependen del stock, la dirección de entrega y un servicio de envío disponible. Los productos digitales se entregan según la configuración del vendedor, mediante descarga, enlace externo o la página del producto en la vitrina. La naturaleza del producto y las condiciones de entrega deben mostrarse al comprador antes de finalizar el pedido.",
    termsPaymentsTitle: "6. Pagos e integraciones de terceros",
    termsPayments:
      "La plataforma puede utilizar Mercado Pago, PayPal, Pix manual y otros métodos disponibles, además de servicios como Melhor Envio, ViaCEP, Brevo y Meta/WhatsApp. Estos servicios tienen reglas propias y pueden exigir cuentas o autorizaciones separadas. Vitrine Criativa no sustituye las condiciones de esos proveedores y no garantiza resultados que dependan de ellos.",
    termsDeliveryTitle: "7. Entregas y envío",
    termsDelivery:
      "Las cotizaciones de envío y los plazos son estimaciones generadas por los proveedores a partir de los datos informados. La entrega de productos físicos depende del vendedor, del servicio de transporte y de la información proporcionada por el comprador. En los productos digitales, el acceso se habilita según la configuración del producto y las instrucciones enviadas al comprador.",
    termsPrivacyTitle: "8. Privacidad y tratamiento de datos",
    termsPrivacy:
      "Vitrine Criativa trata datos personales para operar la plataforma, procesar pedidos y mantener integraciones, tal como se describe en la Política de privacidad. Para ejercer derechos o solicitar la eliminación de datos, utiliza los canales indicados en las páginas listadas al final de este documento.",
    termsIntellectualTitle: "9. Propiedad intelectual",
    termsIntellectual:
      "Las marcas, el software, el diseño, los textos y demás elementos de la plataforma pertenecen a Meell Criativa o a sus licenciantes y no pueden copiarse, modificarse ni distribuirse sin autorización. El contenido añadido por el vendedor sigue bajo su responsabilidad; al usarlo en la plataforma, el vendedor autoriza a Vitrine Criativa a alojarlo, mostrarlo y enviarlo a las integraciones contratadas para operar el servicio.",
    termsTerminationTitle: "10. Suspensión y cierre de cuentas",
    termsTermination:
      "Vitrine Criativa puede limitar o cerrar el uso de la plataforma en casos de incumplimiento de estos términos, indicios de fraude, riesgo para usuarios o exigencia legal, respetando la legislación aplicable. El vendedor puede desconectar integraciones y solicitar la eliminación de datos mediante la página de eliminación. Los datos que deban conservarse por obligación legal pueden mantenerse según la Política de privacidad.",
    termsLiabilityTitle: "11. Limitación de responsabilidad",
    termsLiability:
      "La plataforma ofrece herramientas para publicar vitrinas y gestionar pedidos. No responde por el contenido publicado por el vendedor, la calidad o legalidad de los productos, el incumplimiento de plazos, las disputas de pago ni las fallas de servicios de terceros. Nada en estos términos excluye derechos irrenunciables previstos en la legislación aplicable.",
    termsChangesTitle: "12. Cambios en los términos",
    termsChanges:
      "La versión vigente será siempre la publicada en esta página, con la fecha de actualización indicada al inicio. Cuando haya un cambio relevante, procuraremos comunicarlo mediante los canales disponibles de la plataforma. Recomendamos consultar esta página periódicamente; si no estás de acuerdo con un cambio, puedes dejar de usar el servicio y solicitar la eliminación de datos.",
    termsSupportTitle: "13. Contacto y soporte",
    termsSupport:
      "Las dudas sobre estos términos o sobre el uso de la plataforma pueden enviarse a vitrinecriativameell@gmail.com. Para cuestiones de privacidad y solicitudes de eliminación, consulta las páginas indicadas al final.",
    termsRelatedTitle: "Páginas relacionadas",
    termsRelatedIntro: "Para detalles sobre el tratamiento de datos y la eliminación, consulta:",
    termsPrivacyLink: "Política de privacidad",
    termsDeletionLink: "Eliminación de datos",
    footerLabel: "Enlaces legales",
    footerPrivacy: "Política de Privacidad",
    footerTerms: "Términos de Servicio",
    footerDeletion: "Eliminación de Datos",
  },
});
