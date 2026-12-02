import { useCallback, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import PinPrompt from "../components/security/PinPrompt";

const NO_PIN_MESSAGE =
  "Set a transaction PIN in Settings before editing or deleting entries.";

/**
 * Centralises the PIN confirmation flow for edit and delete actions.
 *
 * Call `requestPin({ description, onConfirm })` from a click handler. When a
 * PIN is configured the modal opens and `onConfirm` runs only after the PIN
 * verifies. If no PIN exists the user is told to create one in Settings.
 *
 * Render the returned `pinPrompt` once inside the page.
 */
export default function usePinPrompt() {
  const { verifyPin, pinEnabled } = useAuth();
  const [request, setRequest] = useState(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);

  const requestPin = useCallback(
    (options) => {
      if (!pinEnabled) {
        window.alert(NO_PIN_MESSAGE);
        return false;
      }

      setRequest({
        title: "Enter your PIN",
        description: "Confirm your transaction PIN to continue.",
        confirmLabel: "Verify",
        ...options,
      });
      setPin("");
      setError("");
      return true;
    },
    [pinEnabled],
  );

  const close = useCallback(() => {
    setRequest(null);
    setPin("");
    setError("");
    setVerifying(false);
  }, []);

  const confirm = useCallback(async () => {
    if (!request || pin.length !== 4 || verifying) return;

    setVerifying(true);
    setError("");

    let ok;
    try {
      ok = await verifyPin(pin);
    } catch (err) {
      setError(err.message || "Could not verify the PIN.");
      setVerifying(false);
      return;
    }

    setVerifying(false);

    if (!ok) {
      setError("Incorrect PIN.");
      return;
    }

    const action = request.onConfirm;
    close();
    await action?.();
  }, [request, pin, verifying, verifyPin, close]);

  const pinPrompt = (
    <PinPrompt
      open={Boolean(request)}
      title={request?.title}
      description={request?.description}
      confirmLabel={request?.confirmLabel}
      pin={pin}
      onPinChange={setPin}
      error={error}
      verifying={verifying}
      onConfirm={confirm}
      onClose={close}
    />
  );

  return { requestPin, pinPrompt };
}
