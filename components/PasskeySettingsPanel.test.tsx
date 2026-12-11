import PasskeySettingsPanel from "./PasskeySettingsPanel";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRefetch = vi.fn();
const mockUseSession = vi.fn();
const mockUseListPasskeys = vi.fn();
const mockAddPasskey = vi.fn();
const mockUpdatePasskey = vi.fn();
const mockDeletePasskey = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock("../lib/auth-client", () => ({
  authClient: {
    useSession: () => mockUseSession(),
    useListPasskeys: () => mockUseListPasskeys(),
    passkey: {
      addPasskey: (...args: unknown[]) => mockAddPasskey(...args),
      updatePasskey: (...args: unknown[]) => mockUpdatePasskey(...args),
      deletePasskey: (...args: unknown[]) => mockDeletePasskey(...args),
    },
  },
}));

vi.mock("react-hot-toast", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

describe("PasskeySettingsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRefetch.mockResolvedValue(undefined);
    mockUseSession.mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: "user@example.com",
          emailVerified: true,
        },
      },
      isPending: false,
    });
    mockUseListPasskeys.mockReturnValue({
      data: [
        {
          id: "pk-1",
          name: "MacBook Pro",
          backedUp: true,
          createdAt: "2026-12-01T12:00:00.000Z",
        },
      ],
      isPending: false,
      error: null,
      refetch: mockRefetch,
    });
  });

  it("renders existing passkeys", () => {
    render(<PasskeySettingsPanel />);
    expect(screen.getByText("MacBook Pro")).toBeInTheDocument();
    expect(screen.getByText(/Synced passkey/)).toBeInTheDocument();
  });

  it("renders an error banner when loading passkeys fails", () => {
    mockUseListPasskeys.mockReturnValue({
      data: null,
      isPending: false,
      error: { message: "Database unreachable" },
      refetch: mockRefetch,
    });

    render(<PasskeySettingsPanel />);
    expect(
      screen.getByText("Error loading passkeys: Database unreachable"),
    ).toBeInTheDocument();
  });

  it("renders an empty state when the user has no passkeys", () => {
    mockUseListPasskeys.mockReturnValue({
      data: [],
      isPending: false,
      error: null,
      refetch: mockRefetch,
    });

    render(<PasskeySettingsPanel />);
    expect(
      screen.getByText(
        "No passkeys saved yet. Add one below to sign in without a magic link.",
      ),
    ).toBeInTheDocument();
  });

  it("adds a new passkey with an optional custom name", async () => {
    mockAddPasskey.mockResolvedValue({ data: { id: "pk-2" }, error: null });

    render(<PasskeySettingsPanel />);
    fireEvent.change(screen.getByLabelText("Passkey name (optional)"), {
      target: { value: "iPhone" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add passkey" }));

    await waitFor(() => {
      expect(mockAddPasskey).toHaveBeenCalledWith({ name: "iPhone" });
      expect(mockToastSuccess).toHaveBeenCalledWith("Passkey added.");
      expect(mockRefetch).toHaveBeenCalledTimes(1);
    });
  });

  it("ignores browser cancellation when adding a passkey (ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY)", async () => {
    mockAddPasskey.mockResolvedValue({
      data: null,
      error: {
        code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
        message: "NotAllowedError",
        status: 400,
      },
    });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Add passkey" }));

    await waitFor(() => {
      expect(mockAddPasskey).toHaveBeenCalledTimes(1);
    });
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("shows a specific message when the authenticator is already registered", async () => {
    mockAddPasskey.mockResolvedValue({
      data: null,
      error: {
        code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
        message: "Previously registered",
        status: 400,
      },
    });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Add passkey" }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        "This device already has a passkey registered.",
      );
    });
  });

  it("prompts re-authentication when session is not fresh", async () => {
    mockAddPasskey.mockResolvedValue({
      data: null,
      error: {
        code: "SESSION_NOT_FRESH",
        message: "Session not fresh",
        status: 403,
      },
    });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Add passkey" }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        "For your security, please sign out and sign in again before adding a new passkey.",
      );
    });
  });

  it("shows session expired when add fails with INVALID_EMAIL", async () => {
    mockAddPasskey.mockResolvedValue({
      data: null,
      error: {
        code: "INVALID_EMAIL",
        message: "Please enter a valid email address.",
        status: 400,
      },
    });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Add passkey" }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        "Your session expired. Please sign in again.",
      );
    });
  });

  it("renames an existing passkey", async () => {
    mockUpdatePasskey.mockResolvedValue({
      data: { passkey: { id: "pk-1", name: "Work MacBook" } },
      error: null,
    });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Rename MacBook Pro" }));
    fireEvent.change(screen.getByLabelText("Passkey name"), {
      target: { value: "Work MacBook" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(mockUpdatePasskey).toHaveBeenCalledWith({
        id: "pk-1",
        name: "Work MacBook",
      });
      expect(mockToastSuccess).toHaveBeenCalledWith("Passkey renamed.");
      expect(mockRefetch).toHaveBeenCalledTimes(1);
    });
  });

  it("shows an error toast when renaming fails", async () => {
    mockUpdatePasskey.mockResolvedValue({
      data: null,
      error: { message: "Update failed" },
    });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Rename MacBook Pro" }));
    fireEvent.change(screen.getByLabelText("Passkey name"), {
      target: { value: "Work MacBook" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Update failed");
    });
  });

  it("removes a passkey after inline confirmation", async () => {
    mockDeletePasskey.mockResolvedValue({ data: { status: true }, error: null });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Remove MacBook Pro" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm remove MacBook Pro" }),
    );

    await waitFor(() => {
      expect(mockDeletePasskey).toHaveBeenCalledWith({ id: "pk-1" });
      expect(mockToastSuccess).toHaveBeenCalledWith("Passkey removed.");
      expect(mockRefetch).toHaveBeenCalledTimes(1);
    });
  });

  it("warns when removing the only passkey on an unverified account", () => {
    mockUseSession.mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: "unverified@example.com",
          emailVerified: false,
        },
      },
      isPending: false,
    });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Remove MacBook Pro" }));

    expect(
      screen.getByText(/This is your only passkey and your email/),
    ).toBeInTheDocument();
  });

  it("shows an error toast when deleting fails", async () => {
    mockDeletePasskey.mockResolvedValue({
      data: null,
      error: { message: "Delete failed" },
    });

    render(<PasskeySettingsPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Remove MacBook Pro" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm remove MacBook Pro" }),
    );

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Delete failed");
    });
  });
});
