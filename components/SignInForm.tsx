import { authClient } from "../lib/auth-client";
import {
  getPasskeyErrorCode,
  getPasskeyErrorStatus,
  isPasskeyCancelledError,
} from "../lib/passkey-errors";
import clsx from "clsx";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { GrGithub, GrGoogle } from "react-icons/gr";
import { HiKey } from "react-icons/hi";

export const MagicLinkForm = ({
  idPrefix,
  light = false,
  onSuccess,
  externalBusy = false,
  onBusyChange,
}: {
  idPrefix: string;
  light?: boolean;
  onSuccess?: () => void;
  externalBusy?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) => {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isCreatingPasskey, setIsCreatingPasskey] = useState(false);

  const isBusy = isSending || isCreatingPasskey || externalBusy;

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;

    setIsSending(true);
    onBusyChange?.(true);
    try {
      const { error } = await authClient.signIn.magicLink({
        email: trimmed,
        callbackURL: "/birthdays",
      });

      if (error) {
        console.error(error);
        toast.error(
          "We couldn't send your link right now. Check your email address, or try a passkey, Google, or GitHub instead.",
        );
        return;
      }

      toast.success("Check your inbox for a sign-in link.");
      setEmail("");
    } finally {
      setIsSending(false);
      onBusyChange?.(false);
    }
  };

  const onPasskeySignUp = async () => {
    if (session?.user) return;

    const input = emailInputRef.current;
    if (input && !input.checkValidity()) {
      input.reportValidity();
      input.focus();
      return;
    }

    const trimmed = email.trim();
    if (!trimmed) {
      input?.focus();
      return;
    }

    setIsCreatingPasskey(true);
    onBusyChange?.(true);
    try {
      const { error } = await authClient.passkey.addPasskey({
        context: trimmed,
        createSession: true,
      });

      if (error) {
        if (isPasskeyCancelledError(error)) {
          return;
        }

        const code = getPasskeyErrorCode(error);
        if (
          getPasskeyErrorStatus(error) === 409 ||
          code === "ACCOUNT_ALREADY_EXISTS"
        ) {
          toast.error(
            "An account with this email already exists. Try signing in with a passkey, magic link, Google, or GitHub instead.",
          );
          return;
        }

        console.error(error);
        toast.error(
          error.message ||
            "We couldn't create a passkey right now. Try a magic link, Google, or GitHub instead.",
        );
        return;
      }

      toast.success("Account created with passkey.");
      setEmail("");
      onSuccess?.();
      await router.push("/birthdays");
    } finally {
      setIsCreatingPasskey(false);
      onBusyChange?.(false);
    }
  };

  const inputId = `${idPrefix}-magic-link-email`;

  return (
    <div className="flex w-full flex-col gap-2.5">
      <form
        onSubmit={onSubmit}
        className="flex w-full flex-col gap-2 sm:flex-row sm:items-stretch"
      >
        <label htmlFor={inputId} className="sr-only">
          Email address
        </label>
        <input
          ref={emailInputRef}
          id={inputId}
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          className={clsx(
            "min-w-0 w-full flex-1 rounded-md border border-rule bg-paper px-4 py-3",
            "text-base text-ink placeholder:text-ink-muted",
            "focus:border-accent focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-accent/30",
          )}
        />
        <button
          type="submit"
          disabled={isBusy}
          aria-busy={isSending || undefined}
          className={clsx(
            "inline-flex items-center justify-center rounded-md px-5 py-3 font-medium",
            "bg-accent text-white hover:bg-accent-deep",
            "focus:outline-hidden focus:ring-2 focus:ring-accent/40 focus:ring-offset-2 focus:ring-offset-paper",
            "disabled:cursor-not-allowed disabled:opacity-60",
            "sm:w-auto sm:whitespace-nowrap",
          )}
        >
          {isSending ? "Sending…" : "Email me a link"}
        </button>
      </form>
      {!session?.user && (
        <button
          type="button"
          disabled={isBusy}
          aria-busy={isCreatingPasskey || undefined}
          onClick={onPasskeySignUp}
          className={clsx(
            "inline-flex w-full items-center justify-center gap-2 rounded-md border px-4 py-2.5 text-sm font-medium transition",
            "disabled:cursor-not-allowed disabled:opacity-60",
            light
              ? "border-cream/30 bg-cream/10 text-cream hover:bg-cream/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
              : "border-rule bg-paper text-ink hover:bg-paper-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          )}
        >
          <HiKey className="h-4 w-4" aria-hidden />
          <span>
            {isCreatingPasskey
              ? "Creating passkey…"
              : "Sign up with a passkey"}
          </span>
        </button>
      )}
    </div>
  );
};

export const OAuthRow = ({
  light = false,
  onSuccess,
  externalBusy = false,
  onBusyChange,
}: {
  light?: boolean;
  onSuccess?: () => void;
  externalBusy?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) => {
  const router = useRouter();
  const [isSigningInPasskey, setIsSigningInPasskey] = useState(false);

  const isBusy = isSigningInPasskey || externalBusy;

  const onSignIn = async (provider: "google" | "github") => {
    const { error } = await authClient.signIn.social({
      provider,
      callbackURL: "/birthdays",
    });
    if (error) {
      console.error(error);
      toast.error("Sign-in didn't go through. Please try again.");
    }
  };

  const onPasskeySignIn = async () => {
    setIsSigningInPasskey(true);
    onBusyChange?.(true);
    try {
      const { error } = await authClient.signIn.passkey();

      if (error) {
        if (isPasskeyCancelledError(error)) {
          return;
        }

        const code = getPasskeyErrorCode(error);
        if (code === "PASSKEY_NOT_FOUND") {
          toast.error(
            "We couldn't find a matching passkey. Try signing in another way or creating an account.",
          );
          return;
        }

        console.error(error);
        toast.error("Passkey sign-in didn't go through. Please try again.");
        return;
      }

      onSuccess?.();
      await router.push("/birthdays");
    } finally {
      setIsSigningInPasskey(false);
      onBusyChange?.(false);
    }
  };

  const linkClass = clsx(
    "inline-flex items-center gap-1 rounded-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
    light
      ? "decoration-cream/50 hover:text-cream focus-visible:outline-cream"
      : "decoration-rule hover:text-ink focus-visible:outline-accent",
  );

  return (
    <p className={clsx("text-sm", light ? "text-cream/85" : "text-ink-soft")}>
      <span>Or continue with </span>
      <button
        type="button"
        disabled={isBusy}
        aria-busy={isSigningInPasskey || undefined}
        onClick={onPasskeySignIn}
        className={linkClass}
      >
        <HiKey className="h-4 w-4" aria-hidden />
        <span>{isSigningInPasskey ? "Signing in…" : "Passkey"}</span>
      </button>
      <span> · </span>
      <button
        type="button"
        disabled={isBusy}
        onClick={() => onSignIn("google")}
        className={linkClass}
      >
        <GrGoogle className="h-4 w-4" aria-hidden />
        <span>Google</span>
      </button>
      <span> · </span>
      <button
        type="button"
        disabled={isBusy}
        onClick={() => onSignIn("github")}
        className={linkClass}
      >
        <GrGithub className="h-4 w-4" aria-hidden />
        <span>GitHub</span>
      </button>
      <span>.</span>
    </p>
  );
};

export const SignInMethods = ({
  idPrefix,
  light = false,
  onSuccess,
  rowClassName,
}: {
  idPrefix: string;
  light?: boolean;
  onSuccess?: () => void;
  rowClassName?: string;
}) => {
  const [isBusy, setIsBusy] = useState(false);

  return (
    <>
      <MagicLinkForm
        idPrefix={idPrefix}
        light={light}
        onSuccess={onSuccess}
        externalBusy={isBusy}
        onBusyChange={setIsBusy}
      />
      <div className={rowClassName}>
        <OAuthRow
          light={light}
          onSuccess={onSuccess}
          externalBusy={isBusy}
          onBusyChange={setIsBusy}
        />
      </div>
    </>
  );
};
