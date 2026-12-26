import React, { useState, useRef, useEffect } from 'react';
import {
  PenTool,
  Stamp,
  Move,
  RotateCcw,
  Sliders,
  Check,
  Sparkles,
  Layers,
  Lock,
  Unlock,
  Plus,
  Trash2,
  X,
  ChevronDown,
  QrCode,
  ScanLine
} from 'lucide-react';
import { InstitutionalSettings, SavedSignatureItem, SavedStampItem } from '../types';
import Barcode from 'react-barcode';
import { QRCodeSVG } from 'qrcode.react';

export interface PlacedSignatureItem {
  instanceId: string;
  sigId: string;
  title: string;
  holderName?: string;
  imageUrl: string;
  x: number; // percentage (0 to 100)
  y: number; // percentage (0 to 100)
  width: number; // px
}

export interface PlacedStampItem {
  instanceId: string;
  stampId: string;
  title: string;
  imageUrl: string;
  x: number; // percentage
  y: number; // percentage
  width: number; // px
}

export interface PlacedQrCodeItem {
  instanceId: string;
  title: string;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
}

export interface PlacedBarcodeItem {
  instanceId: string;
  title: string;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
}

interface DraggableSignatureStampOverlayProps {
  settings: InstitutionalSettings;
  defaultShowSignature?: boolean;
  defaultShowStamp?: boolean;
  defaultSigPos?: { x: number; y: number; width?: number };
  defaultStampPos?: { x: number; y: number; width?: number };
  className?: string;
  onNavigateToStudio?: () => void;
  compactToolbar?: boolean;
}

