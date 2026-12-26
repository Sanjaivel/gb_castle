# GB Castle Manager

A phone-first React Native app for the property owner and authorized staff.

## Start

1. Keep `.env.local` in this folder with the Supabase project URL and publishable key. It is ignored by Git.
2. Run `npm start` and open the project in Expo Go, or run `npm run android` with an Android emulator/device.
3. Sign in with your username and password. Existing email accounts can still use their email and password.
4. The app remembers the session on this phone. Use the sign-out button in the header before handing a shared phone to another person.

## Manage staff

Run `../supabase/app-users.sql` after setting up the owner account. See `../supabase/README.md` for owner selection. Without this update, existing accounts can sign in but the Users tab cannot manage access.

The app calls the `hyper-endpoint` Edge Function described in `../supabase/README.md`. In **Users → Add user**, the owner enters a unique username and confirms the new password. Staff can sign in immediately with those credentials. No email or invitation is needed.

Usernames are case-insensitive and use 3–30 letters, digits, underscores or hyphens, starting with a letter or digit. Passwords require at least 10 characters and at most 72 UTF-8 bytes. Removed usernames stay reserved because removing access retains the Auth account.

Removing a member revokes their app permissions without deleting their Supabase Auth account or any bookings. The app rechecks membership on refresh, when returning to the foreground, and once a minute while active. Staff cannot view the user directory or change membership.

## What staff can do

- See arrivals, ongoing stays, active blocks, upcoming bookings, and room occupancy.
- Search bookings and view guest contact details.
- Open Rooms and tap Edit price on a villa’s ground or upper floor. Save the nightly total in rupees for both rooms. Existing bookings keep their saved totals.
- Block one room or both rooms on a floor for maintenance or an offline reservation.
- Remove scheduled blocks.

The app subscribes to Supabase Realtime for booking, room calendar, and price changes. The database script adds those tables to the `supabase_realtime` publication when it exists. Manual refresh is available in the header.

