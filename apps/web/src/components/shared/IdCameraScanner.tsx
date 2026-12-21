import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Camera, ImagePlus, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { parseIdScanText, type IdScanResult } from '@/lib/id-scan-parse';

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

async function detectBarcodes(source: ImageBitmapSource) {
  const Detector = (window as Window & { BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike })
    .BarcodeDetector;
  if (!Detector) return [] as string[];
  try {
    const detector = new Detector({
      formats: ['qr_code', 'pdf417', 'code_128', 'code_39', 'data_matrix', 'aztec'],
    });
    const codes = await detector.detect(source);
    return codes.map((code) => code.rawValue ?? '').filter(Boolean);
  } catch {
    return [];
  }
}

async function ocrImage(source: Blob | HTMLCanvasElement) {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const result = await worker.recognize(source);
    return result.data.text ?? '';
  } finally {
    await worker.terminate();
  }
}

async function readIdFromImage(source: Blob | HTMLCanvasElement): Promise<IdScanResult> {
  const bitmap = source instanceof Blob ? await createImageBitmap(source) : source;
  const barcodes = await detectBarcodes(bitmap);
  const ocr = await ocrImage(source);
  return parseIdScanText([...barcodes, ocr].filter(Boolean).join('\n'));
}

export function IdCameraScanner({
  onResult,
  disabled,
  label,
}: {
  onResult: (result: IdScanResult) => void;
  disabled?: boolean;
  label?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<IdScanResult | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    let cancelled = false;
    setError(null);
    setPreview(null);
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setError(t('mobile.scanCameraDenied'));
      }
    })();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, t]);

  const processSource = async (source: Blob | HTMLCanvasElement) => {
    setBusy(true);
    setError(null);
    try {
      const result = await readIdFromImage(source);
      if (!result.idNumber && !result.fullName && !result.phone) {
        setError(t('mobile.scanFailed'));
        setPreview(result);
        return;
      }
      setPreview(result);
    } catch {
      setError(t('mobile.scanFailed'));
    } finally {
      setBusy(false);
    }
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      fileRef.current?.click();
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    await processSource(canvas);
  };

  const apply = () => {
    if (!preview) return;
    onResult(preview);
    setOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        className="h-10 shrink-0 gap-2"
        onClick={() => setOpen(true)}
      >
        <Camera className="h-4 w-4" />
        {label ?? t('mobile.scanId')}
      </Button>

      {open
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex flex-col bg-black text-white">
              <div className="flex items-center justify-between px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
                <div>
                  <p className="text-sm font-semibold">{t('mobile.scanId')}</p>
                  <p className="text-xs text-white/70">{t('mobile.scanIdHint')}</p>
                </div>
                <button
                  type="button"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
                  onClick={() => setOpen(false)}
                  aria-label={t('common.close')}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="relative min-h-0 flex-1 bg-black">
                <video ref={videoRef} className="h-full w-full object-cover" playsInline muted />
                <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-[#F5B041]/80" />
              </div>

              {error ? <p className="px-4 py-2 text-sm text-amber-300">{error}</p> : null}

              {preview ? (
                <div className="space-y-1 border-t border-white/10 px-4 py-3 text-sm">
                  <p>
                    {t('vezne.idNumber')}: <span className="font-mono">{preview.idNumber || '—'}</span>
                  </p>
                  {preview.fullName ? (
                    <p>
                      {t('common.fullName')}: {preview.fullName}
                    </p>
                  ) : null}
                  {preview.phone ? (
                    <p>
                      {t('common.phone')}: {preview.phone}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void processSource(file);
                    event.target.value = '';
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 border-white/20 bg-white/10 text-white hover:bg-white/20"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                >
                  <ImagePlus className="mr-2 h-4 w-4" />
                  {t('mobile.scanFromGallery')}
                </Button>
                {preview && (preview.idNumber || preview.fullName || preview.phone) ? (
                  <Button type="button" className="h-10 bg-[#F5B041] text-[#0B1120] hover:bg-[#e0a038]" onClick={apply}>
                    {t('mobile.scanUse')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="h-10 bg-[#F5B041] text-[#0B1120] hover:bg-[#e0a038]"
                    onClick={() => void capture()}
                    disabled={busy}
                  >
                    {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
                    {busy ? t('mobile.scanProcessing') : t('mobile.scanCapture')}
                  </Button>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
