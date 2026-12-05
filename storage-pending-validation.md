# Etapa 13 — validações funcionais concluídas e pendentes

**Audit run:** 2026-12-05T10:08:48.478Z · somente leitura, sem pedidos/pagamentos ou envio de mensagens.

## Matriz de validação

| Área | Resultado | Evidência/limite |
|---|---|---|
| Integridade dos 19 WebPs | **Passou 19/19** | GET público atual, HTTP 200, `image/webp`; SHA-256 dos bytes baixados igual ao manifesto de produção. |
| Integridade dos 19 backups originais | **Passou 19/19** | Leitura local em `C:\Secure\Backups\vitrine-webp-batch-01-20261205T085256Z`; tamanho e SHA-256 conferidos, sem escrita nos backups. |
| Referências DB da migração | **Passou 19/19** | Cada índice/campo original gravado na migração ainda aponta ao seu novo path WebP. |
| Referência legada DB | **0 ocorrências atuais** | Varredura GET read-only de 270 produtos, 18 banners, 37 catálogos e 23 `orders.items`; inclui configuração desktop/mobile e campos de logo/capa/share/perfil/QR. Resultado só cobre os campos consultados, não terceiros. |
| URL antiga em Storage | **Passou 19/19 agora** | HEAD 200, bytes e MIME original. Não prova dependência externa nem disponibilidade depois de futura exclusão. |
| Catálogos públicos / produtos | **Passou previamente 7/7** | Navegação desktop-class em viewport 800×537, lista e detalhes; 15 paths WebP de produto e perfis aparecem carregados no teste anterior. |
| Banners | **Passou previamente 3/3** | Três banners selecionados carregados/decodificados na vitrine. |
| Checkout | **Passou previamente 7/7** | Carrinho e formulário abriram; nenhum botão de finalizar/pagar foi acionado. Zero pedidos, pagamentos ou mensagens de teste. |
| Preview de compartilhamento (Open Graph) | **Passou 7/7 parcialmente** | Neste teste, `og:title`, descrição e `og:image` presentes; os sete `og:image` responderam 200. Não foi feito compartilhamento externo nem verificação do cache Facebook/WhatsApp/Meta. |
| Editor dos catálogos migrados | **Pendente/bloqueado** | Sessão autenticada disponível é do catálogo `martins-dias`, com zero produtos; não é proprietário dos sete catálogos do lote. Não editei ou salvei nada. |
| Mobile real/emulado | **Pendente/bloqueado** | Browser conectado não oferece controle de emulação de dispositivo/viewport. 800×537 não substitui teste em celular/390px/Safari/WebView. |
| Desktop largo | **Pendente** | O teste interativo disponível usou 800 CSS px; falta execução/revisão em largura desktop real (ex. ≥1280px) e janela/zoom do navegador definidos. |
| Compartilhar o link efetivamente | **Pendente** | Nenhum share sheet, WhatsApp, Telegram, Facebook, e-mail ou mensagem foi acionado; evita envio externo sem autorização e conta de teste controlada. |

## Erros/limites observados

- A tentativa anterior de usar `supabase db query --linked` foi bloqueada pela rede IPv6 antes de executar a instrução. A checagem das referências foi feita em seguida usando somente GET read-only no PostgREST, com apenas os campos de imagem listados na tabela acima; nenhum SQL mutável foi emitido.
- No teste atual de metadados públicos, `catalog_visits` respondeu HTTP 403 em **6 das 7** vitrines. As imagens e os `og:image` responderam HTTP 200; o 403 é do registro de visita/analytics e não é falha da migração WebP. Não criei ou alterei nenhum registro para contornar isso.
- URLs antigas ainda respondem porque os objetos originais continuam no bucket. Essa observação não deve ser confundida com validação de redirect depois de uma futura retirada.

## O que falta para encerrar toda a matriz

1. Uma sessão autenticada de um dos proprietários do lote (ou acesso autorizado a catálogo de teste com produtos) para abrir/editar imagens no editor, sem salvar ou subir arquivo sem consentimento.
2. Testes em celular real e desktop largo com a pessoa autorizada, incluindo galerias, upload-preview sem salvar, banner, checkout sem envio e teste de orientação/tela.
3. Teste de compartilhamento somente com link/conta controlada e autorização explícita antes de acionar qualquer destino externo; verificar a prévia no WhatsApp/Meta após o envio autorizado.

**Nenhuma limitação acima autoriza aposentadoria dos URLs antigos.**
