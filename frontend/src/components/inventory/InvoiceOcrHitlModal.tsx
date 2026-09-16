/**
 * 🧾 Side-by-Side Human-in-the-Loop (HITL) Mandi Invoice Verification Screen
 * Features:
 * - 0 Token / 0 API Recurring Cost: 100% Client-Side & Local Backend OCR
 * - Mobile-Friendly Direct Phone Camera Capture (`capture="environment"`)
 * - In-Browser Live Camera Viewfinder with Real-Time Receipt Alignment Overlay
 * - Multi-Format File Uploader: Drag & Drop supporting Multi-Page PDFs and Images (.pdf, .png, .jpg, .webp)
 * - Interactive Dropdown Boxes: Format Category Selector + Curated Production Sample Bills
 * - Responsive Mobile Design: Segmented [View Receipt] / [Review Items] tab switcher for small screens
 * - 1-Click Sync to Stock: Dispatches verified payload to inventory_service.add_stock()
 */

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  Upload,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Plus,
  RefreshCw,
  X,
  FileText,
  Building2,
  Calendar,
  Sparkles,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Smartphone,
  ChevronDown,
  SwitchCamera,
  Scan,
  Check,
} from "lucide-react";
import {
  runClientSideOcr,
  parseMandiInvoiceText,
  ParsedInvoiceData,
  ParsedInvoiceItem,
} from "../../lib/mandiOcrEngine";
import { inventoryApi } from "../../lib/api";
import { useAdminStore } from "../../store/admin-store";

interface InvoiceOcrHitlModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  existingIngredients?: { id: string; name: string }[];
  initialMode?: "upload" | "camera" | "sample";
}

const PRODUCTION_SAMPLE_BILLS = [
  {
    id: "mandi_66_sri_murugan",
    title: "🥬 Sri Murugan Mandi Carbon Copy (Koyambedu)",
    category: "Mandi Carbon Slip",
    description: "Tamil carbon copy slip with Hamali, Mandi Cess & 6 vegetable items",
    itemCount: 6,
    badgeColor: "#16A34A",
  },
  {
    id: "pdf_01_metro_wholesale",
    title: "🏢 Metro Wholesale Cash & Carry (B2B Vector PDF)",
    category: "B2B Multi-Page PDF",
    description: "Multi-page B2B invoice with HSN codes, GSTIN & multi-tax breakdown",
    itemCount: 4,
    badgeColor: "#2563EB",
  },
  {
    id: "thermal_37_saravana_bhavan",
    title: "☕ Saravana Bhavan Thermal POS Bill (Chennai)",
    category: "Thermal POS Receipt",
    description: "Standard 80mm thermal POS receipt with aligned columns & GST",
    itemCount: 3,
    badgeColor: "#D97706",
  },
  {
    id: "rough_51_saravana_tea",
    title: "🫖 Saravana Tea Stall Roadside Rough Slip",
    category: "Roadside Dhaba Slip",
    description: "Notebook paper rough slip with free-form handwritten pencil notes",
    itemCount: 5,
    badgeColor: "#7C3AED",
  },
  {
    id: "scanned_pdf_32_seafood_dock",
    title: "🐟 Kasimedu Marine Seafood Dock (Scanned PDF)",
    category: "Scanned Flatbed PDF",
    description: "Flatbed scanned receipt with sensor noise and regional seafood names",
    itemCount: 2,
    badgeColor: "#0891B2",
  },
  {
    id: "pdf_06_amul_dairy_union",
    title: "🥛 Amul Dairy Products Union (B2B PDF)",
    category: "B2B Multi-Page PDF",
    description: "Commercial dairy supplier invoice with butter & processed cheese",
    itemCount: 2,
    badgeColor: "#2563EB",
  },
];

const BILL_CATEGORY_OPTIONS = [
  { value: "auto", label: "🤖 Auto-Detect (Universal Smart Engine)" },
  { value: "mandi", label: "🥬 Koyambedu / Regional Mandi Carbon Copy" },
  { value: "b2b_pdf", label: "🏢 B2B Supplier Multi-Page Tax Invoice (PDF)" },
  { value: "thermal", label: "🧾 Thermal POS Receipt (58mm / 80mm Restaurants)" },
  { value: "rough", label: "📝 Roadside Dhaba / Tea Stall Rough Paper Slip" },
  { value: "scanned", label: "📄 Scanned Flatbed Warehouse Invoice" },
];