export const DraggableSignatureStampOverlay: React.FC<DraggableSignatureStampOverlayProps> = ({
  settings,
  defaultShowSignature = false,
  defaultShowStamp = false,
  defaultSigPos,
  defaultStampPos,
  className = '',
  onNavigateToStudio,
  compactToolbar = false
}) => {
  // Available signatures & stamps from settings
  const availableSignatures: SavedSignatureItem[] = React.useMemo(() => {
    if (settings.savedSignatures && settings.savedSignatures.length > 0) {
      return settings.savedSignatures;
    }
    const fallback: SavedSignatureItem[] = [];
    if (settings.signatureUrl) {
      fallback.push({
        id: 'sig-hm-default',
        title: 'Headmaster Signature',
        holderName: settings.headmasterName || 'Headmaster',
        designation: settings.headmasterDesignation || 'Headmaster (BPS-14)',
        category: 'headmaster',
        imageUrl: settings.signatureUrl,
        isDefault: true,
        createdAt: new Date().toISOString()
      });
    }
    if (settings.secondarySignatureUrl) {
      fallback.push({
        id: 'sig-teacher-default',
        title: 'Class Teacher Signature',
        holderName: 'Class Teacher',
        designation: 'PST / JEST / Incharge',
        category: 'teacher',
        imageUrl: settings.secondarySignatureUrl,
        isDefault: false,
        createdAt: new Date().toISOString()
      });
    }
    return fallback;
  }, [settings.savedSignatures, settings.signatureUrl, settings.secondarySignatureUrl, settings.headmasterName, settings.headmasterDesignation]);

  const availableStamps: SavedStampItem[] = React.useMemo(() => {
    if (settings.savedStamps && settings.savedStamps.length > 0) {
      return settings.savedStamps;
    }
    const fallback: SavedStampItem[] = [];
    if (settings.stampUrl) {
      fallback.push({
        id: 'stamp-hm-default',
        title: 'Headmaster Round Stamp',
        category: 'headmaster_stamp',
        imageUrl: settings.stampUrl,
        isDefault: true,
        createdAt: new Date().toISOString()
      });
    }
    return fallback;
  }, [settings.savedStamps, settings.stampUrl]);

  // Placed items on the active document
  const [placedSignatures, setPlacedSignatures] = useState<PlacedSignatureItem[]>(() => {
    if (!defaultShowSignature) return [];
    const defaultSig = availableSignatures.find(s => s.isDefault) || availableSignatures[0];
    if (defaultSig) {
      return [{
        instanceId: `inst-sig-${Date.now()}`,
        sigId: defaultSig.id,
        title: defaultSig.title,
        holderName: defaultSig.holderName,
        imageUrl: defaultSig.imageUrl,
        x: defaultSigPos?.x ?? settings.signaturePosition?.x ?? 70,
        y: defaultSigPos?.y ?? settings.signaturePosition?.y ?? 83,
        width: defaultSigPos?.width ?? settings.signaturePosition?.width ?? 130
      }];
    }
    return [];
  });

  const [placedStamps, setPlacedStamps] = useState<PlacedStampItem[]>(() => {
    if (!defaultShowStamp) return [];
    const defaultSt = availableStamps.find(s => s.isDefault) || availableStamps[0];
    if (defaultSt) {
      return [{
        instanceId: `inst-stamp-${Date.now()}`,
        stampId: defaultSt.id,
        title: defaultSt.title,
        imageUrl: defaultSt.imageUrl,
        x: defaultStampPos?.x ?? settings.stampPosition?.x ?? 12,
        y: defaultStampPos?.y ?? settings.stampPosition?.y ?? 80,
        width: defaultStampPos?.width ?? settings.stampPosition?.width ?? 100
      }];
    }
    return [];
  });

  const [placedQrCodes, setPlacedQrCodes] = useState<PlacedQrCodeItem[]>([]);
  const [placedBarcodes, setPlacedBarcodes] = useState<PlacedBarcodeItem[]>([]);

  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [showControls, setShowControls] = useState<boolean>(false);
  const [showSigMenu, setShowSigMenu] = useState<boolean>(false);
  const [showStampMenu, setShowStampMenu] = useState<boolean>(false);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);

  // Drag tracking
  const [draggingItem, setDraggingItem] = useState<{
    type: 'signature' | 'stamp' | 'qrcode' | 'barcode';
    instanceId: string;
  } | null>(null);

  const dragStartRef = useRef<{
    startMouseX: number;
    startMouseY: number;
    startItemX: number;
    startItemY: number;
  } | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);

  const handleMouseDown = (
    e: React.MouseEvent,
    type: 'signature' | 'stamp' | 'qrcode' | 'barcode',
    instanceId: string,
    curX: number,
    curY: number
  ) => {
    if (isLocked) return;
    e.preventDefault();
    e.stopPropagation();

    setSelectedInstanceId(instanceId);
    dragStartRef.current = {
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startItemX: curX,
      startItemY: curY
    };

    setDraggingItem({ type, instanceId });
  };

  const handleTouchStart = (
    e: React.TouchEvent,
    type: 'signature' | 'stamp' | 'qrcode' | 'barcode',
    instanceId: string,
    curX: number,
    curY: number
  ) => {
    if (isLocked) return;
    e.stopPropagation();
    const touch = e.touches[0];

    setSelectedInstanceId(instanceId);
    dragStartRef.current = {
      startMouseX: touch.clientX,
      startMouseY: touch.clientY,
      startItemX: curX,
      startItemY: curY
    };

    setDraggingItem({ type, instanceId });
  };

  // Global mouse/touch move listener
  useEffect(() => {
    const handleMove = (clientX: number, clientY: number) => {
      if (!draggingItem || !dragStartRef.current) return;
      const parent = overlayRef.current?.parentElement || overlayRef.current;
      if (!parent) return;

      const rect = parent.getBoundingClientRect();
      const deltaX = clientX - dragStartRef.current.startMouseX;
      const deltaY = clientY - dragStartRef.current.startMouseY;

      const deltaXPct = (deltaX / rect.width) * 100;
      const deltaYPct = (deltaY / rect.height) * 100;

      const newX = Math.max(0, Math.min(95, dragStartRef.current.startItemX + deltaXPct));
      const newY = Math.max(0, Math.min(95, dragStartRef.current.startItemY + deltaYPct));
      const roundedX = Math.round(newX * 10) / 10;
      const roundedY = Math.round(newY * 10) / 10;

      if (draggingItem.type === 'signature') {
        setPlacedSignatures(prev =>
          prev.map(item =>
            item.instanceId === draggingItem.instanceId
              ? { ...item, x: roundedX, y: roundedY }
              : item
          )
        );
      } else if (draggingItem.type === 'stamp') {
        setPlacedStamps(prev =>
          prev.map(item =>
            item.instanceId === draggingItem.instanceId
              ? { ...item, x: roundedX, y: roundedY }
              : item
          )
        );
      } else if (draggingItem.type === 'qrcode') {
        setPlacedQrCodes(prev =>
          prev.map(item =>
            item.instanceId === draggingItem.instanceId
              ? { ...item, x: roundedX, y: roundedY }
              : item
          )
        );
      } else if (draggingItem.type === 'barcode') {
        setPlacedBarcodes(prev =>
          prev.map(item =>
            item.instanceId === draggingItem.instanceId
              ? { ...item, x: roundedX, y: roundedY }
              : item
          )
        );
      }
    };

    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onEnd = () => {
      setDraggingItem(null);
      dragStartRef.current = null;
    };

    if (draggingItem) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onEnd);
      window.addEventListener('touchmove', onTouchMove);
      window.addEventListener('touchend', onEnd);
    }

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [draggingItem]);

  // Insert signature
  const handleAddSignature = (sig: SavedSignatureItem) => {
    const defaultX = sig.category === 'teacher' || sig.category === 'clerk' ? 14 : defaultSigPos?.x ?? 70;
    const defaultY = defaultSigPos?.y ?? 83;

    const newItem: PlacedSignatureItem = {
      instanceId: `inst-sig-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      sigId: sig.id,
      title: sig.title,
      holderName: sig.holderName,
      imageUrl: sig.imageUrl,
      x: defaultX,
      y: defaultY,
      width: defaultSigPos?.width ?? 130
    };

    setPlacedSignatures(prev => [...prev, newItem]);
    setSelectedInstanceId(newItem.instanceId);
    setShowSigMenu(false);
  };

  // Insert stamp
  const handleAddStamp = (st: SavedStampItem) => {
    const newItem: PlacedStampItem = {
      instanceId: `inst-stamp-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      stampId: st.id,
      title: st.title,
      imageUrl: st.imageUrl,
      x: defaultStampPos?.x ?? 12,
      y: defaultStampPos?.y ?? 80,
      width: defaultStampPos?.width ?? 100
    };

    setPlacedStamps(prev => [...prev, newItem]);
    setSelectedInstanceId(newItem.instanceId);
    setShowStampMenu(false);
  };

  // Insert QR Code
  const handleAddQrCode = () => {
    const qrData = prompt('Enter Verification URL or Student Data for QR Code:', `GBELS-${settings.semisCode}-VERIFY`);
    if (!qrData) return;

    const newItem: PlacedQrCodeItem = {
      instanceId: `inst-qr-${Date.now()}`,
      title: 'QR Code Seal',
      dataUrl: qrData,
      x: 82,
      y: 75,
      width: 60
    };

    setPlacedQrCodes(prev => [...prev, newItem]);
    setSelectedInstanceId(newItem.instanceId);
  };

  // Insert 1D Barcode
  const handleAddBarcode = () => {
    const barData = prompt('Enter GR / Code for 1D Barcode:', `${settings.semisCode}`);
    if (!barData) return;

    const clean = barData.replace(/[^a-zA-Z0-9]/g, '');

    const newItem: PlacedBarcodeItem = {
      instanceId: `inst-bar-${Date.now()}`,
      title: '1D Barcode',
      dataUrl: clean, // we will use this as value for Barcode
      x: 10,
      y: 82,
      width: 100
    };

    setPlacedBarcodes(prev => [...prev, newItem]);
    setSelectedInstanceId(newItem.instanceId);
  };

  // Remove functions
  const handleRemoveSignature = (instanceId: string) => {
    setPlacedSignatures(prev => prev.filter(item => item.instanceId !== instanceId));
    if (selectedInstanceId === instanceId) setSelectedInstanceId(null);
  };

  const handleRemoveStamp = (instanceId: string) => {
    setPlacedStamps(prev => prev.filter(item => item.instanceId !== instanceId));
    if (selectedInstanceId === instanceId) setSelectedInstanceId(null);
  };

  const handleRemoveQrCode = (instanceId: string) => {
    setPlacedQrCodes(prev => prev.filter(item => item.instanceId !== instanceId));
    if (selectedInstanceId === instanceId) setSelectedInstanceId(null);
  };

  const handleRemoveBarcode = (instanceId: string) => {
    setPlacedBarcodes(prev => prev.filter(item => item.instanceId !== instanceId));
    if (selectedInstanceId === instanceId) setSelectedInstanceId(null);
  };

  // Reset all to defaults
  const handleResetPositions = () => {
    setPlacedSignatures(prev =>
      prev.map((item, idx) => ({
        ...item,
        x: (idx === 0 ? defaultSigPos?.x ?? 70 : 15),
        y: defaultSigPos?.y ?? 83,
        width: defaultSigPos?.width ?? 130
      }))
    );
    setPlacedStamps(prev =>
      prev.map(item => ({
        ...item,
        x: defaultStampPos?.x ?? 12,
        y: defaultStampPos?.y ?? 80,
        width: defaultStampPos?.width ?? 100
      }))
    );
  };

  const hasAnyPlaced =
    placedSignatures.length > 0 ||
    placedStamps.length > 0 ||
    placedQrCodes.length > 0 ||
    placedBarcodes.length > 0;

  return (
    <>
      {/* Top Floating Control Bar on the Document (Hidden in Print) */}
      <div className="no-print absolute top-2 right-2 z-40 flex flex-col items-end gap-1.5 pointer-events-auto">
        <div className="flex items-center gap-1.5 bg-slate-900/90 text-white p-1.5 rounded-xl shadow-lg border border-slate-700 backdrop-blur-xs text-xs">
          {/* Multi-Signature Dropdown Toggle */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowSigMenu(!showSigMenu);
                setShowStampMenu(false);
              }}
              className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                placedSignatures.length > 0
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
              title="Add or manage authorized signatures"
            >
              <PenTool size={13} className={placedSignatures.length > 0 ? "text-blue-200" : "text-slate-400"} />
              <span>
                {placedSignatures.length > 0 ? `Signatures (${placedSignatures.length})` : '+ Signature'}
              </span>
              <ChevronDown size={11} className="opacity-70" />
            </button>

            {/* Signature Picker Menu */}
            {showSigMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-64 bg-slate-900 text-white rounded-xl shadow-2xl border border-slate-700 p-2 space-y-1.5 z-50 animate-in fade-in zoom-in-95">
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                  Select Signature to Insert:
                </div>

                {availableSignatures.length === 0 ? (
                  <div className="p-3 text-center text-[11px] text-slate-400">
                    No signatures saved yet.
                  </div>
                ) : (
                  availableSignatures.map(sig => (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => handleAddSignature(sig)}
                      className="w-full text-left px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-blue-600 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="truncate">
                        <div className="font-bold text-white text-[11.5px] truncate">{sig.title}</div>
                        <div className="text-[10px] text-slate-300 truncate">{sig.holderName}</div>
                      </div>
                      <Plus size={13} className="shrink-0 text-blue-300" />
                    </button>
                  ))
                )}

                {placedSignatures.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlacedSignatures([]);
                      setShowSigMenu(false);
                    }}
                    className="w-full mt-1 py-1 px-2 rounded text-[10.5px] font-bold text-rose-400 hover:bg-rose-950/40 transition-colors text-center cursor-pointer"
                  >
                    Clear All Signatures
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Multi-Stamp Dropdown Toggle */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowStampMenu(!showStampMenu);
                setShowSigMenu(false);
              }}
              className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                placedStamps.length > 0
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
              title="Add or manage official rubber stamps"
            >
              <Stamp size={13} className={placedStamps.length > 0 ? "text-indigo-200" : "text-slate-400"} />
              <span>
                {placedStamps.length > 0 ? `Stamps (${placedStamps.length})` : '+ Stamp'}
              </span>
              <ChevronDown size={11} className="opacity-70" />
            </button>

            {/* Stamp Picker Menu */}
            {showStampMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-60 bg-slate-900 text-white rounded-xl shadow-2xl border border-slate-700 p-2 space-y-1.5 z-50 animate-in fade-in zoom-in-95">
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                  Select Official Stamp to Insert:
                </div>

                {availableStamps.length === 0 ? (
                  <div className="p-3 text-center text-[11px] text-slate-400">
                    No official stamps saved yet.
                  </div>
                ) : (
                  availableStamps.map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleAddStamp(st)}
                      className="w-full text-left px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-indigo-600 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="truncate font-bold text-white text-[11.5px]">{st.title}</span>
                      <Plus size={13} className="shrink-0 text-indigo-300" />
                    </button>
                  ))
                )}

                {placedStamps.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlacedStamps([]);
                      setShowStampMenu(false);
                    }}
                    className="w-full mt-1 py-1 px-2 rounded text-[10.5px] font-bold text-rose-400 hover:bg-rose-950/40 transition-colors text-center cursor-pointer"
                  >
                    Clear All Stamps
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Quick Add QR Code Button */}
          <button
            type="button"
            onClick={handleAddQrCode}
            className="px-2 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
            title="Add Draggable QR Code Seal"
          >
            <QrCode size={13} />
            <span>+ QR</span>
          </button>

          {/* Quick Add Barcode Button */}
          <button
            type="button"
            onClick={handleAddBarcode}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1 shadow-xs transition-colors cursor-pointer border border-slate-700"
            title="Add Draggable 1D Barcode"
          >
            <ScanLine size={13} />
            <span>+ Barcode</span>
          </button>

          {/* Quick Lock/Unlock Button */}
          {hasAnyPlaced && (
            <>
              <button
                type="button"
                onClick={() => setIsLocked(!isLocked)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isLocked ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
                title={isLocked ? "Positions Locked (Click to Unlock & Drag)" : "Unlocked: Drag & position freely"}
              >
                {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
              </button>

              <button
                type="button"
                onClick={() => setShowControls(!showControls)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  showControls ? 'bg-slate-700 text-amber-300' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
                title="Sliders & Size Adjustments"
              >
                <Sliders size={13} />
              </button>
            </>
          )}
        </div>

        {/* Detailed Controls Popover */}
        {showControls && hasAnyPlaced && (
          <div className="bg-slate-900/95 text-white p-3 rounded-xl shadow-2xl border border-slate-700 backdrop-blur-md text-xs space-y-3 w-68 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between font-bold text-[11px] text-slate-300 pb-1 border-b border-slate-800">
              <span className="flex items-center gap-1">
                <Sparkles size={13} className="text-amber-400" /> Size & Real Ink Alignment
              </span>
              <button
                onClick={handleResetPositions}
                className="text-[10px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 cursor-pointer"
              >
                <RotateCcw size={10} /> Reset
              </button>
            </div>

            {/* Individual Signature Sliders */}
            {placedSignatures.map(sigItem => (
              <div key={sigItem.instanceId} className="space-y-1 bg-slate-800/60 p-2 rounded-lg">
                <div className="flex justify-between text-[10px] text-slate-300 font-semibold">
                  <span className="truncate">{sigItem.title}:</span>
                  <span className="font-mono text-blue-300">{sigItem.width}px</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={240}
                  value={sigItem.width}
                  onChange={(e) => {
                    const newW = Number(e.target.value);
                    setPlacedSignatures(prev =>
                      prev.map(s => (s.instanceId === sigItem.instanceId ? { ...s, width: newW } : s))
                    );
                  }}
                  className="w-full accent-blue-500 h-1.5 bg-slate-700 rounded-lg cursor-pointer"
                />
              </div>
            ))}

            {/* Individual Stamp Sliders */}
            {placedStamps.map(stampItem => (
              <div key={stampItem.instanceId} className="space-y-1 bg-slate-800/60 p-2 rounded-lg">
                <div className="flex justify-between text-[10px] text-slate-300 font-semibold">
                  <span className="truncate">{stampItem.title}:</span>
                  <span className="font-mono text-indigo-300">{stampItem.width}px</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={200}
                  value={stampItem.width}
                  onChange={(e) => {
                    const newW = Number(e.target.value);
                    setPlacedStamps(prev =>
                      prev.map(s => (s.instanceId === stampItem.instanceId ? { ...s, width: newW } : s))
                    );
                  }}
                  className="w-full accent-indigo-500 h-1.5 bg-slate-700 rounded-lg cursor-pointer"
                />
              </div>
            ))}

            <p className="text-[9.5px] text-slate-400 leading-tight italic">
              💡 Drag elements with mouse or touch. Backgrounds are 100% transparent and blend like authentic ink.
            </p>
          </div>
        )}
      </div>

      {/* Actual Draggable Document Overlay (Zero Background Box / Zero Frame) */}
      <div ref={overlayRef} className="absolute inset-0 pointer-events-none z-30 draggable-overlay-container">
        {/* Render Each Placed Signature */}
        {placedSignatures.map(sig => (
          <div
            key={sig.instanceId}
            onMouseDown={(e) => handleMouseDown(e, 'signature', sig.instanceId, sig.x, sig.y)}
            onTouchStart={(e) => handleTouchStart(e, 'signature', sig.instanceId, sig.x, sig.y)}
            style={{
              position: 'absolute',
              left: `${sig.x}%`,
              top: `${sig.y}%`,
              width: `${sig.width}px`,
              pointerEvents: isLocked ? 'none' : 'auto',
              cursor: isLocked ? 'default' : 'move',
              zIndex: 35
            }}
            className={`group select-none relative draggable-overlay-item ${
              isLocked
                ? ''
                : 'border border-dashed border-blue-400/60 hover:border-blue-600 print:border-none p-0.5 rounded transition-all'
            }`}
            title="Drag to reposition signature anywhere on page"
          >
            {/* Header Badge during editing */}
            {!isLocked && (
              <div className="no-print absolute -top-4.5 left-0 bg-blue-700 text-white text-[8px] font-bold px-1.5 py-0.2 rounded-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 whitespace-nowrap shadow-xs z-50">
                <Move size={8} /> {sig.title}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveSignature(sig.instanceId);
                  }}
                  className="ml-1 hover:text-rose-300 cursor-pointer"
                >
                  <X size={8} />
                </button>
              </div>
            )}

            {/* Pure Ink Image (100% Transparent PNG, No Frame) */}
            <img
              src={sig.imageUrl}
              alt={sig.title}
              className="w-full h-auto object-contain pointer-events-none block"
              style={{
                filter: 'contrast(1.2) brightness(0.95)',
                maxWidth: 'none'
              }}
            />
          </div>
        ))}

        {/* Render Each Placed Stamp */}
        {placedStamps.map(st => (
          <div
            key={st.instanceId}
            onMouseDown={(e) => handleMouseDown(e, 'stamp', st.instanceId, st.x, st.y)}
            onTouchStart={(e) => handleTouchStart(e, 'stamp', st.instanceId, st.x, st.y)}
            style={{
              position: 'absolute',
              left: `${st.x}%`,
              top: `${st.y}%`,
              width: `${st.width}px`,
              height: `${st.width}px`,
              pointerEvents: isLocked ? 'none' : 'auto',
              cursor: isLocked ? 'default' : 'move',
              zIndex: 34
            }}
            className={`group select-none relative draggable-overlay-item ${
              isLocked
                ? ''
                : 'border border-dashed border-indigo-400/60 hover:border-indigo-600 print:border-none p-0.5 rounded-full transition-all'
            }`}
            title="Drag to reposition official seal anywhere on page"
          >
            {/* Header Badge during editing */}
            {!isLocked && (
              <div className="no-print absolute -top-4.5 left-0 bg-indigo-700 text-white text-[8px] font-bold px-1.5 py-0.2 rounded-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 whitespace-nowrap shadow-xs z-50">
                <Move size={8} /> {st.title}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveStamp(st.instanceId);
                  }}
                  className="ml-1 hover:text-rose-300 cursor-pointer"
                >
                  <X size={8} />
                </button>
              </div>
            )}

            {/* Pure Ink Stamp Image */}
            <img
              src={st.imageUrl}
              alt={st.title}
              className="w-full h-full object-contain pointer-events-none rounded-full block"
              style={{
                filter: 'contrast(1.2) brightness(0.95)'
              }}
            />
          </div>
        ))}

        {/* Render Each Placed QR Code */}
        {placedQrCodes.map(qr => (
          <div
            key={qr.instanceId}
            onMouseDown={(e) => handleMouseDown(e, 'qrcode', qr.instanceId, qr.x, qr.y)}
            onTouchStart={(e) => handleTouchStart(e, 'qrcode', qr.instanceId, qr.x, qr.y)}
            style={{
              position: 'absolute',
              left: `${qr.x}%`,
              top: `${qr.y}%`,
              width: `${qr.width}px`,
              height: `${qr.width}px`,
              pointerEvents: isLocked ? 'none' : 'auto',
              cursor: isLocked ? 'default' : 'move',
              zIndex: 36
            }}
            className={`group select-none relative bg-white p-0.5 rounded shadow-xs draggable-overlay-item ${
              isLocked
                ? ''
                : 'border border-dashed border-emerald-500 hover:border-emerald-700 print:border-none'
            }`}
            title="Drag QR code to position"
          >
            {!isLocked && (
              <div className="no-print absolute -top-4.5 left-0 bg-emerald-700 text-white text-[8px] font-bold px-1.5 py-0.2 rounded-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 whitespace-nowrap shadow-xs z-50">
                <Move size={8} /> QR Code
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveQrCode(qr.instanceId);
                  }}
                  className="ml-1 hover:text-rose-300 cursor-pointer"
                >
                  <X size={8} />
                </button>
              </div>
            )}

            <div className="w-full h-full pointer-events-none block flex items-center justify-center">
              <QRCodeSVG value={qr.dataUrl} className="w-full h-full" />
            </div>
          </div>
        ))}

        {/* Render Each Placed Barcode */}
        {placedBarcodes.map(bar => (
          <div
            key={bar.instanceId}
            onMouseDown={(e) => handleMouseDown(e, 'barcode', bar.instanceId, bar.x, bar.y)}
            onTouchStart={(e) => handleTouchStart(e, 'barcode', bar.instanceId, bar.x, bar.y)}
            style={{
              position: 'absolute',
              left: `${bar.x}%`,
              top: `${bar.y}%`,
              width: `${bar.width}px`,
              pointerEvents: isLocked ? 'none' : 'auto',
              cursor: isLocked ? 'default' : 'move',
              zIndex: 36
            }}
            className={`group select-none relative bg-white p-0.5 rounded shadow-xs draggable-overlay-item ${
              isLocked
                ? ''
                : 'border border-dashed border-amber-500 hover:border-amber-700 print:border-none'
            }`}
            title="Drag 1D Barcode to position"
          >
            {!isLocked && (
              <div className="no-print absolute -top-4.5 left-0 bg-amber-700 text-white text-[8px] font-bold px-1.5 py-0.2 rounded-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 whitespace-nowrap shadow-xs z-50">
                <Move size={8} /> Barcode
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveBarcode(bar.instanceId);
                  }}
                  className="ml-1 hover:text-rose-300 cursor-pointer"
                >
                  <X size={8} />
                </button>
              </div>
            )}

            <div className="flex items-center justify-center overflow-hidden w-full h-auto pointer-events-none block">
              <Barcode 
                value={bar.dataUrl}
                width={1}
                height={20}
                fontSize={8}
                margin={0}
                displayValue={true}
                background="#ffffff"
              />
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
