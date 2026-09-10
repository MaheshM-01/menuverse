import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Smartphone, CheckCircle2, Loader2, X, AlertCircle, MessageSquare, RotateCw, ShieldCheck } from "lucide-react";
import { customerApi } from "../../lib/api";
import { useSessionStore, getTabSessionToken } from "../../store/session-store";

interface CustomerPhoneOtpModalProps {
  isOpen: boolean;
  tableId: number;
  onClose: () => void;
  onSuccess: (phone: string, customerId: string) => void;
  requiredReason?: string;
}

export const CustomerPhoneOtpModal: React.FC<CustomerPhoneOtpModalProps> = ({
  isOpen,
  tableId,
  onClose,
  onSuccess,
  requiredReason,
}) => {
  const [step, setStep] = useState<"PHONE" | "OTP">("PHONE");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [consentSaveContact, setConsentSaveContact] = useState(false);
  const [channel, setChannel] = useState<"WHATSAPP" | "SMS">("WHATSAPP");

  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [mockCode, setMockCode] = useState<string | null>(null);

  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const { session_token, setPhoneVerified, setSession } = useSessionStore();

  useEffect(() => {
    if (isOpen) {
      setStep("PHONE");
      setError(null);
      setOtpDigits(["", "", "", "", "", ""]);
    }
  }, [isOpen]);

  useEffect(() => {
    let interval: any;
    if (cooldown > 0) {
      interval = setInterval(() => setCooldown((c) => c - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [cooldown]);

  if (!isOpen) return null;

  const handleSendOtp = async () => {
    const rawDigits = phone.replace(/\D/g, "");
    if (rawDigits.length < 10) {
      setError("Please enter a valid 10-digit mobile number");
      return;
    }
    if (!name.trim()) {
      setError("Please enter your name so the kitchen can identify and serve your table.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const activeSessionToken = session_token || getTabSessionToken();
      const res = await customerApi.sendOtp(rawDigits, tableId, activeSessionToken, channel);
      setCooldown(res.cooldown_seconds || 60);
      if (res.mock_code) {
        setMockCode(res.mock_code);
      }
      setStep("OTP");
      setTimeout(() => otpInputsRef.current[0]?.focus(), 200);
    } catch (err: any) {
      setError(err.message || "Failed to send verification code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpDigitChange = (index: number, val: string) => {
    if (!/^\d*$/.test(val)) return;
    const char = val.slice(-1);
    const nextDigits = [...otpDigits];
    nextDigits[index] = char;
    setOtpDigits(nextDigits);
    setError(null);

    if (char && index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }

    // Auto verify when all 6 digits entered
    if (char && index === 5 && nextDigits.every((d) => d !== "")) {
      submitOtp(nextDigits.join(""));
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const submitOtp = async (code: string) => {
    setLoading(true);
    setError(null);

    try {
      const rawDigits = phone.replace(/\D/g, "");
      const activeSessionToken = session_token || getTabSessionToken();
      const res = await customerApi.verifyOtp(
        rawDigits,
        code,
        tableId,
        activeSessionToken,
        name || undefined,
        consentSaveContact
      );

      setPhoneVerified(res.phone, res.customer_id);
      if (name.trim()) {
        useSessionStore.setState({ name: name.trim() });
      }
      onSuccess(res.phone, res.customer_id);
      onClose();
    } catch (err: any) {
      setError(err.message || "Invalid verification code");
      setOtpDigits(["", "", "", "", "", ""]);
      otpInputsRef.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ type: "spring", damping: 25, stiffness: 350 }}
          className="relative w-full max-w-sm overflow-hidden border shadow-2xl rounded-3xl bg-neutral-900/90 border-white/10 text-neutral-100"
        >
          {/* Accent Header */}
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />

          <button
            onClick={onClose}
            className="absolute p-2 text-neutral-400 rounded-full top-4 right-4 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="p-6">
            {step === "PHONE" ? (
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-14 h-14 mb-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shadow-inner">
                  <Smartphone className="w-7 h-7" />
                </div>

                <h3 className="text-xl font-bold tracking-tight">Mobile Verification</h3>
                <p className="mt-1 text-xs text-neutral-400">
                  {requiredReason || "Verify your mobile number to confirm kitchen preparation & track your order in real-time."}
                </p>

                {/* Channel Toggle */}
                <div className="flex justify-center gap-2 mt-4 p-1 rounded-xl bg-white/5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setChannel("WHATSAPP")}
                    className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                      channel === "WHATSAPP"
                        ? "bg-emerald-500 text-neutral-950 font-semibold shadow-sm"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    WhatsApp OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannel("SMS")}
                    className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                      channel === "SMS"
                        ? "bg-emerald-500 text-neutral-950 font-semibold shadow-sm"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    SMS OTP
                  </button>
                </div>

                {/* Form Inputs */}
                <div className="space-y-3 mt-4 text-left">
                  <div>
                    <label className="text-xs font-medium text-neutral-300">Mobile Number</label>
                    <div className="flex mt-1 overflow-hidden border rounded-xl bg-white/5 border-white/10 focus-within:border-emerald-500/60 focus-within:ring-2 focus-within:ring-emerald-500/20">
                      <span className="flex items-center px-3 text-xs font-semibold text-neutral-400 bg-white/5 border-r border-white/10">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        placeholder="9876543210"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value.replace(/\D/g, ""));
                          setError(null);
                        }}
                        className="w-full px-3 py-2.5 text-sm bg-transparent outline-none text-white placeholder:text-neutral-500 font-medium tracking-wider"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-neutral-300">Your Name <span className="text-rose-400">*</span></label>
                    <input
                      type="text"
                      placeholder="Enter your name (required)"
                      value={name}
                      onChange={(e) => { setName(e.target.value); setError(null); }}
                      className="w-full px-3 py-2.5 mt-1 text-sm bg-white/5 border border-white/10 rounded-xl outline-none text-white placeholder:text-neutral-500 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20"
                    />
                    <p className="mt-1 text-[10px] text-neutral-500">Kitchen & server will use your name to identify your order at the table.</p>
                  </div>

                  {/* DPDP Consent */}
                  <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={consentSaveContact}
                      onChange={(e) => setConsentSaveContact(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-white/20 text-emerald-500 bg-white/5 focus:ring-0 focus:ring-offset-0"
                    />
                    <span className="text-[11px] leading-tight text-neutral-400">
                      Save my number for order tracking, digital WhatsApp receipts & loyalty rewards (DPDP Act 2023).
                    </span>
                  </label>
                </div>

                {error && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-rose-400 mt-3">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  onClick={handleSendOtp}
                  disabled={loading || phone.replace(/\D/g, "").length < 10 || !name.trim()}
                  className="flex items-center justify-center w-full py-3.5 px-4 mt-5 font-semibold text-neutral-950 transition-all rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none shadow-lg shadow-emerald-500/20"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Send Verification Code"}
                </button>
              </div>
            ) : (
              /* Step 2: OTP Input */
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-14 h-14 mb-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shadow-inner">
                  <ShieldCheck className="w-7 h-7" />
                </div>

                <h3 className="text-xl font-bold tracking-tight">Enter 6-Digit Code</h3>
                <p className="mt-1 text-xs text-neutral-400">
                  Sent to <span className="font-semibold text-neutral-200">+91 {phone}</span> via {channel}.
                </p>

                {mockCode && (
                  <div className="p-2 mt-2 text-xs font-mono font-medium text-emerald-300 border rounded-lg bg-emerald-500/10 border-emerald-500/20">
                    Test Mode Code: <span className="font-bold underline">{mockCode}</span>
                  </div>
                )}

                {/* 6-Digit OTP Boxes */}
                <div className="flex justify-center gap-2 my-5">
                  {otpDigits.map((d, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        otpInputsRef.current[i] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={1}
                      disabled={loading}
                      value={d}
                      onChange={(e) => handleOtpDigitChange(i, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(i, e)}
                      className={`w-10 h-12 text-xl font-bold text-center transition-all border rounded-xl bg-white/5 outline-none ${
                        d
                          ? "border-emerald-400 text-emerald-300 ring-2 ring-emerald-400/20 bg-emerald-500/5"
                          : "border-white/10 text-white focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20"
                      }`}
                    />
                  ))}
                </div>

                {error && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-rose-400 mb-3">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  onClick={() => submitOtp(otpDigits.join(""))}
                  disabled={loading || otpDigits.some((d) => !d)}
                  className="flex items-center justify-center w-full py-3.5 px-4 font-semibold text-neutral-950 transition-all rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none shadow-lg shadow-emerald-500/20"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Verify & Place Order"}
                </button>

                {/* Resend & Change Phone */}
                <div className="flex items-center justify-between mt-4 text-xs text-neutral-400">
                  <button
                    onClick={() => setStep("PHONE")}
                    className="hover:text-white transition-colors"
                  >
                    Change Number
                  </button>
                  <button
                    onClick={handleSendOtp}
                    disabled={cooldown > 0 || loading}
                    className="flex items-center gap-1 text-emerald-400 hover:underline disabled:opacity-50 disabled:no-underline"
                  >
                    <RotateCw className="w-3 h-3" />
                    {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
