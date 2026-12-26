# GB Castle owner app product record

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Stack

React Native with Expo, requested as a native React app.

## Users

The property owner and authorized staff use the app to review customer reservations and maintain room availability and prices.

## Product Purpose

Give GB Castle staff a mobile tool to see current reservations and update the rates and availability of the property’s eight rooms.

## Product Positioning

This app manages one property’s physical inventory: two villas, each with two floors and two rooms per floor. One villa is air conditioned and one is not.

## Operating Context

Staff use the app on a phone while handling reservations, offline arrivals, room maintenance, and rate changes. The customer website stores bookings in Supabase and confirms a reservation when every room on a selected floor remains available for the requested dates.

## Capabilities and Constraints

Staff sign in, review bookings, set a nightly price in rupees for each whole floor, and block or unblock rooms for offline bookings or maintenance. A floor can be blocked by selecting its two rooms. Supabase is the shared database. Staff must have an authorized Supabase Auth account.

Payment handling, notifications, staff invitation workflow, and store publishing have not been specified. No rates or booking examples should be invented.

## Brand Commitments

The product is GB Castle in Yelagiri, Tamil Nadu. Its customer site uses forest green and quiet neutral surfaces.

## Evidence on Hand

The customer website and Supabase schema are in the project. The app must use the existing tables and RPC functions. No real price data or live booking sample is supplied in the source files.

## Product Principles

- Make today’s bookings and blocked rooms immediately understandable.
- Keep price edits explicit and scoped to one floor, including both rooms.
- Keep booking records accessible only to authorized staff.
- Treat customer-provided names, email addresses, and phone numbers as private booking information.
- Show a clear saved or failed state after every database action.

## Accessibility & Inclusion

Use native accessible controls, readable system text sizing, safe areas, large touch targets, and clear textual states that do not depend on color alone.

