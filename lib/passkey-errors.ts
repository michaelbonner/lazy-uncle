const CANCELLED_PASSKEY_CODES = new Set([
  "AUTH_CANCELLED",
  "REGISTRATION_CANCELLED",
  "ERROR_CEREMONY_ABORTED",
  // SimpleWebAuthn maps browser NotAllowedError (user dismiss / timeout) to
  // ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY and passes it through @better-auth/passkey.
  "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
]);

export function getPasskeyErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

export function getPasskeyErrorStatus(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;
    return typeof status === "number" ? status : undefined;
  }
  return undefined;
}

export function isPasskeyCancelledError(error: unknown): boolean {
  const code = getPasskeyErrorCode(error);
  return code !== undefined && CANCELLED_PASSKEY_CODES.has(code);
}
