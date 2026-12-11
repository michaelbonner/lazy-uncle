import {
  afterPasskeyVerification,
  createEmailVerificationPasskeyRevoker,
  enforceFreshSessionForPasskeyRegistration,
  normalizePasskeySignupEmail,
  PASSKEY_SIGNUP_ERROR_CODES,
  resolvePasskeyRpConfig,
  resolvePasskeySignupUser,
} from "./passkey-registration";
import { APIError } from "better-auth/api";
import { describe, expect, it, vi } from "vitest";

const mockGetSessionFromCtx = vi.fn();

vi.mock("better-auth/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("better-auth/api")>();
  return {
    ...actual,
    getSessionFromCtx: (...args: unknown[]) => mockGetSessionFromCtx(...args),
  };
});

function createMockContext(overrides?: {
  findUserByEmail?: ReturnType<typeof vi.fn>;
  findUserById?: ReturnType<typeof vi.fn>;
  createUser?: ReturnType<typeof vi.fn>;
}) {
  return {
    context: {
      internalAdapter: {
        findUserByEmail:
          overrides?.findUserByEmail ?? vi.fn().mockResolvedValue(null),
        findUserById: overrides?.findUserById ?? vi.fn().mockResolvedValue(null),
        createUser:
          overrides?.createUser ??
          vi.fn().mockResolvedValue({
            id: "created-user-1",
            email: "new@example.com",
            name: "new",
            emailVerified: false,
          }),
      },
    },
  } as unknown as Parameters<typeof resolvePasskeySignupUser>[0]["ctx"];
}

describe("normalizePasskeySignupEmail", () => {
  it("trims and lowercases valid email addresses", () => {
    expect(normalizePasskeySignupEmail("  Alice@Example.COM  ")).toBe(
      "alice@example.com",
    );
  });

  it("returns null for empty, null, or invalid emails", () => {
    expect(normalizePasskeySignupEmail(null)).toBeNull();
    expect(normalizePasskeySignupEmail(undefined)).toBeNull();
    expect(normalizePasskeySignupEmail("")).toBeNull();
    expect(normalizePasskeySignupEmail("not-an-email")).toBeNull();
  });
});

describe("resolvePasskeyRpConfig", () => {
  it("uses PASSKEY_RP_ID when set and derives origin from BETTER_AUTH_URL", () => {
    expect(
      resolvePasskeyRpConfig({
        PASSKEY_RP_ID: "lazyuncle.net",
        BETTER_AUTH_URL: "https://www.lazyuncle.net",
      }),
    ).toEqual({
      rpID: "lazyuncle.net",
      origin: "https://www.lazyuncle.net",
    });
  });

  it("derives rpID from BETTER_AUTH_URL hostname when PASSKEY_RP_ID is unset", () => {
    expect(
      resolvePasskeyRpConfig({
        BETTER_AUTH_URL: "https://preview.lazyuncle.net/app",
      }),
    ).toEqual({
      rpID: "preview.lazyuncle.net",
      origin: "https://preview.lazyuncle.net",
    });
  });

  it("falls back to localhost when env vars are missing", () => {
    expect(resolvePasskeyRpConfig({})).toEqual({
      rpID: "localhost",
      origin: undefined,
    });
  });
});

