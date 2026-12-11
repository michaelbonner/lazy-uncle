import * as schema from "../drizzle/schema";
import db from "./db";
import { magicLinkEmail } from "./email-templates";
import { NotificationService } from "./notification-service";
import {
  afterPasskeyVerification,
  createEmailVerificationPasskeyRevoker,
  deleteUserPasskeys,
  enforceFreshSessionForPasskeyRegistration,
  resolvePasskeyRpConfig,
  resolvePasskeySignupUser,
} from "./passkey-registration";
import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { magicLink } from "better-auth/plugins";

const notificationService = new NotificationService();

const { rpID, origin } = resolvePasskeyRpConfig({
  PASSKEY_RP_ID: process.env.PASSKEY_RP_ID,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
});

const emailVerificationPasskeyRevoker = createEmailVerificationPasskeyRevoker(
  (userId) => deleteUserPasskeys(db, userId),
);

export const auth = betterAuth({
  appName: "Lazy Uncle",
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: schema,
  }),
  rateLimit: {
    customRules: {
      "/passkey/generate-register-options": {
        window: 60,
        max: 5,
      },
    },
  },
  databaseHooks: {
    user: {
      update: {
        before: emailVerificationPasskeyRevoker.before,
        after: emailVerificationPasskeyRevoker.after,
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      await enforceFreshSessionForPasskeyRegistration(ctx);
    }),
  },
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_ID as string,
      clientSecret: process.env.GITHUB_SECRET as string,
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
  plugins: [
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        await notificationService.sendEmail({
          to: email,
          subject: "Your Lazy Uncle sign-in link",
          ...magicLinkEmail(url),
        });
      },
    }),
    passkey({
      rpName: "Lazy Uncle",
      rpID,
      ...(origin ? { origin } : {}),
      registration: {
        requireSession: false,
        resolveUser: resolvePasskeySignupUser,
        afterVerification: afterPasskeyVerification,
      },
    }),
  ],
});