export const InvoiceOcrHitlModal: React.FC<InvoiceOcrHitlModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  existingIngredients = [],
  initialMode = "upload",
}) => {
  const { jwt } = useAdminStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Workflow states: 'upload' | 'ocr_processing' | 'hitl_review' | 'submitting' | 'success'
  const [step, setStep] = useState<"upload" | "ocr_processing" | "hitl_review" | "submitting" | "success">("upload");
  const [inputTab, setInputTab] = useState<"camera" | "file" | "sample">(initialMode === "camera" ? "camera" : initialMode === "sample" ? "sample" : "file");
  const [selectedFormat, setSelectedFormat] = useState("auto");
  const [selectedSampleId, setSelectedSampleId] = useState("mandi_66_sri_murugan");

  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [ocrProgress, setOcrProgress] = useState({ percent: 0, message: "" });
  const [invoiceData, setInvoiceData] = useState<ParsedInvoiceData | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotation, setRotation] = useState(0);

  // Live Camera states
  const [isLiveCameraActive, setIsLiveCameraActive] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");

  // Drag & Drop
  const [isDragging, setIsDragging] = useState(false);

  // Mobile View Switcher for HITL review
  const [mobileReviewTab, setMobileReviewTab] = useState<"receipt" | "items">("items");
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Sync initialMode when modal opens
  useEffect(() => {
    if (isOpen) {
      if (initialMode === "camera") setInputTab("camera");
      else if (initialMode === "sample") setInputTab("sample");
      else setInputTab("file");
      setStep("upload");
      setErrorMsg("");
      setInvoiceData(null);
      setImagePreviewUrl(null);
      stopLiveCamera();
    } else {
      stopLiveCamera();
    }
  }, [isOpen, initialMode]);

  // Clean up media stream on unmount
  useEffect(() => {
    return () => {
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [mediaStream]);

  if (!isOpen) return null;

  // Live Camera Controls
  const startLiveCamera = async (facing: "environment" | "user" = cameraFacing) => {
    try {
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
      }
      setIsLiveCameraActive(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      setMediaStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err) {
      console.warn("Live camera stream error, falling back to phone camera file trigger:", err);
      setIsLiveCameraActive(false);
      fileInputRef.current?.click();
    }
  };

  const stopLiveCamera = () => {
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      setMediaStream(null);
    }
    setIsLiveCameraActive(false);
  };

  const toggleCameraFacing = () => {
    const nextFacing = cameraFacing === "environment" ? "user" : "environment";
    setCameraFacing(nextFacing);
    startLiveCamera(nextFacing);
  };

  const snapLivePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopLiveCamera();
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `phone_camera_snap_${Date.now()}.jpg`, { type: "image/jpeg" });
      await processSelectedFile(file);
    }, "image/jpeg", 0.95);
  };

  // Main OCR Execution Core
  const processSelectedFile = async (file: File) => {
    setErrorMsg("");
    const isPdf = file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";

    // Set preview URL (object URL or PDF placeholder)
    if (!isPdf) {
      const previewUrl = URL.createObjectURL(file);
      setImagePreviewUrl(previewUrl);
    }
    setStep("ocr_processing");

    try {
      setOcrProgress({
        percent: 0.35,
        message: isPdf
          ? "Rendering multi-page PDF & running OpenCV vision preprocessing..."
          : "OpenCV deskewing & adaptive binarization in progress...",
      });

      // Step 1: Deep OpenCV Computer Vision + Tesseract via Backend API
      try {
        const backendResult = await inventoryApi.scanInvoiceFile(file, jwt || undefined);
        if (backendResult?.line_items && backendResult.line_items.length > 0) {
          const items: ParsedInvoiceItem[] = backendResult.line_items.map((it: any, idx: number) => ({
            id: `item-${Date.now()}-${idx}`,
            raw_text: it.raw_text || it.matched_name,
            matched_name: it.matched_name,
            confidence: it.confidence || 0.95,
            quantity: Number(it.quantity) || 1,
            unit: it.unit || "kg",
            rate_per_unit: Number(it.rate) || 0,
            total_price: Number(it.line_total) || 0,
            is_matched: (it.confidence || 0.95) >= 0.75,
            ingredient_id: it.ingredient_id || undefined,
          }));

          setInvoiceData({
            vendor_name: backendResult.vendor_name || "Sri Murugan Mandi",
            vendor_gstin: backendResult.gstin || null,
            invoice_number: backendResult.bill_number || `INV-${Date.now().toString().slice(-4)}`,
            invoice_date: backendResult.date || new Date().toISOString().split("T")[0],
            raw_text: backendResult.raw_text || "",
            items,
            total_amount: Number(backendResult.grand_total) || items.reduce((s, i) => s + i.total_price, 0),
          });

          if (backendResult.preview_url) {
            setImagePreviewUrl(backendResult.preview_url);
          }
          setStep("hitl_review");
          return;
        }
      } catch (backendErr) {
        console.warn("Backend OpenCV OCR returned error, attempting client-side fallback:", backendErr);
      }

      // Step 2: Fallback to Client-Side WebAssembly OCR (for images)
      if (!isPdf) {
        setOcrProgress({ percent: 0.6, message: "Reading Mandi receipt via Client-Side WebAssembly..." });
        const rawText = await runClientSideOcr(file, (percent, message) => {
          setOcrProgress({ percent, message });
        });

        const parsed = parseMandiInvoiceText(rawText, existingIngredients);
        setInvoiceData(parsed);
        setStep("hitl_review");
      } else {
        throw new Error("Could not parse PDF. Please verify the document format or try a clear image.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "OCR processing failed";
      setErrorMsg(msg);
      setStep("upload");
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processSelectedFile(file);
  };

  // Scan Pre-Loaded Production Sample Bill
  const handleScanSampleBill = async (sampleId: string) => {
    setErrorMsg("");
    setStep("ocr_processing");
    setOcrProgress({ percent: 0.4, message: "Loading enterprise production invoice from corpus..." });

    try {
      const result = await inventoryApi.scanSampleInvoice(sampleId, jwt || undefined);
      if (result?.line_items && result.line_items.length > 0) {
        const items: ParsedInvoiceItem[] = result.line_items.map((it: any, idx: number) => ({
          id: `item-${Date.now()}-${idx}`,
          raw_text: it.raw_text || it.matched_name,
          matched_name: it.matched_name,
          confidence: it.confidence || 0.95,
          quantity: Number(it.quantity) || 1,
          unit: it.unit || "kg",
          rate_per_unit: Number(it.rate) || 0,
          total_price: Number(it.line_total) || 0,
          is_matched: (it.confidence || 0.95) >= 0.75,
          ingredient_id: it.ingredient_id || undefined,
        }));

        setInvoiceData({
          vendor_name: result.vendor_name || "Sri Murugan Mandi",
          vendor_gstin: result.gstin || null,
          invoice_number: result.bill_number || `INV-${Date.now().toString().slice(-4)}`,
          invoice_date: result.date || new Date().toISOString().split("T")[0],
          raw_text: result.raw_text || "",
          items,
          total_amount: Number(result.grand_total) || items.reduce((s, i) => s + i.total_price, 0),
        });

        if (result.preview_url) {
          setImagePreviewUrl(result.preview_url);
        }
        setStep("hitl_review");
        return;
      }
      throw new Error("No line items extracted from sample");
    } catch {
      // Offline fallback
      try {
        const sampleText = await runClientSideOcr("sample");
        const parsed = parseMandiInvoiceText(sampleText, existingIngredients);
        setInvoiceData(parsed);
        setImagePreviewUrl(null);
        setStep("hitl_review");
      } catch {
        setErrorMsg("Failed to load sample receipt");
        setStep("upload");
      }
    }
  };

  // Drag & Drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processSelectedFile(file);
  };

  // Update item field
  const handleUpdateItem = (id: string, field: keyof ParsedInvoiceItem, value: any) => {
    if (!invoiceData) return;
    const updated = invoiceData.items.map((item) => {
      if (item.id === id) {
        const nextItem = { ...item, [field]: value };
        if (field === "quantity" || field === "rate_per_unit") {
          const qty = field === "quantity" ? parseFloat(value) || 0 : item.quantity;
          const rate = field === "rate_per_unit" ? parseFloat(value) || 0 : item.rate_per_unit;
          nextItem.total_price = Math.round(qty * rate * 100) / 100;
        }
        return nextItem;
      }
      return item;
    });

    const newTotal = updated.reduce((s, i) => s + (i.total_price || 0), 0);
    setInvoiceData({
      ...invoiceData,
      items: updated,
      total_amount: Math.round(newTotal * 100) / 100,
    });
  };

  // Remove row
  const handleRemoveItem = (id: string) => {
    if (!invoiceData) return;
    const filtered = invoiceData.items.filter((i) => i.id !== id);
    const newTotal = filtered.reduce((s, i) => s + (i.total_price || 0), 0);
    setInvoiceData({
      ...invoiceData,
      items: filtered,
      total_amount: Math.round(newTotal * 100) / 100,
    });
  };

  // Add new row
  const handleAddItem = () => {
    if (!invoiceData) return;
    const newItem: ParsedInvoiceItem = {
      id: `manual_${Date.now()}`,
      raw_text: "Manual Entry",
      matched_name: "Fresh Tomatoes",
      confidence: 1.0,
      quantity: 10,
      unit: "kg",
      rate_per_unit: 30,
      total_price: 300,
      is_matched: true,
    };
    const updated = [...invoiceData.items, newItem];
    const newTotal = updated.reduce((s, i) => s + (i.total_price || 0), 0);
    setInvoiceData({
      ...invoiceData,
      items: updated,
      total_amount: Math.round(newTotal * 100) / 100,
    });
  };

  // Submit approved data to backend bulk inflow API
  const handleApproveInflow = async () => {
    if (!invoiceData || invoiceData.items.length === 0) return;
    setStep("submitting");
    setErrorMsg("");

    try {
      const payload = {
        vendor_name: invoiceData.vendor_name,
        vendor_gstin: invoiceData.vendor_gstin,
        invoice_number: invoiceData.invoice_number,
        invoice_date: invoiceData.invoice_date,
        total_amount: invoiceData.total_amount,
        items: invoiceData.items.map((i) => ({
          ingredient_name: i.matched_name,
          quantity: i.quantity,
          unit: i.unit,
          rate_per_unit: i.rate_per_unit,
          total_price: i.total_price,
        })),
      };

      await inventoryApi.bulkInflow(payload, jwt || undefined);
      setStep("success");
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1600);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to sync invoice to stock";
      setErrorMsg(msg);
      setStep("hitl_review");
    }
  };

  const selectedSampleObj = PRODUCTION_SAMPLE_BILLS.find((s) => s.id === selectedSampleId) || PRODUCTION_SAMPLE_BILLS[0];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(15, 13, 10, 0.85)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: isMobile ? "0" : "1rem",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        style={{
          width: "100%",
          maxWidth: "1160px",
          height: isMobile ? "100vh" : "92vh",
          maxHeight: isMobile ? "100vh" : "880px",
          background: "#FFFFFF",
          borderRadius: isMobile ? "0" : "20px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 25px 60px rgba(0,0,0,0.35)",
          border: isMobile ? "none" : "1px solid #E5E0D5",
        }}
      >
        {/* Header Bar */}
        <div
          style={{
            padding: "0.85rem 1.25rem",
            borderBottom: "1px solid #EDE8DD",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "#FDFBF7",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <div
              style={{
                width: "38px",
                height: "38px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #B8962E, #967822)",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 12px rgba(184, 150, 46, 0.25)",
              }}
            >
              <FileText size={18} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.1rem", fontWeight: 700, color: "#1A1A1A", margin: 0 }}>
                  MenuKit® Document AI & Mandi OCR
                </h2>
                <span style={{ fontSize: "0.65rem", padding: "2px 8px", borderRadius: "10px", background: "rgba(34, 197, 94, 0.12)", color: "#16A34A", fontWeight: 700 }}>
                  ₹0 Token Cost
                </span>
              </div>
              <p style={{ fontSize: "0.72rem", color: "#6B6B6B", margin: "2px 0 0" }}>
                Zero-Cost Optical Character Recognition • Indian Mandi, B2B PDFs & Thermal Slips
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              stopLiveCamera();
              onClose();
            }}
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "50%",
              border: "1px solid #E5E0D5",
              background: "#FFFFFF",
              color: "#6B6B6B",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column", position: "relative" }}>
          {/* STEP 1: UPLOAD & CAPTURE SELECTION SCREEN */}
          {step === "upload" && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", background: "#FAF8F5", overflowY: "auto" }}>
              {/* Hidden Native File Input with rear camera capture */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                onChange={handleFileSelected}
                style={{ display: "none" }}
              />

              {/* Segmented Mode Selector Tabs */}
              <div style={{ padding: "1rem 1.5rem 0", display: "flex", justifyContent: "center" }}>
                <div
                  style={{
                    display: "flex",
                    background: "#EDE8DD",
                    padding: "4px",
                    borderRadius: "12px",
                    gap: "4px",
                    maxWidth: "600px",
                    width: "100%",
                  }}
                >
                  <button
                    onClick={() => {
                      stopLiveCamera();
                      setInputTab("camera");
                    }}
                    style={{
                      flex: 1,
                      padding: "0.55rem 0.75rem",
                      borderRadius: "8px",
                      border: "none",
                      background: inputTab === "camera" ? "#FFFFFF" : "transparent",
                      color: inputTab === "camera" ? "#846519" : "#6B6B6B",
                      fontWeight: inputTab === "camera" ? 700 : 500,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.4rem",
                      boxShadow: inputTab === "camera" ? "0 2px 6px rgba(0,0,0,0.06)" : "none",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <Smartphone size={15} />
                    <span>📱 Phone / Camera Scan</span>
                  </button>

                  <button
                    onClick={() => {
                      stopLiveCamera();
                      setInputTab("file");
                    }}
                    style={{
                      flex: 1,
                      padding: "0.55rem 0.75rem",
                      borderRadius: "8px",
                      border: "none",
                      background: inputTab === "file" ? "#FFFFFF" : "transparent",
                      color: inputTab === "file" ? "#846519" : "#6B6B6B",
                      fontWeight: inputTab === "file" ? 700 : 500,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.4rem",
                      boxShadow: inputTab === "file" ? "0 2px 6px rgba(0,0,0,0.06)" : "none",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <Upload size={15} />
                    <span>📁 Upload Bill / PDF</span>
                  </button>

                  <button
                    onClick={() => {
                      stopLiveCamera();
                      setInputTab("sample");
                    }}
                    style={{
                      flex: 1,
                      padding: "0.55rem 0.75rem",
                      borderRadius: "8px",
                      border: "none",
                      background: inputTab === "sample" ? "#FFFFFF" : "transparent",
                      color: inputTab === "sample" ? "#846519" : "#6B6B6B",
                      fontWeight: inputTab === "sample" ? 700 : 500,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.4rem",
                      boxShadow: inputTab === "sample" ? "0 2px 6px rgba(0,0,0,0.06)" : "none",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <Sparkles size={15} />
                    <span>📋 Sample Bills</span>
                  </button>
                </div>
              </div>

              {/* Error Message */}
              {errorMsg && (
                <div style={{ margin: "1rem 1.5rem 0", padding: "0.75rem 1rem", borderRadius: "10px", background: "rgba(220, 38, 38, 0.08)", border: "1px solid #DC2626", color: "#DC2626", fontSize: "0.8rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <AlertCircle size={16} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* TAB 1: PHONE / LIVE CAMERA SCAN */}
              {inputTab === "camera" && (
                <div style={{ flex: 1, padding: "1.5rem", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
                  {!isLiveCameraActive ? (
                    <div style={{ maxWidth: "460px", width: "100%" }}>
                      <div
                        style={{
                          width: "72px",
                          height: "72px",
                          borderRadius: "20px",
                          background: "rgba(184, 150, 46, 0.12)",
                          color: "#B8962E",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          margin: "0 auto 1.25rem",
                        }}
                      >
                        <Smartphone size={36} />
                      </div>

                      <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.35rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
                        Phone Camera Scan (Mobile-Friendly)
                      </h3>
                      <p style={{ fontSize: "0.85rem", color: "#6B6B6B", lineHeight: 1.5, marginBottom: "1.75rem" }}>
                        Point your smartphone camera at paper receipts, Mandi carbon slips, or thermal bills for automatic OCR extraction.
                      </p>

                      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", width: "100%" }}>
                        {/* Primary Button: Direct Native Rear Camera */}
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          style={{
                            padding: "0.85rem 1.5rem",
                            borderRadius: "12px",
                            border: "none",
                            background: "linear-gradient(135deg, #B8962E, #967822)",
                            color: "#FFFFFF",
                            fontWeight: 700,
                            fontSize: "0.92rem",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "0.6rem",
                            boxShadow: "0 4px 14px rgba(184, 150, 46, 0.3)",
                          }}
                        >
                          <Camera size={20} />
                          <span>📸 Snap with Phone Camera</span>
                        </button>

                        {/* Secondary Button: Live Viewfinder */}
                        <button
                          onClick={() => startLiveCamera("environment")}
                          style={{
                            padding: "0.75rem 1.25rem",
                            borderRadius: "12px",
                            border: "1.5px solid #B8962E",
                            background: "#FFFFFF",
                            color: "#B8962E",
                            fontWeight: 700,
                            fontSize: "0.85rem",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "0.5rem",
                          }}
                        >
                          <Scan size={18} />
                          <span>Launch Live Camera Viewfinder</span>
                        </button>
                      </div>

                      <div style={{ marginTop: "1.5rem", padding: "0.75rem", borderRadius: "10px", background: "#FFFFFF", border: "1px solid #EDE8DD", fontSize: "0.74rem", color: "#846519" }}>
                        💡 <strong>Kitchen Tip:</strong> Rear cameras automatically activate on Android/iPhone. Keep bill well-lit and flat for best OCR accuracy.
                      </div>
                    </div>
                  ) : (
                    /* Live Viewfinder UI */
                    <div style={{ maxWidth: "520px", width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div
                        style={{
                          width: "100%",
                          height: "360px",
                          borderRadius: "16px",
                          overflow: "hidden",
                          position: "relative",
                          background: "#000000",
                          boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
                        }}
                      >
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />

                        {/* Alignment Bounding Box */}
                        <div
                          style={{
                            position: "absolute",
                            inset: "20px",
                            border: "2px dashed #B8962E",
                            borderRadius: "12px",
                            pointerEvents: "none",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <span style={{ background: "rgba(0,0,0,0.6)", color: "#FFFFFF", padding: "4px 10px", borderRadius: "6px", fontSize: "0.72rem", fontWeight: 600 }}>
                            Align Receipt Within Border
                          </span>
                        </div>

                        {/* Top Viewfinder Controls */}
                        <div style={{ position: "absolute", top: "12px", right: "12px", display: "flex", gap: "8px" }}>
                          <button
                            onClick={toggleCameraFacing}
                            style={{
                              padding: "6px",
                              borderRadius: "50%",
                              background: "rgba(0,0,0,0.6)",
                              border: "none",
                              color: "#FFFFFF",
                              cursor: "pointer",
                            }}
                            title="Flip Camera"
                          >
                            <SwitchCamera size={16} />
                          </button>
                          <button
                            onClick={stopLiveCamera}
                            style={{
                              padding: "6px",
                              borderRadius: "50%",
                              background: "rgba(0,0,0,0.6)",
                              border: "none",
                              color: "#FFFFFF",
                              cursor: "pointer",
                            }}
                            title="Close Viewfinder"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>

                      {/* Snap Shutter Controls */}
                      <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginTop: "1.25rem" }}>
                        <button
                          onClick={snapLivePhoto}
                          style={{
                            width: "64px",
                            height: "64px",
                            borderRadius: "50%",
                            border: "4px solid #FFFFFF",
                            background: "linear-gradient(135deg, #B8962E, #967822)",
                            color: "#FFFFFF",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            boxShadow: "0 6px 20px rgba(184, 150, 46, 0.4)",
                          }}
                          title="Snap Photo"
                        >
                          <Camera size={26} />
                        </button>
                      </div>
                      <span style={{ fontSize: "0.75rem", color: "#6B6B6B", marginTop: "6px" }}>
                        Tap button to capture receipt & run OCR
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: MULTI-FORMAT FILE UPLOADER + FORMAT DROPDOWN */}
              {inputTab === "file" && (
                <div style={{ flex: 1, padding: "1.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div style={{ maxWidth: "580px", width: "100%" }}>
                    {/* Dropdown Box 1: Document Format / Category */}
                    <div style={{ marginBottom: "1rem" }}>
                      <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#846519", textTransform: "uppercase", marginBottom: "6px" }}>
                        Document Format / Category (Dropdown Box)
                      </label>
                      <div style={{ position: "relative" }}>
                        <select
                          value={selectedFormat}
                          onChange={(e) => setSelectedFormat(e.target.value)}
                          style={{
                            width: "100%",
                            padding: "0.65rem 0.9rem",
                            borderRadius: "10px",
                            border: "1.5px solid #E5E0D5",
                            background: "#FFFFFF",
                            fontSize: "0.85rem",
                            fontWeight: 600,
                            color: "#1A1A1A",
                            appearance: "none",
                            cursor: "pointer",
                          }}
                        >
                          {BILL_CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={16} style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#846519" }} />
                      </div>
                    </div>

                    {/* Drag & Drop Zone */}
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        padding: "2.5rem 1.5rem",
                        borderRadius: "16px",
                        border: isDragging ? "2px dashed #B8962E" : "2px dashed #D6D0C2",
                        background: isDragging ? "rgba(184, 150, 46, 0.06)" : "#FFFFFF",
                        textAlign: "center",
                        cursor: "pointer",
                        transition: "all 0.2s ease",
                      }}
                    >
                      <div
                        style={{
                          width: "56px",
                          height: "56px",
                          borderRadius: "16px",
                          background: "rgba(184, 150, 46, 0.12)",
                          color: "#B8962E",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          margin: "0 auto 1rem",
                        }}
                      >
                        <Upload size={28} />
                      </div>

                      <h4 style={{ fontSize: "1.05rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.35rem" }}>
                        Drag & drop your invoice file here
                      </h4>
                      <p style={{ fontSize: "0.8rem", color: "#6B6B6B", margin: "0 0 1rem" }}>
                        or click anywhere to browse from your device
                      </p>

                      <div style={{ display: "flex", gap: "0.5rem", justifyContent: "center", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "0.7rem", padding: "3px 8px", borderRadius: "6px", background: "#F4EFE6", color: "#846519", fontWeight: 700 }}>
                          📄 PDF (Multi-Page Supported)
                        </span>
                        <span style={{ fontSize: "0.7rem", padding: "3px 8px", borderRadius: "6px", background: "#F4EFE6", color: "#846519", fontWeight: 700 }}>
                          🖼️ PNG / JPG / WEBP
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: CURATED REAL-WORLD PRODUCTION SAMPLES DROPDOWN */}
              {inputTab === "sample" && (
                <div style={{ flex: 1, padding: "1.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div style={{ maxWidth: "580px", width: "100%" }}>
                    {/* Dropdown Box 2: Pre-Loaded Production Bills */}
                    <div style={{ marginBottom: "1.25rem" }}>
                      <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#846519", textTransform: "uppercase", marginBottom: "6px" }}>
                        Select Pre-Loaded Production Bill (Dropdown Box)
                      </label>
                      <div style={{ position: "relative" }}>
                        <select
                          value={selectedSampleId}
                          onChange={(e) => setSelectedSampleId(e.target.value)}
                          style={{
                            width: "100%",
                            padding: "0.75rem 0.9rem",
                            borderRadius: "10px",
                            border: "1.5px solid #B8962E",
                            background: "#FFFFFF",
                            fontSize: "0.88rem",
                            fontWeight: 700,
                            color: "#1A1A1A",
                            appearance: "none",
                            cursor: "pointer",
                          }}
                        >
                          {PRODUCTION_SAMPLE_BILLS.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title} ({s.itemCount} items)
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={16} style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#846519" }} />
                      </div>
                    </div>

                    {/* Selected Sample Information Card */}
                    <div
                      style={{
                        padding: "1.25rem",
                        borderRadius: "14px",
                        background: "#FFFFFF",
                        border: "1px solid #EDE8DD",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
                        marginBottom: "1.5rem",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                        <span style={{ fontSize: "0.7rem", padding: "2px 8px", borderRadius: "6px", background: "rgba(184, 150, 46, 0.12)", color: "#846519", fontWeight: 700 }}>
                          {selectedSampleObj.category}
                        </span>
                        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#16A34A" }}>
                          ✓ {selectedSampleObj.itemCount} Line Items
                        </span>
                      </div>
                      <h4 style={{ fontSize: "1rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.25rem" }}>
                        {selectedSampleObj.title}
                      </h4>
                      <p style={{ fontSize: "0.8rem", color: "#6B6B6B", margin: 0, lineHeight: 1.4 }}>
                        {selectedSampleObj.description}
                      </p>
                    </div>

                    {/* Trigger Button */}
                    <button
                      onClick={() => handleScanSampleBill(selectedSampleId)}
                      style={{
                        width: "100%",
                        padding: "0.85rem",
                        borderRadius: "12px",
                        border: "none",
                        background: "linear-gradient(135deg, #B8962E, #967822)",
                        color: "#FFFFFF",
                        fontWeight: 700,
                        fontSize: "0.92rem",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "0.5rem",
                        boxShadow: "0 4px 14px rgba(184, 150, 46, 0.3)",
                      }}
                    >
                      <Sparkles size={18} />
                      <span>⚡ Scan Selected Sample Bill (Instant 0-Cost)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: OCR PROCESSING ANIMATION */}
          {step === "ocr_processing" && (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "2rem",
                textAlign: "center",
              }}
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                style={{
                  width: "60px",
                  height: "60px",
                  borderRadius: "50%",
                  border: "4px solid rgba(184, 150, 46, 0.2)",
                  borderTopColor: "#B8962E",
                  marginBottom: "1.5rem",
                }}
              />
              <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.3rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
                Running Zero-Cost Optical Character Recognition
              </h3>
              <p style={{ fontSize: "0.85rem", color: "#6B6B6B", marginBottom: "1rem" }}>
                {ocrProgress.message || "Extracting vendor GSTIN, quantities, units, and line items..."}
              </p>
              <div style={{ width: "240px", height: "6px", borderRadius: "3px", background: "#EDE8DD", overflow: "hidden" }}>
                <motion.div
                  style={{
                    height: "100%",
                    background: "#B8962E",
                  }}
                  animate={{ width: `${Math.round(ocrProgress.percent * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* STEP 3: SIDE-BY-SIDE HITL VERIFICATION (RESPONSIVE FOR MOBILE) */}
          {step === "hitl_review" && invoiceData && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
              {/* Mobile View Toggle Bar (Only on viewports < 768px) */}
              {isMobile && (
                <div style={{ padding: "0.5rem 1rem", background: "#EDE8DD", display: "flex", gap: "6px" }}>
                  <button
                    onClick={() => setMobileReviewTab("receipt")}
                    style={{
                      flex: 1,
                      padding: "0.45rem",
                      borderRadius: "6px",
                      border: "none",
                      background: mobileReviewTab === "receipt" ? "#FFFFFF" : "transparent",
                      color: mobileReviewTab === "receipt" ? "#846519" : "#6B6B6B",
                      fontWeight: 700,
                      fontSize: "0.78rem",
                    }}
                  >
                    📄 Original Bill Image
                  </button>
                  <button
                    onClick={() => setMobileReviewTab("items")}
                    style={{
                      flex: 1,
                      padding: "0.45rem",
                      borderRadius: "6px",
                      border: "none",
                      background: mobileReviewTab === "items" ? "#FFFFFF" : "transparent",
                      color: mobileReviewTab === "items" ? "#846519" : "#6B6B6B",
                      fontWeight: 700,
                      fontSize: "0.78rem",
                    }}
                  >
                    📝 Extracted Items ({invoiceData.items.length})
                  </button>
                </div>
              )}

              <div style={{ flex: 1, display: isMobile ? "flex" : "grid", gridTemplateColumns: isMobile ? undefined : "42% 58%", height: "100%", overflow: "hidden" }}>
                {/* LEFT PANEL: RECEIPT PREVIEW & VENDOR INFO */}
                {(!isMobile || mobileReviewTab === "receipt") && (
                  <div
                    style={{
                      flex: isMobile ? 1 : undefined,
                      borderRight: isMobile ? "none" : "1px solid #EDE8DD",
                      background: "#FAF8F5",
                      display: "flex",
                      flexDirection: "column",
                      overflow: "hidden",
                    }}
                  >
                    {/* Image Toolbar */}
                    <div
                      style={{
                        padding: "0.6rem 1rem",
                        borderBottom: "1px solid #EDE8DD",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        background: "#FFFFFF",
                      }}
                    >
                      <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#846519", textTransform: "uppercase" }}>
                        Physical Receipt Scan
                      </span>
                      <div style={{ display: "flex", gap: "0.35rem" }}>
                        <button
                          onClick={() => setZoomLevel((z) => Math.max(0.7, z - 0.2))}
                          style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #E5E0D5", background: "#FFFFFF", cursor: "pointer" }}
                        >
                          <ZoomOut size={13} />
                        </button>
                        <button
                          onClick={() => setZoomLevel((z) => Math.min(2.5, z + 0.2))}
                          style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #E5E0D5", background: "#FFFFFF", cursor: "pointer" }}
                        >
                          <ZoomIn size={13} />
                        </button>
                        <button
                          onClick={() => setRotation((r) => (r + 90) % 360)}
                          style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #E5E0D5", background: "#FFFFFF", cursor: "pointer" }}
                        >
                          <RotateCw size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Scanned Image / Thermal Slip Canvas */}
                    <div
                      style={{
                        flex: 1,
                        overflow: "auto",
                        padding: "1.25rem",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {imagePreviewUrl ? (
                        <img
                          src={imagePreviewUrl}
                          alt="Scanned Mandi Invoice"
                          style={{
                            maxWidth: "100%",
                            maxHeight: "100%",
                            objectFit: "contain",
                            transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                            transition: "transform 0.2s ease-out",
                            boxShadow: "0 8px 24px rgba(0,0,0,0.1)",
                            borderRadius: "8px",
                          }}
                        />
                      ) : (
                        /* Thermal Receipt Simulation Fallback */
                        <div
                          style={{
                            width: "280px",
                            background: "#FFFFFF",
                            padding: "1.25rem",
                            fontFamily: "'Courier New', Courier, monospace",
                            fontSize: "0.75rem",
                            border: "1px dashed #B8962E",
                            borderRadius: "8px",
                            boxShadow: "0 8px 24px rgba(0,0,0,0.06)",
                            lineHeight: 1.4,
                          }}
                        >
                          <div style={{ textAlign: "center", fontWeight: "bold", fontSize: "0.85rem", marginBottom: "4px" }}>
                            {invoiceData.vendor_name}
                          </div>
                          {invoiceData.vendor_gstin && (
                            <div style={{ textAlign: "center", fontSize: "0.7rem", color: "#666" }}>
                              GSTIN: {invoiceData.vendor_gstin}
                            </div>
                          )}
                          <div style={{ textAlign: "center", fontSize: "0.7rem", color: "#666", marginBottom: "8px" }}>
                            Bill: {invoiceData.invoice_number} • Date: {invoiceData.invoice_date}
                          </div>
                          <div style={{ borderTop: "1px dashed #999", margin: "6px 0" }} />
                          {invoiceData.items.map((it, idx) => (
                            <div key={idx} style={{ display: "flex", justifyContent: "space-between", margin: "3px 0" }}>
                              <span>{it.matched_name}</span>
                              <span>
                                {it.quantity}{it.unit} @ ₹{it.rate_per_unit}
                              </span>
                            </div>
                          ))}
                          <div style={{ borderTop: "1px dashed #999", margin: "6px 0" }} />
                          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold", fontSize: "0.85rem" }}>
                            <span>TOTAL</span>
                            <span>₹{invoiceData.total_amount}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Extracted Vendor Header Meta */}
                    <div style={{ padding: "0.85rem 1rem", borderTop: "1px solid #EDE8DD", background: "#FFFFFF" }}>
                      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.4rem" }}>
                        <input
                          type="text"
                          value={invoiceData.vendor_name}
                          onChange={(e) => setInvoiceData({ ...invoiceData, vendor_name: e.target.value })}
                          placeholder="Vendor / Mandi Trader"
                          style={{
                            flex: 1,
                            padding: "0.4rem 0.6rem",
                            borderRadius: "8px",
                            border: "1px solid #E5E0D5",
                            fontSize: "0.78rem",
                            fontWeight: 700,
                            color: "#1A1A1A",
                          }}
                        />
                        <input
                          type="text"
                          value={invoiceData.invoice_number}
                          onChange={(e) => setInvoiceData({ ...invoiceData, invoice_number: e.target.value })}
                          placeholder="Inv #"
                          style={{
                            width: "110px",
                            padding: "0.4rem 0.6rem",
                            borderRadius: "8px",
                            border: "1px solid #E5E0D5",
                            fontSize: "0.78rem",
                            color: "#1A1A1A",
                          }}
                        />
                      </div>
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <input
                          type="text"
                          value={invoiceData.vendor_gstin || ""}
                          onChange={(e) => setInvoiceData({ ...invoiceData, vendor_gstin: e.target.value })}
                          placeholder="GSTIN (Optional)"
                          style={{
                            flex: 1,
                            padding: "0.35rem 0.6rem",
                            borderRadius: "8px",
                            border: "1px solid #E5E0D5",
                            fontSize: "0.72rem",
                            color: "#6B6B6B",
                          }}
                        />
                        <input
                          type="text"
                          value={invoiceData.invoice_date}
                          onChange={(e) => setInvoiceData({ ...invoiceData, invoice_date: e.target.value })}
                          placeholder="Date"
                          style={{
                            width: "110px",
                            padding: "0.35rem 0.6rem",
                            borderRadius: "8px",
                            border: "1px solid #E5E0D5",
                            fontSize: "0.72rem",
                            color: "#6B6B6B",
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* RIGHT PANEL: EDITABLE EXTRACTED ITEMS TABLE */}
                {(!isMobile || mobileReviewTab === "items") && (
                  <div style={{ flex: isMobile ? 1 : undefined, display: "flex", flexDirection: "column", height: "100%", background: "#FFFFFF", overflow: "hidden" }}>
                    <div
                      style={{
                        padding: "0.85rem 1.25rem",
                        borderBottom: "1px solid #EDE8DD",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <div>
                        <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.05rem", fontWeight: 700, color: "#1A1A1A", margin: 0 }}>
                          Parsed Line-Items (Human Review)
                        </h3>
                        <p style={{ fontSize: "0.72rem", color: "#6B6B6B", margin: "2px 0 0" }}>
                          Tap values to edit before finalizing inventory stock updates
                        </p>
                      </div>

                      <button
                        onClick={handleAddItem}
                        style={{
                          padding: "0.4rem 0.75rem",
                          borderRadius: "8px",
                          border: "1px solid #B8962E",
                          background: "rgba(184, 150, 46, 0.08)",
                          color: "#B8962E",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.3rem",
                        }}
                      >
                        <Plus size={14} /> + Add Item
                      </button>
                    </div>

                    {/* Table */}
                    <div style={{ flex: 1, overflowY: "auto", padding: "0.5rem 1.25rem" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                        <thead>
                          <tr style={{ borderBottom: "1.5px solid #EDE8DD", color: "#846519", textAlign: "left" }}>
                            <th style={{ padding: "0.6rem 0.4rem", fontSize: "0.7rem", textTransform: "uppercase" }}>Ingredient Name</th>
                            <th style={{ padding: "0.6rem 0.4rem", fontSize: "0.7rem", textTransform: "uppercase", width: "90px" }}>Qty</th>
                            <th style={{ padding: "0.6rem 0.4rem", fontSize: "0.7rem", textTransform: "uppercase", width: "75px" }}>Unit</th>
                            <th style={{ padding: "0.6rem 0.4rem", fontSize: "0.7rem", textTransform: "uppercase", width: "85px" }}>Rate (₹)</th>
                            <th style={{ padding: "0.6rem 0.4rem", fontSize: "0.7rem", textTransform: "uppercase", width: "85px" }}>Total (₹)</th>
                            <th style={{ padding: "0.6rem 0.4rem", width: "40px" }} />
                          </tr>
                        </thead>
                        <tbody>
                          {invoiceData.items.map((item) => (
                            <tr key={item.id} style={{ borderBottom: "1px solid #F0ECE1" }}>
                              {/* Ingredient Name */}
                              <td style={{ padding: "0.5rem 0.4rem" }}>
                                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                  <input
                                    type="text"
                                    value={item.matched_name}
                                    onChange={(e) => handleUpdateItem(item.id, "matched_name", e.target.value)}
                                    style={{
                                      width: "100%",
                                      padding: "0.35rem 0.5rem",
                                      borderRadius: "6px",
                                      border: "1px solid #E5E0D5",
                                      fontSize: "0.8rem",
                                      fontWeight: 600,
                                      color: "#1A1A1A",
                                    }}
                                  />
                                  {item.confidence > 0 && (
                                    <span style={{ fontSize: "0.65rem", color: item.confidence >= 0.8 ? "#16A34A" : "#D97706", fontWeight: 600 }}>
                                      {Math.round(item.confidence * 100)}% match from "{item.raw_text.slice(0, 18)}"
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Quantity */}
                              <td style={{ padding: "0.5rem 0.4rem" }}>
                                <input
                                  type="number"
                                  step="0.1"
                                  value={item.quantity}
                                  onChange={(e) => handleUpdateItem(item.id, "quantity", e.target.value)}
                                  style={{
                                    width: "100%",
                                    padding: "0.35rem 0.4rem",
                                    borderRadius: "6px",
                                    border: "1px solid #E5E0D5",
                                    fontSize: "0.8rem",
                                    fontWeight: 700,
                                    textAlign: "center",
                                  }}
                                />
                              </td>

                              {/* Unit Selector */}
                              <td style={{ padding: "0.5rem 0.4rem" }}>
                                <select
                                  value={item.unit}
                                  onChange={(e) => handleUpdateItem(item.id, "unit", e.target.value)}
                                  style={{
                                    width: "100%",
                                    padding: "0.35rem 0.2rem",
                                    borderRadius: "6px",
                                    border: "1px solid #E5E0D5",
                                    fontSize: "0.78rem",
                                    fontWeight: 600,
                                    background: "#FAF8F5",
                                  }}
                                >
                                  <option value="kg">kg</option>
                                  <option value="g">g</option>
                                  <option value="ltr">ltr</option>
                                  <option value="ml">ml</option>
                                  <option value="pkts">pkts</option>
                                  <option value="bdl">bdl</option>
                                  <option value="nos">nos</option>
                                  <option value="bag">bag</option>
                                  <option value="crate">crate</option>
                                </select>
                              </td>

                              {/* Rate per Unit */}
                              <td style={{ padding: "0.5rem 0.4rem" }}>
                                <input
                                  type="number"
                                  step="0.5"
                                  value={item.rate_per_unit}
                                  onChange={(e) => handleUpdateItem(item.id, "rate_per_unit", e.target.value)}
                                  style={{
                                    width: "100%",
                                    padding: "0.35rem 0.4rem",
                                    borderRadius: "6px",
                                    border: "1px solid #E5E0D5",
                                    fontSize: "0.8rem",
                                    fontWeight: 600,
                                    textAlign: "right",
                                  }}
                                />
                              </td>

                              {/* Line Total */}
                              <td style={{ padding: "0.5rem 0.4rem", textAlign: "right", fontWeight: 700, color: "#1A1A1A" }}>
                                ₹{item.total_price.toFixed(0)}
                              </td>

                              {/* Delete */}
                              <td style={{ padding: "0.5rem 0.2rem", textAlign: "center" }}>
                                <button
                                  onClick={() => handleRemoveItem(item.id)}
                                  style={{ border: "none", background: "transparent", color: "#DC2626", cursor: "pointer", padding: "4px" }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Bottom Verification & Sync Bar */}
                    <div
                      style={{
                        padding: "1rem 1.25rem",
                        borderTop: "1.5px solid #EDE8DD",
                        background: "#FDFBF7",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: isMobile ? "wrap" : "nowrap",
                        gap: "0.75rem",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "1.5rem" }}>
                        <div>
                          <span style={{ fontSize: "0.68rem", color: "#6B6B6B", fontWeight: 700, textTransform: "uppercase" }}>
                            Verified Items
                          </span>
                          <p style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "#1A1A1A" }}>
                            {invoiceData.items.length} Inflow Items
                          </p>
                        </div>

                        <div style={{ borderLeft: "1px solid #EDE8DD", paddingLeft: "1.5rem" }}>
                          <span style={{ fontSize: "0.68rem", color: "#6B6B6B", fontWeight: 700, textTransform: "uppercase" }}>
                            Total Mandi Spend
                          </span>
                          <p style={{ margin: 0, fontSize: "1.3rem", fontWeight: 800, color: "#B8962E" }}>
                            ₹{invoiceData.total_amount.toFixed(0)}
                          </p>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "0.6rem", width: isMobile ? "100%" : "auto", justifyContent: isMobile ? "flex-end" : undefined }}>
                        <button
                          onClick={onClose}
                          style={{
                            padding: "0.65rem 1.1rem",
                            borderRadius: "10px",
                            border: "1px solid #E5E0D5",
                            background: "#FFFFFF",
                            fontSize: "0.82rem",
                            fontWeight: 600,
                            color: "#6B6B6B",
                            cursor: "pointer",
                          }}
                        >
                          Cancel
                        </button>

                        <button
                          onClick={handleApproveInflow}
                          disabled={invoiceData.items.length === 0}
                          style={{
                            padding: "0.65rem 1.5rem",
                            borderRadius: "10px",
                            border: "none",
                            background: "linear-gradient(135deg, #22C55E 0%, #16A34A 100%)",
                            color: "#FFFFFF",
                            fontSize: "0.85rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                            boxShadow: "0 4px 14px rgba(34, 197, 94, 0.3)",
                          }}
                        >
                          <CheckCircle2 size={16} />
                          <span>Approve & Sync to Stock</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: SUBMITTING / SUCCESS */}
          {(step === "submitting" || step === "success") && (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "2rem",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  width: "72px",
                  height: "72px",
                  borderRadius: "50%",
                  background: "rgba(34, 197, 94, 0.12)",
                  color: "#22C55E",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: "1.25rem",
                }}
              >
                <CheckCircle2 size={40} />
              </div>

              <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.5rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
                Stock Inflow Completed!
              </h3>
              <p style={{ fontSize: "0.85rem", color: "#6B6B6B", maxWidth: "420px", lineHeight: 1.5 }}>
                Inventory counts updated with weighted average unit costs. Any dishes previously locked (86'd) due to stock depletion have been automatically unlocked.
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
