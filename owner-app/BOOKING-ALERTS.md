# Android booking notifications

1. Run ../supabase/booking-notifications.sql in the Supabase SQL Editor on the same project as the website. It installs pg_net and a trigger for new confirmed bookings.
2. From owner-app run `npx eas-cli@latest login` and `npx eas-cli@latest init`. If dynamic configuration prevents automatic linking, copy the project UUID into expo.extra.eas.projectId in app.json. Verify it with `npx expo config --type public`.
3. Register Android package com.gbcastle.manager in Firebase. In the EAS project dashboard add the downloaded google-services.json as a file variable named GOOGLE_SERVICES_JSON for the preview environment. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY from .env.local as plain text variables there too.
4. Follow [Expo FCM v1 setup](https://docs.expo.dev/push-notifications/fcm-credentials/) to upload the matching private Firebase service account key using `npx eas-cli@latest credentials` for Android push notifications. Keep that key outside the repository and app. This trigger uses the default Expo Push Service configuration without an access token.
5. Run `npx eas-cli@latest build --platform android --profile preview`. Install the APK, log in as staff, and allow notifications. Background the app and check the next confirmed reservation. Tap the alert to open Bookings.

Expo Go uses the foreground Supabase Realtime banner only. Push delivery is best effort. The trigger queues a request per registered active session after commit and does not retry failures or process delivery receipts. Lock-screen messages omit guest details.
