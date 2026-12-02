import { useState } from "react";
import {
  MdSecurity,
  MdPerson,
  MdDeleteForever,
  MdEmail,
  MdLightMode,
  MdDarkMode,
  MdLogout,
  MdLock,
} from "react-icons/md";
import { useTransactions } from "../contexts/TransactionContext";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import { Select, TextInput, Textarea } from "../components/ui/Field";
import PinInput from "../components/ui/PinInput";

const CURRENCIES = [
  { value: "रू", label: "Nepalese Rupee (रू)" },
  { value: "Rs.", label: "Nepalese Rupee (Rs.)" },
  { value: "₹", label: "Indian Rupee (₹)" },
  { value: "$", label: "US Dollar ($)" },
  { value: "€", label: "Euro (€)" },
  { value: "৳", label: "Bangladeshi Taka (৳)" },
  { value: "₨", label: "Pakistani Rupee (₨)" },
  { value: "£", label: "British Pound (£)" },
  { value: "¥", label: "Japanese Yen (¥)" },
];

export default function Settings() {
  const { currency, updateCurrency, clearAllData } = useTransactions();
  const {
    profile,
    user,
    updateProfile,
    changePassword,
    signOut,
    pinEnabled,
    setPin,
    clearPin,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [securityInput, setSecurityInput] = useState({ current: "", next: "" });
  const [feedback, setFeedback] = useState({ tone: "info", text: "" });
  const [pinInput, setPinInput] = useState({ current: "", next: "", confirm: "" });
  const [isEditingPin, setIsEditingPin] = useState(false);
  const [deletePin, setDeletePin] = useState("");
  const [formData, setFormData] = useState(() => ({
    firstName: profile?.firstName || "",
    lastName: profile?.lastName || "",
    email: profile?.email || user?.email || "",
    bio: profile?.bio || "",
  }));

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    if (!formData.firstName.trim()) {
      setFeedback({ tone: "error", text: "Enter your first name." });
      return;
    }

    setIsSubmitting(true);
    try {
      await updateProfile({
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        bio: formData.bio,
      });
      setFeedback({ tone: "success", text: "Profile updated." });
    } catch (error) {
      setFeedback({ tone: "error", text: error.message || "Could not update profile." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordUpdate = async () => {
    if (!securityInput.current || !securityInput.next) {
      setFeedback({
        tone: "error",
        text: "Enter your current password and a new one.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await changePassword(securityInput.current, securityInput.next);
      setIsChangingPassword(false);
      setSecurityInput({ current: "", next: "" });
      setFeedback({ tone: "success", text: "Password updated." });
    } catch (error) {
      setFeedback({ tone: "error", text: error.message || "Could not update password." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNuclearDelete = async () => {
    if (!pinEnabled) {
      setFeedback({
        tone: "error",
        text: "Set a transaction PIN before you can delete all financial data.",
      });
      setIsConfirmingDelete(false);
      return;
    }

    setIsSubmitting(true);
    try {
      await clearAllData(deletePin);
      setIsConfirmingDelete(false);
      setDeletePin("");
      setFeedback({ tone: "success", text: "All financial data has been deleted." });
    } catch (error) {
      const message = /PIN/i.test(error.message || "")
        ? "Incorrect PIN. Nothing was deleted."
        : error.message || "Could not delete data.";
      setFeedback({ tone: "error", text: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePinSubmit = async () => {
    if (pinEnabled && !pinInput.current) {
      setFeedback({ tone: "error", text: "Enter your current PIN." });
      return;
    }
    if (pinInput.next.length !== 4) {
      setFeedback({ tone: "error", text: "The new PIN must be exactly 4 digits." });
      return;
    }
    if (pinInput.next !== pinInput.confirm) {
      setFeedback({ tone: "error", text: "The new PINs do not match." });
      return;
    }

    setIsSubmitting(true);
    try {
      await setPin(pinInput.next);
      setIsEditingPin(false);
      setPinInput({ current: "", next: "", confirm: "" });
      setFeedback({
        tone: "success",
        text: pinEnabled ? "Transaction PIN updated." : "Transaction PIN set.",
      });
    } catch (error) {
      setFeedback({ tone: "error", text: error.message || "Could not save the PIN." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePinRemove = async () => {
    setIsSubmitting(true);
    try {
      await clearPin();
      setIsEditingPin(false);
      setPinInput({ current: "", next: "", confirm: "" });
      setFeedback({ tone: "success", text: "Transaction PIN removed." });
    } catch (error) {
      setFeedback({ tone: "error", text: error.message || "Could not remove the PIN." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      setFeedback({ tone: "error", text: error.message || "Could not sign out." });
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Settings"
        description="Your profile, preferences and data."
        className="mb-6"
      />

      {feedback.text ? (
        <Alert tone={feedback.tone} className="mb-4">
          {feedback.text}
        </Alert>
      ) : null}

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-7">
          <Panel bodyClassName="p-5 sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 text-[15px] font-semibold text-ink">
              <MdPerson className="h-4 w-4 text-accent" />
              Profile
            </h2>

            <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextInput
                  label="First name"
                  value={formData.firstName}
                  onChange={(event) =>
                    setFormData({ ...formData, firstName: event.target.value })
                  }
                  placeholder="First name"
                  required
                />
                <TextInput
                  label="Last name"
                  value={formData.lastName}
                  onChange={(event) =>
                    setFormData({ ...formData, lastName: event.target.value })
                  }
                  placeholder="Last name"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-email"
                  className="mb-1.5 block text-sm font-medium text-ink-soft"
                >
                  Email
                </label>
                <div className="relative">
                  <MdEmail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                  <input
                    id="settings-email"
                    type="email"
                    value={formData.email}
                    readOnly
                    title="Email changes are handled through the account confirmation flow."
                    className="h-11 w-full cursor-not-allowed rounded-xl border border-hairline bg-sunken pl-10 pr-3.5 text-sm text-ink-soft"
                  />
                </div>
              </div>

              <Textarea
                label="Short bio"
                value={formData.bio}
                onChange={(event) =>
                  setFormData({ ...formData, bio: event.target.value })
                }
                rows={3}
                placeholder="Tell us a little about yourself"
              />

              <div>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto"
                >
                  {isSubmitting ? "Saving…" : "Save profile"}
                </Button>
              </div>
            </form>

            <div className="mt-8 border-t border-hairline pt-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                  <MdSecurity className="h-4 w-4 text-accent" />
                  Account security
                </h3>
                {!isChangingPassword ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsChangingPassword(true)}
                  >
                    Change password
                  </Button>
                ) : null}
              </div>

              {isChangingPassword ? (
                <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-sunken/60 p-4">
                  <TextInput
                    label="Current password"
                    type="password"
                    autoComplete="current-password"
                    value={securityInput.current}
                    onChange={(event) =>
                      setSecurityInput({
                        ...securityInput,
                        current: event.target.value,
                      })
                    }
                  />
                  <TextInput
                    label="New password"
                    type="password"
                    autoComplete="new-password"
                    value={securityInput.next}
                    onChange={(event) =>
                      setSecurityInput({
                        ...securityInput,
                        next: event.target.value,
                      })
                    }
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="primary"
                      onClick={handlePasswordUpdate}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Updating…" : "Update password"}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setIsChangingPassword(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="mt-6 border-t border-hairline pt-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                      <MdLock className="h-4 w-4 text-accent" />
                      Transaction PIN
                    </h3>
                    <p className="mt-1 text-xs text-ink-soft">
                      A 4-digit PIN required to edit or delete any transaction,
                      budget or savings entry, and to delete all data.
                      {pinEnabled ? " A PIN is set." : " No PIN is set yet."}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {!isEditingPin ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setPinInput({ current: "", next: "", confirm: "" });
                          setIsEditingPin(true);
                        }}
                      >
                        {pinEnabled ? "Change PIN" : "Set PIN"}
                      </Button>
                    ) : null}
                    {pinEnabled && !isEditingPin ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handlePinRemove}
                        disabled={isSubmitting}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>

                {isEditingPin ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-sunken/60 p-4">
                    {pinEnabled ? (
                      <PinInput
                        label="Current PIN"
                        value={pinInput.current}
                        onChange={(value) =>
                          setPinInput({ ...pinInput, current: value })
                        }
                      />
                    ) : null}
                    <PinInput
                      label="New PIN"
                      value={pinInput.next}
                      onChange={(value) =>
                        setPinInput({ ...pinInput, next: value })
                      }
                      autoFocus={!pinEnabled}
                    />
                    <PinInput
                      label="Confirm new PIN"
                      value={pinInput.confirm}
                      onChange={(value) =>
                        setPinInput({ ...pinInput, confirm: value })
                      }
                    />
                    <div className="flex gap-2">
                      <Button
                        variant="primary"
                        onClick={handlePinSubmit}
                        disabled={isSubmitting}
                      >
                        {isSubmitting
                          ? "Saving…"
                          : pinEnabled
                            ? "Update PIN"
                            : "Set PIN"}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setIsEditingPin(false);
                          setPinInput({ current: "", next: "", confirm: "" });
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </Panel>
        </div>

        <div className="col-span-12 flex flex-col gap-4 lg:col-span-5">
          <Panel bodyClassName="p-5 sm:p-6">
            <h2 className="mb-5 text-[15px] font-semibold text-ink">
              Preferences
            </h2>

            <div className="flex flex-col gap-5">
              <div>
                <p className="mb-2 text-sm font-medium text-ink-soft">
                  Display mode
                </p>
                <div className="inline-flex rounded-xl border border-hairline bg-sunken p-1">
                  <button
                    type="button"
                    onClick={() => theme !== "light" && toggleTheme()}
                    aria-pressed={theme === "light"}
                    className={`flex items-center gap-2 cursor-pointer rounded-lg px-3.5 py-1.5 text-sm transition-colors ${
                      theme === "light"
                        ? "bg-surface font-medium text-ink"
                        : "text-ink-soft hover:text-ink"
                    }`}
                  >
                    <MdLightMode className="h-4 w-4" />
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => theme !== "dark" && toggleTheme()}
                    aria-pressed={theme === "dark"}
                    className={`flex items-center gap-2 cursor-pointer rounded-lg px-3.5 py-1.5 text-sm transition-colors ${
                      theme === "dark"
                        ? "bg-surface font-medium text-ink"
                        : "text-ink-soft hover:text-ink"
                    }`}
                  >
                    <MdDarkMode className="h-4 w-4" />
                    Dark
                  </button>
                </div>
              </div>

              <Select
                label="Active currency"
                value={currency}
                onChange={(event) =>
                  updateCurrency(event.target.value).catch((error) =>
                    setFeedback({
                      tone: "error",
                      text: error.message || "Could not update currency.",
                    }),
                  )
                }
              >
                {CURRENCIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>

              <Button variant="secondary" onClick={handleSignOut}>
                <MdLogout className="h-4 w-4" />
                Sign out
              </Button>
            </div>
          </Panel>

          <Panel className="border-expense/30">
            <div className="p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold text-expense">
                <MdDeleteForever className="h-4 w-4" />
                Delete all financial data
              </h2>
              <p className="mt-1.5 text-sm text-ink-soft">
                Permanently remove every transaction, budget, loan, savings goal
                and recurring rule. Your profile and login stay active.
              </p>

              <div className="mt-4">
                {!isConfirmingDelete ? (
                  <Button variant="danger" onClick={() => setIsConfirmingDelete(true)}>
                    Delete all financial data
                  </Button>
                ) : (
                  <div className="flex flex-col gap-3 rounded-xl border border-expense/30 bg-expense-soft p-4">
                    <p className="text-sm font-medium text-expense">
                      This cannot be undone. Confirm deletion?
                    </p>
                    {pinEnabled ? (
                      <PinInput
                        label="Enter your transaction PIN to confirm"
                        value={deletePin}
                        onChange={setDeletePin}
                        invalid={
                          feedback.tone === "error" &&
                          /PIN/i.test(feedback.text)
                        }
                      />
                    ) : (
                      <p className="text-sm text-ink-soft">
                        Set a transaction PIN in Account security before you can
                        delete all financial data.
                      </p>
                    )}
                    <div className="flex gap-2">
                      <Button
                        variant="danger"
                        onClick={handleNuclearDelete}
                        disabled={isSubmitting || (pinEnabled && deletePin.length !== 4)}
                      >
                        {isSubmitting ? "Deleting…" : "Confirm deletion"}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setIsConfirmingDelete(false);
                          setDeletePin("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </PageShell>
  );
}
