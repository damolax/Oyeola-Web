# SAY MARVEL

Travel technology, OTA distribution and booking operations support for tour operators and experience providers.

## Website

This repository contains the SAY MARVEL website, built from an authorised source project and adapted for the SAY MARVEL brand.

## Core services

- Booking system setup and configuration
- OTA distribution and listing support
- Booking operations and virtual operational assistance
- Travel business website design and improvement

## Public pages

- `/` — homepage
- `/services` — service overview
- `/services/booking-systems`
- `/services/ota-distribution`
- `/services/booking-operations`
- `/services/travel-websites`
- `/about`
- `/contact`

## Deployment and backend

The frontend is a static website with serverless API routes for the content system and enquiry capture. Deploy using the project’s Vercel configuration and configure a dedicated SAY MARVEL database, storage and email provider before enabling CMS or production lead storage.

**Important:** Do not connect this deployment to the original source owner's production database, object-storage bucket, email account, domains or other credentials. Create separate SAY MARVEL infrastructure and set its environment variables in the deployment dashboard. Never commit secrets to this repository.

## Before launch

- Configure and test the dedicated database and admin authentication.
- Set up the SAY MARVEL enquiry inbox and verify delivery.
- Replace any remaining sample or inherited portfolio content with work SAY MARVEL is authorised to display.
- Confirm legal business details, privacy policy, contact details and domain.
- Run mobile, accessibility, SEO and enquiry-form checks.
- Add the live production domain to canonical URLs and sitemap.

### SAY MARVEL environment variables

Configure these only in the SAY MARVEL deployment:

- `SAY_MARVEL_DATABASE_URL` — dedicated SAY MARVEL Neon Postgres connection string.
- `SAY_MARVEL_STORAGE_ENDPOINT` — dedicated SAY MARVEL Neon Object Storage endpoint.
- `SAY_MARVEL_STORAGE_BUCKET` — dedicated SAY MARVEL media bucket.
- `SAY_MARVEL_STORAGE_ACCESS_KEY_ID` and `SAY_MARVEL_STORAGE_SECRET_ACCESS_KEY` — credentials for that bucket.
- `SAY_MARVEL_STORAGE_REGION` — storage region, if different from the default.
- `SAY_MARVEL_NOTIFY_EMAIL` — inbox that should receive project enquiries.
- `SAY_MARVEL_SITE_URL` — public site origin used for admin activation links.
- `SAY_MARVEL_FROM_EMAIL` and `RESEND_API_KEY` — verified sender and Resend API key for notifications and admin invitations.

The API deliberately reads SAY MARVEL-specific database and storage variables. Do not copy the source owner's environment values into this project.