describe("resolvePasskeySignupUser", () => {
  it("rejects invalid email context with BAD_REQUEST", async () => {
    const ctx = createMockContext();

    try {
      await resolvePasskeySignupUser({ ctx, context: "not-an-email" });
      expect.unreachable("Should have thrown BAD_REQUEST");
    } catch (err) {
      expect(err).toBeInstanceOf(APIError);
      expect((err as APIError).status).toBe("BAD_REQUEST");
      expect((err as APIError).body?.code).toBe(
        PASSKEY_SIGNUP_ERROR_CODES.INVALID_EMAIL,
      );
    }
  });

  it("rejects existing email with CONFLICT to prevent account takeover", async () => {
    const findUserByEmail = vi.fn().mockResolvedValue({
      user: { id: "existing-1", email: "taken@example.com" },
      accounts: [],
    });
    const ctx = createMockContext({ findUserByEmail });

    try {
      await resolvePasskeySignupUser({ ctx, context: "Taken@Example.com" });
      expect.unreachable("Should have thrown CONFLICT");
    } catch (err) {
      expect(err).toBeInstanceOf(APIError);
      expect((err as APIError).status).toBe("CONFLICT");
      expect((err as APIError).body?.code).toBe(
        PASSKEY_SIGNUP_ERROR_CODES.ACCOUNT_ALREADY_EXISTS,
      );
    }
    expect(findUserByEmail).toHaveBeenCalledWith("taken@example.com");
  });

  it("returns a pending user without inserting into the database", async () => {
    const createUser = vi.fn();
    const ctx = createMockContext({ createUser });

    const resolved = await resolvePasskeySignupUser({
      ctx,
      context: "  NewUser@Example.com ",
    });

    expect(resolved.id).toMatch(/^pending_/);
    expect(resolved.name).toBe("newuser@example.com");
    expect(resolved.displayName).toBe("newuser@example.com");
    expect(createUser).not.toHaveBeenCalled();
  });
});

describe("afterPasskeyVerification", () => {
  const mockClientData = {} as Parameters<
    typeof afterPasskeyVerification
  >[0]["clientData"];

  it("keeps the existing user when an authenticated user adds a passkey", async () => {
    const findUserById = vi.fn().mockResolvedValue({
      id: "user-42",
      email: "existing@example.com",
    });
    const createUser = vi.fn();
    const ctx = createMockContext({ findUserById, createUser });

    const result = await afterPasskeyVerification({
      ctx,
      verification: {
        verified: true,
        registrationInfo: {
          aaguid: "bada5566-a7aa-401f-bd96-45619a55120d",
        },
      } as Parameters<typeof afterPasskeyVerification>[0]["verification"],
      user: { id: "user-42", name: "existing@example.com" },
      clientData: mockClientData,
      context: null,
    });

    expect(result).toEqual({
      userId: "user-42",
      name: "1Password",
    });
    expect(createUser).not.toHaveBeenCalled();
  });

  it("creates a new user for unauthenticated passkey sign-up", async () => {
    const createUser = vi.fn().mockResolvedValue({
      id: "new-user-99",
      email: "fresh@example.com",
      name: "fresh",
      emailVerified: false,
    });
    const ctx = createMockContext({ createUser });

    const result = await afterPasskeyVerification({
      ctx,
      verification: {
        verified: true,
        registrationInfo: {
          aaguid: "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4",
        },
      } as Parameters<typeof afterPasskeyVerification>[0]["verification"],
      user: { id: "pending_abc", name: "fresh@example.com" },
      clientData: mockClientData,
      context: "Fresh@Example.com",
    });

    expect(createUser).toHaveBeenCalledWith(
      {
        email: "fresh@example.com",
        name: "fresh",
        emailVerified: false,
      },
      { method: "passkey" },
    );
    expect(result).toEqual({
      userId: "new-user-99",
      name: "Google Password Manager",
    });
  });

  it("rejects with CONFLICT if the email was registered between options and verification", async () => {
    const findUserByEmail = vi.fn().mockResolvedValue({
      user: { id: "race-user", email: "race@example.com" },
      accounts: [],
    });
    const createUser = vi.fn();
    const ctx = createMockContext({ findUserByEmail, createUser });

    try {
      await afterPasskeyVerification({
        ctx,
        verification: { verified: true } as Parameters<
          typeof afterPasskeyVerification
        >[0]["verification"],
        user: { id: "pending_xyz", name: "race@example.com" },
        clientData: mockClientData,
        context: "race@example.com",
      });
      expect.unreachable("Should have thrown CONFLICT");
    } catch (err) {
      expect(err).toBeInstanceOf(APIError);
      expect((err as APIError).status).toBe("CONFLICT");
    }
    expect(createUser).not.toHaveBeenCalled();
  });

  it("converts a PostgreSQL 23505 unique violation during createUser into 409 CONFLICT", async () => {
    const createUser = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error("duplicate key"), { code: "23505" }));
    const ctx = createMockContext({ createUser });

    try {
      await afterPasskeyVerification({
        ctx,
        verification: { verified: true } as Parameters<
          typeof afterPasskeyVerification
        >[0]["verification"],
        user: { id: "pending_dup", name: "dup@example.com" },
        clientData: mockClientData,
        context: "dup@example.com",
      });
      expect.unreachable("Should have thrown CONFLICT");
    } catch (err) {
      expect(err).toBeInstanceOf(APIError);
      expect((err as APIError).status).toBe("CONFLICT");
      expect((err as APIError).body?.code).toBe(
        PASSKEY_SIGNUP_ERROR_CODES.ACCOUNT_ALREADY_EXISTS,
      );
    }
  });
});

