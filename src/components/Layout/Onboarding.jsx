import { useState } from "react";
import { MdEmail, MdLock, MdPerson } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { Mark } from "../Brand/Logo";
import Button from "../ui/Button";
import Alert from "../ui/Alert";
import { TextInput } from "../ui/Field";

export default function Onboarding() {
  const { signUp, signIn } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState("signup");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    bio: "",
  });

  const isSignup = mode === "signup";

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const switchMode = () => {
    setMode(isSignup ? "login" : "signup");
    setError("");
    setMessage("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (isSignup && !formData.firstName.trim()) {
      setError("Enter your first name.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (isSignup) {
        const result = await signUp({
          email: formData.email.trim(),
          password: formData.password,
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          bio: formData.bio.trim(),
        });

        if (result.needsEmailConfirmation) {
          setMessage(
            "Account created. Check your email for the confirmation link, then sign in.",
          );
          setMode("login");
        }
      } else {
        await signIn({
          email: formData.email.trim(),
          password: formData.password,
        });
        // Always land on the dashboard after signing in, regardless of the
        // URL the sign-in form was opened from.
        navigate("/", { replace: true });
      }
    } catch (submitError) {
      setError(
        submitError.message || "Could not sign in. Check your details and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-2">
      {/* The clay panel: the one saturated surface, ruled like a ledger page. */}
      <aside className="relative hidden overflow-hidden bg-accent-fill p-10 text-on-accent lg:flex lg:flex-col lg:justify-between">
        <div className="ledger-rules pointer-events-none absolute inset-0" aria-hidden="true" />

        <div className="relative flex items-center gap-2.5">
          <Mark className="h-8 w-8" />
          <span className="text-lg font-semibold tracking-tight">Mero Hisab</span>
        </div>

        <div className="relative max-w-sm">
          <p className="text-3xl font-semibold leading-tight tracking-tight">
            Your money, written down.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-on-accent/80">
            Expenses, income, what you owe and what you are owed — every entry
            kept in one ledger that follows you across devices.
          </p>
        </div>

        <p className="relative text-xs text-on-accent/70">
          Your records are private to your account.
        </p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <Mark className="h-7 w-7 text-accent" />
            <span className="text-[17px] font-semibold tracking-tight text-ink">
              Mero Hisab
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            {isSignup ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            {isSignup
              ? "Start your ledger in under a minute."
              : "Sign in to open your ledger."}
          </p>

          <form onSubmit={handleSubmit} className="mt-7 flex flex-col gap-4">
            {isSignup ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="relative">
                  <MdPerson className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                  <input
                    type="text"
                    name="firstName"
                    placeholder="First name"
                    className="h-11 w-full rounded-xl border border-hairline bg-sunken pl-10 pr-3.5 text-sm text-ink outline-none transition placeholder:text-ink-faint focus:border-accent focus:bg-surface"
                    value={formData.firstName}
                    onChange={handleChange}
                    required
                  />
                </div>
                <TextInput
                  name="lastName"
                  placeholder="Last name"
                  value={formData.lastName}
                  onChange={handleChange}
                />
              </div>
            ) : null}

            <div className="relative">
              <MdEmail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <input
                type="email"
                name="email"
                placeholder="Email address"
                autoComplete="email"
                className="h-11 w-full rounded-xl border border-hairline bg-sunken pl-10 pr-3.5 text-sm text-ink outline-none transition placeholder:text-ink-faint focus:border-accent focus:bg-surface"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="relative">
              <MdLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <input
                type="password"
                name="password"
                placeholder="Password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                className="h-11 w-full rounded-xl border border-hairline bg-sunken pl-10 pr-3.5 text-sm text-ink outline-none transition placeholder:text-ink-faint focus:border-accent focus:bg-surface"
                value={formData.password}
                onChange={handleChange}
                minLength={6}
                required
              />
            </div>

            {isSignup ? (
              <TextInput
                name="bio"
                placeholder="Short bio (optional)"
                value={formData.bio}
                onChange={handleChange}
              />
            ) : null}

            {error ? <Alert tone="error">{error}</Alert> : null}
            {message ? <Alert tone="success">{message}</Alert> : null}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmitting}
              className="mt-1 w-full"
            >
              {isSubmitting
                ? "Please wait…"
                : isSignup
                  ? "Create account"
                  : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 text-sm text-ink-soft">
            {isSignup ? "Already have an account?" : "New to Mero Hisab?"}{" "}
            <button
              type="button"
              onClick={switchMode}
              className="font-medium text-accent-deep transition-colors hover:text-accent"
            >
              {isSignup ? "Sign in" : "Create an account"}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
