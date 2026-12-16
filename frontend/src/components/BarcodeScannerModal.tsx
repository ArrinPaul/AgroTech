import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { Camera, Search, X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { useOrganization } from "../contexts/OrganizationContext";
import Modal from "./Modal";
import { Button } from "./ui";

export type BarcodeLookupResult = NonNullable<
  ReturnType<typeof useQuery<typeof api.barcodes.lookupByBarcode>>
>;

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect?: (result: BarcodeLookupResult) => void;
  title?: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
}

export default function BarcodeScannerModal({
  open,
  onClose,
  onSelect,
  title = "Scan Barcode / QR Code",
}: BarcodeScannerModalProps) {
  const { t } = useTranslation();
  const { currentOrgId } = useOrganization();
  const [code, setCode] = useState("");
  const [submittedCode, setSubmittedCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const result = useQuery(
    api.barcodes.lookupByBarcode,
    open && currentOrgId && submittedCode.trim()
      ? { organizationId: currentOrgId, code: submittedCode.trim() }
      : "skip"
  );

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  function handleClose() {
    stopCamera();
    setCameraError(null);
    onClose();
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!cameraActive) return;
    const Detector = (window as unknown as { BarcodeDetector?: new () => BarcodeDetectorLike }).BarcodeDetector;
    if (!Detector) return;
    const detector = new Detector();
    let cancelled = false;
    const interval = window.setInterval(async () => {
      if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
      try {
        const codes = await detector.detect(videoRef.current);
        if (codes.length > 0 && codes[0].rawValue) {
          const val = codes[0].rawValue.trim();
          setCode(val);
          setSubmittedCode(val);
          stopCamera();
        }
      } catch {
        /* ignore frame errors */
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [cameraActive]);

  async function startCamera() {
    setCameraError(null);
    const Detector = (window as unknown as { BarcodeDetector?: new () => BarcodeDetectorLike }).BarcodeDetector;
    if (!Detector) {
      setCameraError("Camera barcode detection is not supported in this browser. Enter or scan code below.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is unavailable in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      setCameraError("Could not access camera. Enter or scan code manually below.");
    }
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setSubmittedCode(code.trim());
  }

  return (
    <Modal open={open} onClose={handleClose} title={title}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-[var(--text-muted)]">
            {t("scanner.intro")}
          </p>
          {!cameraActive ? (
            <Button type="button" variant="secondary" onClick={startCamera}>
              <Camera size={14} aria-hidden="true" /> {t("scanner.camera")}
            </Button>
          ) : (
            <Button type="button" variant="secondary" onClick={stopCamera}>
              <X size={14} aria-hidden="true" /> {t("scanner.stop")}
            </Button>
          )}
        </div>

        {cameraActive && (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-56 rounded-lg object-cover border border-[var(--border)] bg-black"
          />
        )}

        {cameraError && (
          <p className="text-xs text-amber-600 dark:text-amber-400">{cameraError}</p>
        )}

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("scanner.placeholder")}
            className="input flex-1 font-mono text-sm"
            aria-label={t("scanner.inputLabel")}
          />
          <Button type="submit" variant="primary">
            <Search size={14} aria-hidden="true" /> {t("scanner.lookup")}
          </Button>
        </form>

        {submittedCode && result === null && (
          <div className="p-3 rounded-lg border border-[var(--border)] text-xs text-[var(--text-muted)]">
            No matching item, resource, or lot found for <span className="font-mono">{submittedCode}</span>.
          </div>
        )}

        {result && (
          <div className="p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-hover)] flex items-center justify-between gap-3">
            <div className="text-xs space-y-0.5">
              <p className="font-semibold text-[var(--text-primary)]">
                {result.kind === "item"
                  ? result.item.name
                  : result.kind === "resource"
                    ? result.resource.name
                    : `${result.item?.name ?? "Item"} (${result.lot.lotNumber})`}
              </p>
              <p className="text-[var(--text-muted)] uppercase tracking-wider">
                {result.kind}
                {result.kind === "item" && ` • ${result.item.quantity} ${result.item.unit ?? "units"}`}
                {result.kind === "resource" && ` • ${result.resource.stockQuantity} ${result.resource.unit ?? "units"}`}
                {result.kind === "lot" && ` • ${result.lot.status}`}
              </p>
            </div>
            {onSelect && (
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  onSelect(result);
                  onClose();
                }}
              >
                {t("common.open")}
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
