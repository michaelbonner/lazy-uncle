import * as schema from "../drizzle/schema";
import { getAuthenticatorName, type passkey } from "@better-auth/passkey";
import { APIError, getSessionFromCtx } from "better-auth/api";
import { generateRandomString } from "better-auth/crypto";
import { eq, type SQL } from "drizzle-orm";
import { z } from "zod";

type PasskeyRegistrationOptions = NonNullable<
  NonNullable<Parameters<typeof passkey>[0]>["registration"]
>;

const passkeySignupEmailSchema = z.string().trim().toLowerCase().email();

export const PASSKEY_SIGNUP_ERROR_CODES = {
  INVALID_EMAIL: "INVALID_EMAIL",
  ACCOUNT_ALREADY_EXISTS: "ACCOUNT_ALREADY_EXISTS",
  SESSION_NOT_FRESH: "SESSION_NOT_FRESH",
} as const;

export function normalizePasskeySignupEmail(
  context: string | null | undefined,
): string | null {
  if (typeof context !== "string") return null;
  const parsed = passkeySignupEmailSchema.safeParse(context);
  return parsed.success ? parsed.data : null;
}

export function resolvePasskeyRpConfig(env: {
  PASSKEY_RP_ID?: string;
  BETTER_AUTH_URL?: string;
}): { rpID: string; origin: string | undefined } {
  const configuredUrl = env.BETTER_AUTH_URL?.trim() || undefined;
  let hostname = "localhost";
  let origin: string | undefined;

  if (configuredUrl) {
    try {
      const parsed = new URL(configuredUrl);
      hostname = parsed.hostname;
      origin = parsed.origin;
    } catch {
      // Fall back to localhost when BETTER_AUTH_URL is not a valid URL
    }
  }

  return {
    rpID: env.PASSKEY_RP_ID?.trim() || hostname,
    origin,
  };
}

function isPostgresUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && (error as { code?: unknown }).code === "23505") {
    return true;
  }
  if ("cause" in error) {
    return isPostgresUniqueViolation((error as { cause?: unknown }).cause);
  }
  return false;
}

export const resolvePasskeySignupUser: NonNullable<
  PasskeyRegistrationOptions["resolveUser"]
> = async ({ ctx, context }) => {
  const email = normalizePasskeySignupEmail(context);
  if (!email) {
    throw new APIError("BAD_REQUEST", {
      code: PASSKEY_SIGNUP_ERROR_CODES.INVALID_EMAIL,
      message: "Please enter a valid email address.",
    });
  }

  const existing = await ctx.context.internalAdapter.findUserByEmail(email);
  if (existing?.user) {
    throw new APIError("CONFLICT", {
      code: PASSKEY_SIGNUP_ERROR_CODES.ACCOUNT_ALREADY_EXISTS,
      message: "An account with this email already exists. Sign in instead.",
    });
  }

  // Defer DB user creation until WebAuthn registration succeeds in
  // afterVerification so cancelled prompts never leave orphan user rows.
  const pendingUserId = `pending_${generateRandomString(24, "a-z", "0-9")}`;
  return {
    id: pendingUserId,
    name: email,
    displayName: email,
  };
};

export const afterPasskeyVerification: NonNullable<
  PasskeyRegistrationOptions["afterVerification"]
> = async ({ ctx, verification, user, context }) => {
  const fallbackName = getAuthenticatorName(
    verification.registrationInfo?.aaguid,
  );

  // Authenticated user adding a passkey to their existing account (e.g. from Settings).
  const existingById = await ctx.context.internalAdapter.findUserById(user.id);
  if (existingById) {
    return {
      userId: existingById.id,
      name: fallbackName,
    };
  }

  // Unauthenticated passkey-first sign-up.
  const email = normalizePasskeySignupEmail(context);
  if (!email) {
    throw new APIError("BAD_REQUEST", {
      code: PASSKEY_SIGNUP_ERROR_CODES.INVALID_EMAIL,
      message: "Please enter a valid email address.",
    });
  }

  const existingByEmail =
    await ctx.context.internalAdapter.findUserByEmail(email);
  if (existingByEmail?.user) {
    throw new APIError("CONFLICT", {
      code: PASSKEY_SIGNUP_ERROR_CODES.ACCOUNT_ALREADY_EXISTS,
      message: "An account with this email already exists. Sign in instead.",
    });
  }

  let createdUser;
  try {
    createdUser = await ctx.context.internalAdapter.createUser(
      {
        email,
        name: email.split("@")[0] || email,
        emailVerified: false,
      },
      { method: "passkey" },
    );
  } catch (error) {
    if (isPostgresUniqueViolation(error)) {
      throw new APIError("CONFLICT", {
        code: PASSKEY_SIGNUP_ERROR_CODES.ACCOUNT_ALREADY_EXISTS,
        message: "An account with this email already exists. Sign in instead.",
      });
    }
    throw error;
  }

  return {
    userId: createdUser.id,
    name: fallbackName,
  };
};

const PASSKEY_REGISTER_PATHS = new Set([
  "/passkey/generate-register-options",
  "/passkey/verify-registration",
]);

/**
 * When `requireSession: false` is enabled for passkey sign-up, Better Auth skips
 * `freshSessionMiddleware` on passkey registration endpoints. Re-enforce session
 * freshness whenever an authenticated user adds a passkey to an existing account.
 */
export async function enforceFreshSessionForPasskeyRegistration(
  ctx: Parameters<typeof getSessionFromCtx>[0] & { path?: string },
) {
  if (!ctx.path || !PASSKEY_REGISTER_PATHS.has(ctx.path)) return;

  const session = await getSessionFromCtx(ctx);
  if (!session?.session) return;

  const freshAgeSeconds = ctx.context.sessionConfig?.freshAge ?? 60 * 60 * 24;
  if (freshAgeSeconds === 0) return;

  const createdAt = new Date(session.session.createdAt).getTime();
  if (Date.now() - createdAt >= freshAgeSeconds * 1000) {
    throw new APIError("FORBIDDEN", {
      code: PASSKEY_SIGNUP_ERROR_CODES.SESSION_NOT_FRESH,
      message:
        "Please sign in again before adding a new passkey to your account.",
    });
  }
}

/**
 * Prevents account pre-hijacking: Better Auth's `revokeUnprovenAccountAccess`
 * deletes accounts and sessions when an unverified user proves email ownership
 * (e.g. via magic link), but does not delete `passkey` rows. Track user updates
 * that set `emailVerified: true` and delete any pre-existing passkeys for that user.
 */
export function createEmailVerificationPasskeyRevoker(
  deletePasskeysForUser: (userId: string) => Promise<void>,
) {
  const emailVerificationContexts = new WeakSet<object>();

  return {
    before: async (
      data: { emailVerified?: boolean },
      context: object | null,
    ) => {
      if (data.emailVerified === true && context) {
        emailVerificationContexts.add(context);
      }
    },
    after: async (
      user: { id: string; emailVerified?: boolean },
      context: object | null,
    ) => {
      if (
        user.emailVerified === true &&
        context &&
        emailVerificationContexts.has(context)
      ) {
        emailVerificationContexts.delete(context);
        await deletePasskeysForUser(user.id);
      }
    },
  };
}

export async function deleteUserPasskeys(
  db: {
    delete: (table: typeof schema.passkeys) => {
      where: (cond: SQL | undefined) => PromiseLike<unknown>;
    };
  },
  userId: string,
) {
  await db.delete(schema.passkeys).where(eq(schema.passkeys.userId, userId));
}
