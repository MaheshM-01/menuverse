import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { KeyRound, ShieldAlert, CheckCircle2, Loader2, X, AlertCircle } from "lucide-react";
import { customerApi } from "../../lib/api";
import { useSessionStore, getTabSessionToken } from "../../store/session-store";

interface TablePinModalProps {
  isOpen: boolean;
  tableId: number;
  onClose: () => void;
  onSuccess: (pinToken: string) => void;
}

export const TablePinModal: React.FC<TablePinModalProps> = ({
  isOpen,
  tableId,
  onClose,
  onSuccess,
}) => {
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number | null>(null);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const { session_token, setTablePinToken } = useSessionStore();

  useEffect(() => {
    if (isOpen) {
      setDigits(["", "", "", ""]);
      setError(null);
      setTimeout(() => inputsRef.current[0]?.focus(), 150);
    }
  }, [isOpen]);

  useEffect(() => {
    let timer: any;
    if (lockoutSeconds && lockoutSeconds > 0) {
      timer = setInterval(() => {
        setLockoutSeconds((prev) => (prev && prev > 1 ? prev - 1 : null));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  if (!isOpen) return null;

  const handleDigitChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const char = value.slice(-1);
    const nextDigits = [...digits];
    nextDigits[index] = char;
    setDigits(nextDigits);
    setError(null);

    if (char && index < 3) {
      inputsRef.current[index + 1]?.focus();
    }

    // Auto submit if all 4 digits entered
    if (char && index === 3 && nextDigits.every((d) => d !== "")) {
      submitPin(nextDigits.join(""));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const submitPin = async (fullPin: string) => {
    setLoading(true);
    setError(null);

    try {
      const activeSessionToken = session_token || getTabSessionToken();
      const res = await customerApi.verifyTablePin(tableId, fullPin, activeSessionToken);
      setTablePinToken(res.pin_token);
      onSuccess(res.pin_token);
      onClose();
    } catch (err: any) {
      const msg = err.message || "Invalid Table PIN";
      if (msg.includes("wait") || msg.includes("locked")) {
        setLockoutSeconds(900);
      }
      setError(msg);
      setDigits(["", "", "", ""]);
      inputsRef.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ type: "spring", damping: 25, stiffness: 350 }}
          className="relative w-full max-w-sm overflow-hidden border shadow-2xl rounded-3xl bg-neutral-900/90 border-white/10 text-neutral-100"
        >
          {/* Top Banner Accent */}
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500" />

          <button
            onClick={onClose}
            className="absolute p-2 text-neutral-400 rounded-full top-4 right-4 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="p-6 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 mb-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 shadow-inner">
              <KeyRound className="w-7 h-7" />
            </div>

            <h3 className="text-xl font-bold tracking-tight">Table {tableId} PIN</h3>
            <p className="mt-1 text-sm text-neutral-400">
              Please enter the 4-digit PIN printed on your physical table standee to confirm orders.
            </p>

            {/* Lockout Banner */}
            {lockoutSeconds ? (
              <div className="flex items-center gap-2 p-3 mt-4 text-xs font-medium text-rose-300 border rounded-xl bg-rose-500/10 border-rose-500/20">
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
                <span>Device locked for {Math.floor(lockoutSeconds / 60)}m {lockoutSeconds % 60}s due to failed attempts. Ask staff for assistance.</span>
              </div>
            ) : null}

            {/* 4-Digit Box Inputs */}
            <div className="flex justify-center gap-3 my-6">
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputsRef.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  disabled={loading || Boolean(lockoutSeconds)}
                  value={digit}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  className={`w-13 h-14 text-2xl font-bold text-center transition-all border rounded-2xl bg-white/5 outline-none ${
                    digit
                      ? "border-amber-400 text-amber-300 ring-2 ring-amber-400/20 bg-amber-500/5"
                      : "border-white/10 text-white focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20"
                  }`}
                />
              ))}
            </div>

            {error && !lockoutSeconds && (
              <div className="flex items-center justify-center gap-1.5 text-xs text-rose-400 mb-4 animate-shake">
                <AlertCircle className="w-4 h-4" />
                <span>{error}</span>
              </div>
            )}

            <button
              onClick={() => submitPin(digits.join(""))}
              disabled={loading || digits.some((d) => !d) || Boolean(lockoutSeconds)}
              className="flex items-center justify-center w-full py-3.5 px-4 font-semibold text-neutral-950 transition-all rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none shadow-lg shadow-amber-500/25"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                "Verify & Order"
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
