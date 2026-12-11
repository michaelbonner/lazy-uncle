import { MagicLinkForm, OAuthRow } from "./SignInForm";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPush = vi.fn();
const mockUseSession = vi.fn();
const mockMagicLink = vi.fn();
const mockSocial = vi.fn();
const mockPasskeySignIn = vi.fn();
const mockAddPasskey = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock("next/router", () => ({
  useRouter: () => ({
    push: mockPush,
    asPath: "/",
    pathname: "/",
  }),
}));

vi.mock("../lib/auth-client", () => ({
  authClient: {
    useSession: () => mockUseSession(),
    signIn: {
      magicLink: (...args: unknown[]) => mockMagicLink(...args),
      social: (...args: unknown[]) => mockSocial(...args),
      passkey: (...args: unknown[]) => mockPasskeySignIn(...args),
    },
    passkey: {
      addPasskey: (...args: unknown[]) => mockAddPasskey(...args),
    },
  },
}));

vi.mock("react-hot-toast", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

describe("SignInForm passkey flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPush.mockResolvedValue(true);
    mockUseSession.mockReturnValue({ data: null, isPending: false });
  });

  describe("OAuthRow passkey sign-in", () => {
    it("signs in with a passkey and redirects to /birthdays", async () => {
      mockPasskeySignIn.mockResolvedValue({
        data: { session: {}, user: {} },
        error: null,
      });
      const onSuccess = vi.fn();

      render(<OAuthRow onSuccess={onSuccess} />);
      fireEvent.click(screen.getByRole("button", { name: "Passkey" }));

      await waitFor(() => {
        expect(mockPasskeySignIn).toHaveBeenCalledTimes(1);
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith("/birthdays");
      });
    });

    it("does not show an error toast when the user dismisses the browser prompt (ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY)", async () => {
      mockPasskeySignIn.mockResolvedValue({
        data: null,
        error: {
          code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
          message: "The operation either timed out or was not allowed.",
          status: 400,
        },
      });

      render(<OAuthRow />);
      fireEvent.click(screen.getByRole("button", { name: "Passkey" }));

      await waitFor(() => {
        expect(mockPasskeySignIn).toHaveBeenCalledTimes(1);
      });
      expect(mockToastError).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("shows a helpful error toast when no matching passkey is found", async () => {
      mockPasskeySignIn.mockResolvedValue({
        data: null,
        error: {
          code: "PASSKEY_NOT_FOUND",
          message: "Passkey not found",
          status: 401,
        },
      });

      render(<OAuthRow />);
      fireEvent.click(screen.getByRole("button", { name: "Passkey" }));

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith(
          "We couldn't find a matching passkey. Try signing in another way or creating an account.",
        );
      });
    });
  });

  describe("MagicLinkForm passkey sign-up", () => {
    it("creates an account with a passkey and redirects to /birthdays", async () => {
      mockAddPasskey.mockResolvedValue({
        data: { id: "pk-1", session: {}, user: {} },
        error: null,
      });
      const onSuccess = vi.fn();

      render(<MagicLinkForm idPrefix="test" onSuccess={onSuccess} />);
      fireEvent.change(screen.getByLabelText("Email address"), {
        target: { value: "new@example.com" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Sign up with a passkey" }),
      );

      await waitFor(() => {
        expect(mockAddPasskey).toHaveBeenCalledWith({
          context: "new@example.com",
          createSession: true,
        });
        expect(mockToastSuccess).toHaveBeenCalledWith(
          "Account created with passkey.",
        );
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith("/birthdays");
      });
    });

    it("does not call addPasskey when the email field is empty", () => {
      render(<MagicLinkForm idPrefix="test" />);
      fireEvent.click(
        screen.getByRole("button", { name: "Sign up with a passkey" }),
      );

      expect(mockAddPasskey).not.toHaveBeenCalled();
    });

    it("hides passkey sign-up when a user is already signed in", () => {
      mockUseSession.mockReturnValue({
        data: { user: { id: "user-1", email: "me@example.com" } },
        isPending: false,
      });

      render(<MagicLinkForm idPrefix="test" />);
      expect(
        screen.queryByRole("button", { name: "Sign up with a passkey" }),
      ).not.toBeInTheDocument();
    });

    it("shows a conflict toast when an account already exists for that email", async () => {
      mockAddPasskey.mockResolvedValue({
        data: null,
        error: {
          code: "ACCOUNT_ALREADY_EXISTS",
          message: "Already exists",
          status: 409,
        },
      });

      render(<MagicLinkForm idPrefix="test" />);
      fireEvent.change(screen.getByLabelText("Email address"), {
        target: { value: "existing@example.com" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Sign up with a passkey" }),
      );

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith(
          "An account with this email already exists. Try signing in with a passkey, magic link, Google, or GitHub instead.",
        );
      });
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("silently ignores cancelled passkey sign-up (ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY)", async () => {
      mockAddPasskey.mockResolvedValue({
        data: null,
        error: {
          code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
          message: "The operation either timed out or was not allowed.",
          status: 400,
        },
      });

      render(<MagicLinkForm idPrefix="test" />);
      fireEvent.change(screen.getByLabelText("Email address"), {
        target: { value: "new@example.com" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Sign up with a passkey" }),
      );

      await waitFor(() => {
        expect(mockAddPasskey).toHaveBeenCalledTimes(1);
      });
      expect(mockToastError).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });
  });
});
