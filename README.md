# My days

A journal with daily, monthly and yearly bulleted lists. Built with React, Vite, Tailwind CSS (component styles) and Sass (color themes, in `src/themes.scss`).

Entries are saved in the browser. With Supabase set up, they also sync to your own account there. They are never part of this repository.

Backups can be locked with a password (`src/backup.js`). A forgotten backup password can't be recovered.

## Sync with Supabase

1. Run `supabase/setup.sql`, then `supabase/delete-account.sql`, in the project's SQL Editor.
2. Add yourself under Authentication > Users, and turn off new sign-ups.
3. Put the project URL and publishable key in `.env`. Both are safe to publish. A secret key is not.
4. For "Forgot password", set up custom SMTP under Authentication, then paste `supabase/reset-email.html` into the Reset password email template. Then set `CAN_RESET` to `true` in `src/Account.jsx`. It's off for now.
5. For "Continue with Google", create a Web application OAuth client in Google Cloud with `https://<project>.supabase.co/auth/v1/callback` as its redirect URI. Put its ID and secret in Supabase under Authentication > Sign In / Providers > Google, and add this site's address under URL Configuration > Redirect URLs. The secret goes nowhere else.

## Run it

    npm install
    npm run dev

Every push to `main` is built and published by Cloudflare at https://my-days.lvnaa.workers.dev.
