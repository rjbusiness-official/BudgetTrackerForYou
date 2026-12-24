# BudgetTrackerForYou

Website: https://rjbusiness-official.github.io/BudgetTrackerForYou/

This copy uses Supabase project `ntvaylvjqeculcgdsanw`. The original BudgetTracker repository and database are separate.

## Accounts

- Sign in with your own email and password.
- The first admin is `rj.business0416@gmail.com`. Initial credentials are saved locally in `outputs/admin-login.txt`, which is ignored by Git.
- After signing in, use **Account > Change password** to choose your own password.
- Admins see **Manage users**, where they create normal accounts with a name, email, and password of at least 12 characters.
- Public sign-ups are disabled. Admin privileges are stored in trusted Auth `app_metadata`, verified on the server for every account-management request.
- Every account, including the admin, has a private budget. The admin can manage account details but cannot view another account's finances.

## Data storage

`public.user_budgets` has one row per Auth user, keyed by `owner_id`. Row level security restricts reads, inserts, updates, and deletes to that account.

Budgets load from Supabase before editing is enabled. Financial records are not restored from or saved to a shared browser cache. Switching accounts remounts the budget workspace. New accounts start with no income, expenses, debts, or savings, and use the current Manila month.

The former `household_budgets` records were cleared and frontend access to that table was revoked. The old cache belonging to this copy is removed when the new app opens a signed-in workspace. The original application's cache keys and Supabase project are not modified.

## GitHub Pages deployment

Set **Settings > Pages > Source** to **GitHub Actions**. Pushes to `main` build and publish `dist-github`. The workflow also checks TypeScript and account security tests. Only a frontend publishable key is included; server keys must never be added to frontend code or workflow variables.

## Supabase deployment

Run from this project directory after authenticating the official CLI with `npx supabase login`.

```sh
npx supabase db push --remote=ntvaylvjqeculcgdsanw --yes
npx supabase functions deploy admin-users --remote=ntvaylvjqeculcgdsanw --use-api --yes
npx supabase config diff --remote=ntvaylvjqeculcgdsanw
npx supabase config push --remote=ntvaylvjqeculcgdsanw --yes
```

Review the config diff before pushing settings. The minimal config declares only disabled public sign-up and JWT verification for the admin function. Undeclared hosted settings are preserved.

The Edge Function uses Supabase's built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` server environment variables. Gateway JWT verification stays enabled. Its handler also verifies the caller through Auth and checks the current admin role.

`scripts/provision-admin.ps1` is a one-time bootstrap for the named admin and project. It securely reads the server key into memory, preserves existing passwords, and never prints credentials. Do not run it against other projects.

`supabase/operations/clear-existing-budget-data.sql` is a destructive, one-time cleanup, deliberately excluded from migrations. Do not rerun it during ordinary deployments: it deletes financial records while preserving login accounts.

## Verification

```sh
npm ci
npm run build:github
npm run typecheck:github
npm run test:accounts
npx supabase db query --remote=ntvaylvjqeculcgdsanw --file supabase/tests/user-budget-isolation.sql --yes
```

The SQL isolation test rolls back all test records. `scripts/verify-user-isolation.mjs` additionally tests the live Auth, Edge Function, and Data API with disposable accounts, then removes them. It needs CLI access and the current admin password in the ignored local login file. Never commit that file.

For local static preview, put the project's URL and publishable key in `.env.local`, then run `npm run preview:github` after building.

The broader pre-existing test suite currently has two unrelated expectation failures: default expense-type ordering and transaction datetime preservation. The account tests, both builds, and GitHub frontend typecheck pass.
