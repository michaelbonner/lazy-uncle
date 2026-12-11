import { authClient } from "../lib/auth-client";
import {
  getPasskeyErrorCode,
  getPasskeyErrorStatus,
  isPasskeyCancelledError,
} from "../lib/passkey-errors";
import LoadingSpinner from "./LoadingSpinner";
import PrimaryButton from "./PrimaryButton";
import { format } from "date-fns";
import { useState } from "react";
import { toast } from "react-hot-toast";
import { HiKey, HiPencil, HiTrash } from "react-icons/hi";

const PasskeySettingsPanel = () => {
  const { data: session } = authClient.useSession();
  const {
    data: passkeys,
    isPending,
    error,
    refetch,
  } = authClient.useListPasskeys();

  const [newName, setNewName] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAddPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAdding(true);
    try {
      const trimmed = newName.trim();
      const { error: addError } = await authClient.passkey.addPasskey({
        name: trimmed || undefined,
      });

      if (addError) {
        if (isPasskeyCancelledError(addError)) {
          return;
        }
        const code = getPasskeyErrorCode(addError);
        const status = getPasskeyErrorStatus(addError);
        if (code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") {
          toast.error("This device already has a passkey registered.");
          return;
        }
        if (code === "SESSION_NOT_FRESH") {
          toast.error(
            "For your security, please sign out and sign in again before adding a new passkey.",
          );
          return;
        }
        if (code === "INVALID_EMAIL" || status === 401) {
          toast.error("Your session expired. Please sign in again.");
          return;
        }
        console.error("Failed to add passkey:", addError);
        toast.error(
          addError.message || "Could not add passkey. Please try again.",
        );
        return;
      }

      setNewName("");
      toast.success("Passkey added.");
      await refetch();
    } finally {
      setIsAdding(false);
    }
  };

  const handleStartRename = (
    id: string,
    currentName: string | null | undefined,
  ) => {
    setConfirmDeleteId(null);
    setEditingId(id);
    setEditingName(currentName ?? "");
  };

  const handleSaveRename = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const trimmed = editingName.trim();
    if (!trimmed) return;

    setIsUpdating(true);
    try {
      const { error: updateError } = await authClient.passkey.updatePasskey({
        id,
        name: trimmed,
      });

      if (updateError) {
        console.error("Failed to rename passkey:", updateError);
        toast.error(updateError.message || "Could not rename passkey.");
        return;
      }

      setEditingId(null);
      setEditingName("");
      toast.success("Passkey renamed.");
      await refetch();
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const { error: deleteError } = await authClient.passkey.deletePasskey({
        id,
      });

      if (deleteError) {
        console.error("Failed to delete passkey:", deleteError);
        toast.error(deleteError.message || "Could not remove passkey.");
        return;
      }

      toast.success("Passkey removed.");
      await refetch();
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const isOnlyPasskeyOnUnverifiedAccount =
    (passkeys?.length ?? 0) === 1 && session?.user?.emailVerified === false;

  return (
    <section className="max-w-3xl text-ink">
      {error && (
        <div className="mb-4 rounded-md border border-rose-300 bg-rose-50 p-4">
          <p className="text-rose-900">
            Error loading passkeys: {error.message || "Something went wrong."}
          </p>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-rule/70 bg-white">
        <div className="border-b border-rule/70 px-5 py-5 sm:px-7">
          <h2 className="font-display text-2xl font-semibold">Passkeys</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Sign in faster with Face ID, Touch ID, Windows Hello, or a security
            key.
          </p>
        </div>

        {isPending ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner spinnerTextColor="text-accent" />
          </div>
        ) : (
          <div className="divide-y divide-rule/70">
            {passkeys && passkeys.length > 0 ? (
              passkeys.map((pk) => {
                const displayName = pk.name || "Passkey";
                const createdLabel = pk.createdAt
                  ? `Added ${format(new Date(pk.createdAt), "MMM d, yyyy")}`
                  : null;
                const typeLabel = pk.backedUp
                  ? "Synced passkey"
                  : "Device passkey";
                const isEditing = editingId === pk.id;
                const isConfirmingDelete = confirmDeleteId === pk.id;
                const isDeleting = deletingId === pk.id;

                return (
                  <div
                    key={pk.id}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-paper-deep text-accent">
                        <HiKey className="h-4 w-4" aria-hidden />
                      </div>
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => handleSaveRename(e, pk.id)}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <label
                              htmlFor={`rename-passkey-${pk.id}`}
                              className="sr-only"
                            >
                              Passkey name
                            </label>
                            <input
                              id={`rename-passkey-${pk.id}`}
                              type="text"
                              autoFocus
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              required
                              maxLength={80}
                              className="min-w-0 flex-1 rounded-md border border-rule bg-paper px-3 py-1.5 text-sm text-ink focus:border-accent focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-accent/30"
                            />
                            <button
                              type="submit"
                              disabled={isUpdating || !editingName.trim()}
                              aria-busy={isUpdating || undefined}
                              className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
                            >
                              {isUpdating ? "Saving…" : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditingName("");
                              }}
                              className="rounded-md border border-rule bg-white px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <>
                            <p className="truncate font-medium text-ink">
                              {displayName}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-soft">
                              {createdLabel
                                ? `${typeLabel} · ${createdLabel}`
                                : typeLabel}
                            </p>
                            {isConfirmingDelete &&
                              isOnlyPasskeyOnUnverifiedAccount && (
                                <p className="mt-1.5 text-xs text-amber-800">
                                  This is your only passkey and your email
                                  isn&rsquo;t verified yet. Make sure you can
                                  receive a magic link at{" "}
                                  {session?.user?.email ?? "your email"} before
                                  removing it.
                                </p>
                              )}
                          </>
                        )}
                      </div>
                    </div>

                    {!isEditing && (
                      <div className="flex shrink-0 items-center gap-2 pl-11 sm:pl-0">
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              aria-busy={isDeleting || undefined}
                              aria-label={`Confirm remove ${displayName}`}
                              onClick={() => handleDelete(pk.id)}
                              className="rounded-md bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:opacity-60"
                            >
                              {isDeleting ? "Removing…" : "Confirm remove"}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-rule bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-label={`Rename ${displayName}`}
                              onClick={() => handleStartRename(pk.id, pk.name)}
                              className="inline-flex items-center gap-1 rounded-md border border-rule bg-white px-2.5 py-1.5 text-xs font-medium text-ink transition hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              <HiPencil className="h-3.5 w-3.5" aria-hidden />
                              <span>Rename</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${displayName}`}
                              onClick={() => setConfirmDeleteId(pk.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-rule bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition hover:border-rose-300 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                            >
                              <HiTrash className="h-3.5 w-3.5" aria-hidden />
                              <span>Remove</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="px-5 py-6 text-sm text-ink-soft sm:px-7">
                No passkeys saved yet. Add one below to sign in without a magic
                link.
              </div>
            )}

            <form
              onSubmit={handleAddPasskey}
              className="flex flex-col gap-3 bg-white/55 px-5 py-4 sm:flex-row sm:items-center sm:px-7"
            >
              <label htmlFor="new-passkey-name" className="sr-only">
                Passkey name (optional)
              </label>
              <input
                id="new-passkey-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={80}
                placeholder="Name this passkey (optional, e.g. MacBook)"
                className="min-w-0 flex-1 rounded-md border border-rule bg-paper px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-accent/30"
              />
              <PrimaryButton type="submit" disabled={isAdding}>
                {isAdding ? "Adding…" : "Add passkey"}
              </PrimaryButton>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};

export default PasskeySettingsPanel;
