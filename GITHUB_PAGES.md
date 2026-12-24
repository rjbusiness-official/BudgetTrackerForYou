# BudgetTrackerForYou: GitHub Pages + Supabase

This copy uses its own Supabase project: `ntvaylvjqeculcgdsanw`.
The original BudgetTracker project and database are separate.

## Authentication

In the BudgetTrackerForYou Supabase project, open Authentication > Users > Add user > Create new user.
Use `rj.business0416@gmail.com`, choose a strong new password, and enable Auto Confirm User.
The app accepts username `narding` or the user's email address.
Do not store passwords or service-role keys in this repository.

## Database

The `public.household_budgets` table is configured with row level security.
Signed-in users can read and modify only rows whose owner_id matches their user ID.
The new app uses household ID `budget-tracker-for-you-household` and a separate browser cache.
No original budget records have been copied.

## Deployment

1. In BudgetTrackerForYou on GitHub, open Settings > Pages.
2. Set Source to GitHub Actions.
3. Push to main or run Deploy Budget Tracker to GitHub Pages from Actions.

The workflow runs `npm ci` and `npm run build:github`, then publishes `dist-github`.
Only the frontend publishable key is included in the workflow.

## Local preview

Set the VITE_SUPABASE values in .env.local, then run:

```sh
npm ci
npm run build:github
npm run preview:github
```
