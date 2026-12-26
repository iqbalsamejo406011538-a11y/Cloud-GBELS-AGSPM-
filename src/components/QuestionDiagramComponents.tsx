import React, { useState, useRef } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Crop,
  Trash2,
  ClipboardPaste,
  Sparkles,
  Shapes,
  X,
  Check,
  Wand2
} from 'lucide-react';
import {
  QUICK_DIAGRAM_PRESETS,
  sanitizeDiagramSvg,
  compressDiagramImage,
  cropNormalizedDiagramBox,
  readDiagramFile
} from '../lib/questionDiagram';

export interface QuestionDiagramValue {
  diagramUrl?: string;
  diagramSvg?: string;
  diagramCaption?: string;
  diagramWidthPercent?: number;
}

export interface ScannablePageSource {
  id: string;
  name: string;
  processedDataUrl: string;
  isPdf: boolean;
}

function svgToSafeDataUri(rawSvg: string): string {
  let clean = sanitizeDiagramSvg(rawSvg);
  if (!clean) return '';
  if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(clean)) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
}

interface QuestionDiagramBlockProps {
  diagramUrl?: string;
  diagramSvg?: string;
  diagramCaption?: string;
  diagramWidthPercent?: number;
  variant?: 'bank' | 'picker' | 'paper' | 'paper_compact';
  className?: string;
}

export const QuestionDiagramBlock: React.FC<QuestionDiagramBlockProps> = ({
  diagramUrl,
  diagramSvg,
  diagramCaption,
  diagramWidthPercent,
  variant = 'paper',
  className = ''
}) => {
  const safeSvgSrc = diagramSvg ? svgToSafeDataUri(diagramSvg) : '';
  const imgSrc = safeSvgSrc || (diagramUrl && diagramUrl.trim() ? diagramUrl.trim() : '');

  if (!imgSrc) return null;

  const requestedPct = Math.min(100, Math.max(20, Number(diagramWidthPercent) || 55));

  const wrapperClass =
    variant === 'paper_compact'
      ? 'paper-question-diagram my-1 break-inside-avoid flex flex-col items-start'
      : variant === 'paper'
        ? 'paper-question-diagram my-2 break-inside-avoid flex flex-col items-start'
        : variant === 'picker'
          ? 'my-1.5 flex flex-col items-start'
          : 'my-2 flex flex-col items-start';

  const frameClass =
    variant === 'paper_compact'
      ? 'bg-white border border-slate-300 rounded p-0.5 inline-block max-w-full'
      : variant === 'paper'
        ? 'bg-white border border-slate-400 rounded p-1 inline-block max-w-full'
        : 'bg-white border border-slate-200 rounded-lg p-1.5 inline-block max-w-full shadow-2xs';

  const imgStyle: React.CSSProperties =
    variant === 'picker'
      ? { maxWidth: '240px', maxHeight: '130px', width: 'auto', height: 'auto' }
      : variant === 'bank'
        ? { width: `${Math.min(100, requestedPct)}%`, maxWidth: '380px', maxHeight: '240px', objectFit: 'contain' }
        : variant === 'paper_compact'
          ? { width: `${Math.min(95, requestedPct)}%`, maxWidth: '100%', maxHeight: '145px', objectFit: 'contain' }
          : { width: `${requestedPct}%`, maxWidth: '100%', maxHeight: '290px', objectFit: 'contain' };

  return (
    <div className={`${wrapperClass} ${className}`}>
      <div className={frameClass} style={variant === 'paper' || variant === 'paper_compact' ? { width: `${requestedPct}%`, maxWidth: '100%' } : undefined}>
        <img
          src={imgSrc}
          alt={diagramCaption || 'Question Diagram'}
          className="block mx-auto h-auto object-contain"
          style={
            variant === 'paper' || variant === 'paper_compact'
              ? { width: '100%', maxHeight: variant === 'paper_compact' ? '140px' : '280px', objectFit: 'contain' }
              : imgStyle
          }
        />
      </div>
      {diagramCaption && diagramCaption.trim() !== '' && (
        <p className={`italic text-slate-700 mt-0.5 ${variant === 'paper_compact' ? 'text-[0.85em]' : 'text-[10px]'}`}>
          {diagramCaption.trim()}
        </p>
      )}
    </div>
  );
};

interface ScannedPageDiagramCropModalProps {
  isOpen: boolean;
  scannedPages: ScannablePageSource[];
  initialPageIndex?: number;
  onClose: () => void;
  onApplyCrop: (croppedDataUrl: string) => void;
}

