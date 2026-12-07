# Affiliate order attribution

Affiliate links are stable Agenda Creator Pro redirects that land on the existing
Vitrine checkouts. They preserve the official `produto` and `valor` IDs and add
`ref` plus an opaque `aff_click` UUID. No payment webhook or new checkout is
introduced; Agenda Creator Pro records commission only after its administrator
manually confirms the received Pix.

## Production activation

1. Run `supabase/fixes/20261207_affiliate_order_attribution.sql` in the
   production Supabase SQL Editor. It only adds nullable attribution columns and
   an index; it does not change RLS or existing orders.
2. Deploy the updated `payments` and `pix-manual` Edge Functions.
3. Deploy the `affiliate-identity` Edge Function. It verifies the authenticated
   owner of the `meell-criativa` catalog and returns identity only for referral
   codes on that owner's orders; it never returns Pix keys or the affiliate
   directory.
4. Set the same high-entropy `AFFILIATE_LOOKUP_SECRET` in the Supabase Edge
   Function secrets and the Agenda Creator Pro Railway service. The Vitrine
   function uses it only for the server-to-server identity lookup.

Before the SQL is present, both order-creation paths retry without the optional
referral columns so existing checkout still works. Such fallback orders cannot
carry attribution; Agenda Creator Pro keeps affiliate links disabled until its
`AFFILIATE_CHECKOUT_READY=true` gate is enabled after the above steps.

The Orders panel displays an affiliate's name and e-mail only when the viewer
owns the main `meell-criativa` store and the private identity function verifies
that ownership. Other storefront owners only see the referral code on their own
orders.

The Agenda Creator Pro `/affiliate` menu lets each signed-in affiliate save a
phone number and Pix key; the profile remains encrypted in the Railway SQLite
ledger. It also shows their own commission/sales history. Manual admin
confirmation of a sale writes an unread notification in the same SQLite
transaction; it remains in the affiliate menu until acknowledged. No payment
webhook is used for affiliate commissions.
