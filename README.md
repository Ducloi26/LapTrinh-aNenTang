# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

## MoodFlow API (Discover and My Music)

The Express API runs on port `3000`. Configure `backend/.env` with
`SUPABASE_URL` and `SUPABASE_ANON_KEY`, then start it from the repository root:

```bash
npm run server
```

Set `EXPO_PUBLIC_API_URL` in the app environment to the API's reachable base
URL when using a simulator or physical device (for example,
`http://<computer-ip>:3000`). The app defaults to `http://localhost:3000`.

Before using listening statistics, run
[`backend/supabase/analytics_functions.sql`](./backend/supabase/analytics_functions.sql)
in the Supabase SQL Editor. The API uses the existing `journeys` table for
public Discover content; it does not require a separate curated-journeys table.

### Endpoints

| Method | Path | Access |
| --- | --- | --- |
| `GET` | `/api/discover?q=&activity=&mood_to=` | Public |
| `GET` | `/api/my-music/journeys` | Bearer token |
| `PATCH` | `/api/my-music/journeys/:id` | Bearer token |
| `DELETE` | `/api/my-music/journeys/:id` | Bearer token |
| `PATCH` | `/api/my-music/journeys/:id/public` | Bearer token |
| `GET` | `/api/my-music/favorites` | Bearer token |
| `POST`, `DELETE` | `/api/my-music/favorites/:trackId` | Bearer token |
| `GET`, `DELETE` | `/api/my-music/history` | Bearer token |
| `GET` | `/api/my-music/stats` | Bearer token |

For private endpoints, send the Supabase access token in the
`Authorization: Bearer <access-token>` header. My Music requests are scoped to
the authenticated user.

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.


