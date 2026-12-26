# GB Castle

A villa booking website and React Native staff app for GB Castle in Yelagiri. Guests reserve whole floors, while staff manage availability, nightly rates, and reservations through Supabase.

## How bookings work

GB Castle has two villas, one air-conditioned and one non-AC. Each villa has a ground floor and an upper floor, with two rooms per floor.

| Selection | Rooms reserved |
| --- | ---: |
| One floor | 2 |
| Two floors, in either or both villas | 4 |
| Three floors | 6 |
| Both villas | 8 |

Guests select dates, enter a guest count, choose available floors, and review the total in Indian rupees. They can also request a campfire or indoor and outdoor games. Supabase confirms the reservation automatically if the floors are still available and the price matches the reviewed total.

Blocking even one room makes its entire floor unavailable online for overlapping dates. A new stay can start on the previous guest's checkout date. The property uses India Standard Time.

## Staff app

- **Overview** shows which rooms are open, booked, or blocked today.
- **Bookings** lets staff search reservations and filter by Upcoming, Past, or All.
- **Rooms** lets staff change the nightly price for a whole floor and block rooms or floors for maintenance and offline stays. Existing reservations keep their original totals.
- **Users** lets the owner add staff accounts and revoke access.

The app subscribes to booking, calendar, and price updates through Supabase Realtime. Push notifications are disabled.

## Run locally

Use Node.js and npm for the Expo app, Python 3 for the local website server, and a Supabase project shared by both clients. Use a separate project for test bookings.

### 1. Set up a new Supabase project

1. Run [schema.sql](supabase/schema.sql) in the Supabase SQL Editor, followed by [booking-extras.sql](supabase/booking-extras.sql).
2. Create the first owner in Supabase Authentication with an email and password. Copy the user's UUID and replace the placeholder below before running the query.

   ```sql
   insert into public.owner_users (user_id)
   values ('YOUR-OWNER-UUID');
   ```

3. Run [app-users.sql](supabase/app-users.sql) with the owner as the only member. For an existing installation with multiple members, follow the [database setup guide](supabase/README.md) to choose the owner.
4. To create staff accounts from the app, deploy [the Edge Function](supabase/functions/hyper-endpoint/index.ts) as `hyper-endpoint` in the same project.

### 2. Configure both clients

From the repository root in PowerShell, create the local files if they do not already exist.

```powershell
if (!(Test-Path supabase-config.js)) { Copy-Item supabase-config.example.js supabase-config.js }
if (!(Test-Path owner-app/.env.local)) { Copy-Item owner-app/.env.example owner-app/.env.local }
```

Replace the placeholders in both files with the same project URL and **publishable key**. Git ignores both local files. Browser configuration is visible to visitors, so never put a service-role key, database password, or other private credential in either client.

### 3. Start the owner app

```powershell
Set-Location owner-app
npm ci
npm start
```

Scan the QR code with Expo Go on a compatible phone. Sign in with the owner's email and password. Open **Rooms** and set a nightly rate for each floor before accepting reservations. Staff can sign in with the usernames and passwords created by the owner.

See the [owner app guide](owner-app/README.md) for daily operations.

### 4. Start the guest website

In a second terminal at the repository root, run the local server.

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000). The website uses HTML, CSS, and JavaScript with no build step.

## Verify the setup

On a test project, book one floor for two nights. Confirm the reservation appears in **Bookings**, then search the same dates on the website. That floor should be unavailable. Check that it becomes available on the checkout date if there are no other stays or blocks.

Run the app checks from `owner-app`.

```powershell
npm run lint
npx tsc --noEmit
```

## Website deployment

Publish the HTML and CSS files, `script.js`, `favicon.svg`, and the `property/` images. Supply `supabase-config.js` during deployment because Git excludes it. Keep the app directory, database scripts, and local environment files outside the public website directory.
