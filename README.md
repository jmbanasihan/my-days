# My days

A journal with daily, monthly and yearly bulleted lists. Built with React, Vite, Tailwind CSS (component styles) and Sass (color themes, in `src/themes.scss`).

Entries are saved in the browser. With Supabase set up, they also sync to your own account there. They are never part of this repository.

Backups can be locked with a password (`src/backup.js`). A forgotten backup password can't be recovered.

## Sync with Supabase

1. Run `supabase/setup.sql` in the project's SQL Editor.
2. Add yourself under Authentication > Users, and turn off new sign-ups.
3. Put the project URL and publishable key in `.env`. Both are safe to publish. A secret key is not.
4. For "Forgot password", set up custom SMTP under Authentication, then paste `supabase/reset-email.html` into the Reset password email template.

## Run it

    npm install
    npm run dev

Every push to `main` is built and published by Cloudflare at https://my-days.lvnaa.workers.dev.
