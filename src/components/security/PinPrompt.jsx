import Modal from "../ui/Modal";
import Button from "../ui/Button";
import PinInput from "../ui/PinInput";

/**
 * The shared "enter your transaction PIN" dialog used before any edit or
 * delete. The owner (usePinPrompt) handles verification; this only renders.
 */
export default function PinPrompt({
  open,
  title = "Enter your PIN",
  description,
  confirmLabel = "Verify",
  pin = "",
  onPinChange,
  error,
  verifying = false,
  onConfirm,
  onClose,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button
            variant="primary"
            onClick={onConfirm}
            disabled={pin.length !== 4 || verifying}
            className="flex-1"
          >
            {verifying ? "Verifying…" : confirmLabel}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <PinInput
        value={pin}
        onChange={onPinChange}
        invalid={Boolean(error)}
        autoFocus
        onKeyDown={(event) => {
          if (event.key === "Enter" && pin.length === 4 && !verifying) {
            onConfirm?.();
          }
        }}
      />
      {error ? <p className="mt-2 text-sm text-expense">{error}</p> : null}
    </Modal>
  );
}