export const ScannedPageDiagramCropModal: React.FC<ScannedPageDiagramCropModalProps> = ({
  isOpen,
  scannedPages,
  initialPageIndex = 0,
  onClose,
  onApplyCrop
}) => {
  const imagePages = scannedPages.filter(p => !p.isPdf && p.processedDataUrl);
  const [selectedPageIdx, setSelectedPageIdx] = useState<number>(
    Math.min(initialPageIndex, Math.max(0, imagePages.length - 1))
  );
  const [cleanWhiteBg, setCleanWhiteBg] = useState<boolean>(true);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  // Selection box in normalized 0..1 coordinates relative to displayed image
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [selBox, setSelBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  if (!isOpen || imagePages.length === 0) return null;

  const activePage = imagePages[selectedPageIdx] || imagePages[0];

  const getNormPoint = (clientX: number, clientY: number) => {
    const imgEl = imgRef.current;
    if (!imgEl) return null;
    const rect = imgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    const pt = getNormPoint(e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragStart(pt);
    setSelBox({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!dragStart) return;
    const pt = getNormPoint(e.clientX, e.clientY);
    if (!pt) return;
    setSelBox({
      x1: Math.min(dragStart.x, pt.x),
      y1: Math.min(dragStart.y, pt.y),
      x2: Math.max(dragStart.x, pt.x),
      y2: Math.max(dragStart.y, pt.y)
    });
  };

  const handlePointerUp = () => {
    setDragStart(null);
  };

  const hasValidBox = selBox && (selBox.x2 - selBox.x1) > 0.02 && (selBox.y2 - selBox.y1) > 0.02;

  const handleConfirmCrop = async () => {
    if (!hasValidBox || !selBox || !activePage) return;
    setIsApplying(true);
    try {
      const box1000 = [
        Math.round(selBox.y1 * 1000),
        Math.round(selBox.x1 * 1000),
        Math.round(selBox.y2 * 1000),
        Math.round(selBox.x2 * 1000)
      ];
      const cropped = await cropNormalizedDiagramBox(activePage.processedDataUrl, box1000, cleanWhiteBg);
      if (cropped) {
        onApplyCrop(cropped);
        setSelBox(null);
        onClose();
      }
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-xs">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Crop size={17} className="text-sky-400" />
            <div>
              <h4 className="font-bold text-sm">Crop Diagram Directly from Scanned Page</h4>
              <p className="text-[11px] text-slate-300">
                Click and drag a box around the Science or Math diagram on the page below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            {imagePages.length > 1 && (
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-700">Page:</span>
                {imagePages.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPageIdx(i);
                      setSelBox(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg font-bold border text-[11px] cursor-pointer ${
                      i === selectedPageIdx
                        ? 'bg-sky-600 text-white border-sky-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Page {i + 1}
                  </button>
                ))}
              </div>
            )}
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer ml-1">
              <input
                type="checkbox"
                checked={cleanWhiteBg}
                onChange={(e) => setCleanWhiteBg(e.target.checked)}
                className="w-3.5 h-3.5 rounded text-sky-600"
              />
              <span>Whiten paper background (clean print look)</span>
            </label>
          </div>

          {selBox && (
            <button
              type="button"
              onClick={() => setSelBox(null)}
              className="text-rose-600 font-bold hover:underline cursor-pointer"
            >
              Reset Selection
            </button>
          )}
        </div>

        <div className="flex-1 overflow-auto bg-slate-900 p-4 flex items-center justify-center">
          <div className="relative inline-block select-none max-w-full">
            <img
              ref={imgRef}
              src={activePage.processedDataUrl}
              alt={activePage.name}
              draggable={false}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="max-h-[62vh] max-w-full w-auto h-auto object-contain cursor-crosshair touch-none rounded shadow-lg bg-white"
            />
            {selBox && (
              <div
                className="pointer-events-none absolute border-2 border-sky-500 bg-sky-400/20 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]"
                style={{
                  left: `${selBox.x1 * 100}%`,
                  top: `${selBox.y1 * 100}%`,
                  width: `${(selBox.x2 - selBox.x1) * 100}%`,
                  height: `${(selBox.y2 - selBox.y1) * 100}%`
                }}
              />
            )}
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-600">
            {hasValidBox ? 'Selection ready — click Apply Cropped Diagram.' : 'Drag across the diagram area on the image.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasValidBox || isApplying}
              onClick={handleConfirmCrop}
              className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Check size={14} />
              <span>{isApplying ? 'Cropping...' : 'Apply Cropped Diagram'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface QuestionDiagramEditorProps {
  diagramUrl?: string;
  diagramSvg?: string;
  diagramCaption?: string;
  diagramWidthPercent?: number;
  onChange: (next: QuestionDiagramValue) => void;
  compact?: boolean;
  scannedPages?: ScannablePageSource[];
}

export const QuestionDiagramEditor: React.FC<QuestionDiagramEditorProps> = ({
  diagramUrl,
  diagramSvg,
  diagramCaption,
  diagramWidthPercent,
  onChange,
  compact = false,
  scannedPages = []
}) => {
  const [showPresets, setShowPresets] = useState(false);
  const [showPasteTarget, setShowPasteTarget] = useState(false);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasDiagram = Boolean(
    (diagramSvg && sanitizeDiagramSvg(diagramSvg)) ||
    (diagramUrl && diagramUrl.trim())
  );
  const scannableImagePages = scannedPages.filter(p => !p.isPdf && p.processedDataUrl);
  const currentWidth = Math.min(100, Math.max(20, Number(diagramWidthPercent) || 55));

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessing(true);
    try {
      const result = await readDiagramFile(file);
      if (result.diagramSvg) {
        onChange({
          diagramSvg: result.diagramSvg,
          diagramUrl: undefined,
          diagramCaption,
          diagramWidthPercent: currentWidth
        });
      } else if (result.diagramUrl) {
        onChange({
          diagramUrl: result.diagramUrl,
          diagramSvg: undefined,
          diagramCaption,
          diagramWidthPercent: currentWidth
        });
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePasteEvent = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) return;
        setIsProcessing(true);
        try {
          const result = await readDiagramFile(file);
          if (result.diagramSvg || result.diagramUrl) {
            onChange({
              diagramUrl: result.diagramUrl,
              diagramSvg: result.diagramSvg,
              diagramCaption,
              diagramWidthPercent: currentWidth
            });
            setShowPasteTarget(false);
          }
        } finally {
          setIsProcessing(false);
        }
        return;
      }
    }
  };

  const handleCleanWhiteBg = async () => {
    if (!diagramUrl) return;
    setIsProcessing(true);
    try {
      const cleaned = await compressDiagramImage(diagramUrl, 1100, true);
      onChange({
        diagramUrl: cleaned,
        diagramSvg: undefined,
        diagramCaption,
        diagramWidthPercent: currentWidth
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSelectPreset = (svg: string, label: string) => {
    onChange({
      diagramUrl: undefined,
      diagramSvg: sanitizeDiagramSvg(svg),
      diagramCaption: diagramCaption || label,
      diagramWidthPercent: diagramWidthPercent || 50
    });
    setShowPresets(false);
  };

  const handleRemoveDiagram = () => {
    onChange({
      diagramUrl: undefined,
      diagramSvg: undefined,
      diagramCaption: undefined,
      diagramWidthPercent: undefined
    });
  };

  return (
    <div className="space-y-1.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.svg"
        onChange={handleFileSelected}
        className="hidden"
      />

      {!hasDiagram ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 font-bold transition-colors cursor-pointer ${
              compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
            }`}
          >
            <ImageIcon size={compact ? 12 : 14} />
            <span>{isProcessing ? 'Loading...' : '+ Attach Diagram Image (شڪل / ڊائگرام)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPasteTarget(v => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold transition-colors cursor-pointer ${
              compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px]'
            }`}
            title="Paste screenshot or cropped figure with Ctrl+V"
          >
            <ClipboardPaste size={compact ? 11 : 13} />
            <span>Paste</span>
          </button>

          {scannableImagePages.length > 0 && (
            <button
              type="button"
              onClick={() => setIsCropModalOpen(true)}
              className={`inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold transition-colors cursor-pointer ${
                compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px]'
              }`}
              title="Crop diagram straight from the scanned page"
            >
              <Crop size={compact ? 11 : 13} />
              <span>Crop from Page</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPresets(v => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold transition-colors cursor-pointer ${
              compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px]'
            }`}
          >
            <Shapes size={compact ? 11 : 13} />
            <span>Math / Science Presets</span>
          </button>
        </div>
      ) : (
        <div className={`border border-sky-200 bg-sky-50/40 rounded-xl ${compact ? 'p-2 space-y-1.5' : 'p-3 space-y-2.5'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sky-950 font-bold text-[11px]">
              <ImageIcon size={13} className="text-sky-600" />
              <span>Question Diagram (Science / Mathematics Figure)</span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2 py-0.5 rounded bg-white hover:bg-sky-100 text-sky-800 border border-sky-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
              >
                <Upload size={11} />
                <span>Replace</span>
              </button>

              {scannableImagePages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsCropModalOpen(true)}
                  className="px-2 py-0.5 rounded bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                >
                  <Crop size={11} />
                  <span>Re-crop</span>
                </button>
              )}

              {diagramUrl && (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleCleanWhiteBg}
                  className="px-2 py-0.5 rounded bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                  title="Remove dark/gray notebook shadows for crisp printing"
                >
                  <Wand2 size={11} />
                  <span>Whiten BG</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleRemoveDiagram}
                className="px-2 py-0.5 rounded bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={11} />
                <span>Remove</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-2">
            <QuestionDiagramBlock
              diagramUrl={diagramUrl}
              diagramSvg={diagramSvg}
              diagramCaption={diagramCaption}
              diagramWidthPercent={currentWidth}
              variant={compact ? 'picker' : 'bank'}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center text-[10px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-slate-700">Paper Size ({currentWidth}%):</span>
              {[35, 55, 75, 100].map(pct => (
                <button
                  key={pct}
                  type="button"
                  onClick={() =>
                    onChange({
                      diagramUrl,
                      diagramSvg,
                      diagramCaption,
                      diagramWidthPercent: pct
                    })
                  }
                  className={`px-1.5 py-0.5 rounded border font-mono font-bold cursor-pointer ${
                    currentWidth === pct
                      ? 'bg-sky-600 text-white border-sky-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {pct}%
                </button>
              ))}
              <input
                type="range"
                min={25}
                max={100}
                step={5}
                value={currentWidth}
                onChange={(e) =>
                  onChange({
                    diagramUrl,
                    diagramSvg,
                    diagramCaption,
                    diagramWidthPercent: Number(e.target.value)
                  })
                }
                className="w-20 accent-sky-600 cursor-pointer"
              />
            </div>

            <input
              type="text"
              value={diagramCaption || ''}
              onChange={(e) =>
                onChange({
                  diagramUrl,
                  diagramSvg,
                  diagramCaption: e.target.value,
                  diagramWidthPercent: currentWidth
                })
              }
              placeholder="Optional figure caption (e.g. Fig. 1: Plant Cell)..."
              className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-[11px] text-slate-800"
            />
          </div>
        </div>
      )}

      {showPasteTarget && (
        <div
          tabIndex={0}
          onPaste={handlePasteEvent}
          className="p-3 border-2 border-dashed border-sky-400 bg-sky-50/60 rounded-xl text-center text-[11px] text-sky-900 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
        >
          <p className="font-bold flex items-center justify-center gap-1.5">
            <ClipboardPaste size={14} className="text-sky-600" />
            <span>Click here and press Ctrl+V (or Cmd+V) to paste any copied diagram image</span>
          </p>
        </div>
      )}

      {showPresets && (
        <div className="p-2.5 bg-white border border-emerald-200 rounded-xl space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-bold text-emerald-900 flex items-center gap-1">
              <Sparkles size={12} className="text-emerald-600" />
              Select a crisp Mathematics or Science vector diagram:
            </span>
            <button
              type="button"
              onClick={() => setShowPresets(false)}
              className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {QUICK_DIAGRAM_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.svg, preset.label)}
                className="p-1.5 border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 rounded-lg text-left transition-colors cursor-pointer flex flex-col gap-1 bg-slate-50/60"
              >
                <div className="h-16 w-full bg-white border border-slate-200 rounded flex items-center justify-center overflow-hidden p-1">
                  <img
                    src={svgToSafeDataUri(preset.svg)}
                    alt={preset.label}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="text-[10px] font-bold text-slate-800 truncate">{preset.label}</div>
                <div className="text-[9px] text-emerald-700 font-semibold">{preset.category}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      <ScannedPageDiagramCropModal
        isOpen={isCropModalOpen}
        scannedPages={scannedPages}
        onClose={() => setIsCropModalOpen(false)}
        onApplyCrop={(croppedUrl) =>
          onChange({
            diagramUrl: croppedUrl,
            diagramSvg: undefined,
            diagramCaption,
            diagramWidthPercent: currentWidth
          })
        }
      />
    </div>
  );
};
