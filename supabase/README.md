# Supabase setup for GB Castle

Run `booking-extras.sql` once after `schema.sql` for optional activity requests. The website records one total guest count. Existing booking details are preserved.

1. Create a Supabase project.
2. Open **SQL Editor** in the project dashboard and run the contents of `schema.sql`.
3. Copy the project URL and the **publishable key** from **Project Settings → API** into `../supabase-config.js`.
4. Create the owner's account in Supabase Auth. Add that account's UUID to `public.owner_users` using the SQL Editor.
5. Run `app-users.sql` in the SQL Editor to enable the Users tab. Existing installations only need this additional file. With a single existing member, the script makes that member the owner. If multiple members already exist, replace `owner_id uuid := null;` near the top with `owner_id uuid := 'YOUR-OWNER-UUID';` using the owner's Auth UUID. Other existing members keep staff access. Running the script again preserves the owner.

The browser uses only the publishable key. Never put a `service_role` key in website files.

The customer website supports live floor availability and atomic booking confirmation. The schema also includes owner-only functions for room blocks, floor price updates, booking cancellation, and block removal.

For projects already using `website-prices.sql`, apply `floor-pricing.sql` once and reload the staff app and website. New projects have floor pricing in `schema.sql`. Both clients read `get_floor_rates()`. The staff app saves one full nightly amount in rupees for both rooms using `owner_set_floor_price`. The database splits it between the two room records in one transaction to preserve the existing reservation calculation. The old room price editor is disabled.

## Staff usernames

Configure `../owner-app/.env.local` using `../owner-app/.env.example`. After running `app-users.sql`, open **Edge Functions** in the same Supabase project. Update `hyper-endpoint` using `functions/hyper-endpoint/index.ts`. For a new project, create the function under that same name. Keep JWT verification enabled. The function uses the server's Supabase environment variables. Never put a service role key in the phone app.

The function checks the caller's identity and owner permissions before creating a confirmed Auth account with a non-deliverable internal identifier ending in `@staff.gbcastle.invalid`. Only newly created accounts receive staff membership. Supabase Auth handles the password. The phone app never writes passwords to the property tables. Existing email accounts and outstanding email approvals still work. New username accounts do not use email verification or email recovery.

The owner app listens to Supabase Realtime for bookings, room calendar blocks, and room price changes. Re-run `schema.sql` after installing the owner app so its idempotent publication setup can add any missing tables to `supabase_realtime`. Manual refresh is also available in the app.

