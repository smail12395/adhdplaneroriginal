# Vercel deployment

Use two Vercel projects from the same repository. Vercel documents this
layout for monorepos and supports Express as a single function.

1. Import the repository as a backend project with root directory `backend`.
   Select Express if detection needs adjustment. The entry point is
   `src/index.js`. Keep access to files outside the root directory enabled
   for the shared workspace package.
2. Import it again with root directory `frontend` and the Vite preset.
   Build with `npm run build` and use output directory `dist`. Enable
   access to the shared workspace package here as well. The included
   rewrite supports direct links to client routes.
3. Set `VITE_API_BASE_URL` in the frontend project to the backend origin.
   Set the backend's `MONGODB_URI`, `CLIENT_ORIGIN` and
   `FRONTEND_URL` for your deployment. Supply the other environment
   settings used by the existing application from `.env.example`.
   Redeploy the frontend after changing build-time variables.
4. Check `/api/v1/health` on the backend and exercise task creation,
   Brain Dump conversion and focus-session saving through the frontend.
   The local development entry point remains `npm run dev`.

The Hobby plan is for personal, non-commercial use. A commercial product
needs an appropriate plan. Function and usage limits apply, and MongoDB
hosting is separate. Verify the current limits before launch.

References

- https://vercel.com/docs/monorepos
- https://vercel.com/docs/frameworks/backend/express
- https://vercel.com/docs/frameworks/frontend/vite
- https://vercel.com/docs/plans/hobby
- https://vercel.com/legal/terms