describe("createEmailVerificationPasskeyRevoker", () => {
  it("deletes pre-existing passkeys when emailVerified flips to true", async () => {
    const deletePasskeysForUser = vi.fn().mockResolvedValue(undefined);
    const revoker = createEmailVerificationPasskeyRevoker(deletePasskeysForUser);
    const reqCtx = {};

    await revoker.before({ emailVerified: true }, reqCtx);
    await revoker.after({ id: "user-1", emailVerified: true }, reqCtx);

    expect(deletePasskeysForUser).toHaveBeenCalledWith("user-1");
  });

  it("does not delete passkeys on normal profile updates", async () => {
    const deletePasskeysForUser = vi.fn().mockResolvedValue(undefined);
    const revoker = createEmailVerificationPasskeyRevoker(deletePasskeysForUser);
    const reqCtx = {};

    await revoker.before({ emailVerified: undefined }, reqCtx);
    await revoker.after({ id: "user-1", emailVerified: true }, reqCtx);

    expect(deletePasskeysForUser).not.toHaveBeenCalled();
  });
});

describe("enforceFreshSessionForPasskeyRegistration", () => {
  it("allows unauthenticated passkey sign-up requests", async () => {
    mockGetSessionFromCtx.mockResolvedValue(null);
    const ctx = {
      path: "/passkey/generate-register-options",
      context: { sessionConfig: { freshAge: 86400 } },
    } as unknown as Parameters<typeof enforceFreshSessionForPasskeyRegistration>[0];

    await expect(
      enforceFreshSessionForPasskeyRegistration(ctx),
    ).resolves.toBeUndefined();
  });

  it("allows fresh authenticated sessions", async () => {
    mockGetSessionFromCtx.mockResolvedValue({
      session: { createdAt: new Date(Date.now() - 60_000) },
      user: { id: "user-1" },
    });
    const ctx = {
      path: "/passkey/generate-register-options",
      context: { sessionConfig: { freshAge: 86400 } },
    } as unknown as Parameters<typeof enforceFreshSessionForPasskeyRegistration>[0];

    await expect(
      enforceFreshSessionForPasskeyRegistration(ctx),
    ).resolves.toBeUndefined();
  });

  it("rejects stale authenticated sessions with SESSION_NOT_FRESH", async () => {
    mockGetSessionFromCtx.mockResolvedValue({
      session: { createdAt: new Date(Date.now() - 2 * 86400 * 1000) },
      user: { id: "user-1" },
    });
    const ctx = {
      path: "/passkey/generate-register-options",
      context: { sessionConfig: { freshAge: 86400 } },
    } as unknown as Parameters<typeof enforceFreshSessionForPasskeyRegistration>[0];

    try {
      await enforceFreshSessionForPasskeyRegistration(ctx);
      expect.unreachable("Should have thrown FORBIDDEN");
    } catch (err) {
      expect(err).toBeInstanceOf(APIError);
      expect((err as APIError).status).toBe("FORBIDDEN");
      expect((err as APIError).body?.code).toBe(
        PASSKEY_SIGNUP_ERROR_CODES.SESSION_NOT_FRESH,
      );
    }
  });
});
