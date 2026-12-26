import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Sparkles,
  X,
  Send,
  Bot,
  User,
  MinusCircle,
  Maximize2,
  Minimize2,
  Paperclip,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Download,
  Wand2,
  Loader2,
  CheckCircle2,
  Expand,
  Shrink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  buildLiveSchoolContext,
  downloadBase64File,
  fileToBase64Attachment,
  LiveSchoolContextInput
} from '../lib/aiSchoolContext';

interface AttachedFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64Data: string;
  previewUrl?: string;
}

interface FilledDownloadArtifact {
  fileName: string;
  mimeType: string;
  base64Data: string;
  appliedCount: number;
  notes?: string;
  appliedSummary?: Array<{
    sheetName?: string;
    cellAddress?: string;
    slotId?: string;
    value?: string | number;
    newText?: string;
  }>;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  attachments?: Array<{ name: string; previewUrl?: string; mimeType: string }>;
  filledArtifact?: FilledDownloadArtifact;
}

interface GeneralAIAssistantProps {
  schoolData?: LiveSchoolContextInput;
}

export const GeneralAIAssistant: React.FC<GeneralAIAssistantProps> = ({ schoolData }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachedFile[]>([]);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content:
        'Assalam-o-Alaikum! I am your GBELS AGSPM Smart AI Assistant.\n\nAttach any Picture, PDF, Word (.docx), or Excel (.xlsx) proforma from DEO / TEO / Director — I can read it, answer using exact live school records, AND auto-fill Excel/Word templates without changing original formatting.'
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [isFillingTemplate, setIsFillingTemplate] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const schoolContext = useMemo(() => {
    if (!schoolData) return undefined;
    return buildLiveSchoolContext(schoolData);
  }, [schoolData]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, isFillingTemplate]);

  const fillableTemplateAttachment = useMemo(
    () =>
      attachments.find(a => {
        const lower = a.name.toLowerCase();
        return lower.endsWith('.xlsx') || lower.endsWith('.docx');
      }) || null,
    [attachments]
  );

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const converted = await Promise.all(files.slice(0, 4).map(fileToBase64Attachment));
      setAttachments(prev => [
        ...prev,
        ...converted.map(c => ({
          ...c,
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        }))
      ]);
    } catch (err: any) {
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: `Unable to read attached file: ${err?.message || 'Unknown error'}` }
      ]);
    } finally {
      e.target.value = '';
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if ((!promptText && attachments.length === 0) || isLoading || isFillingTemplate) return;

    const currentAttachments = [...attachments];
    const userMessage: Message = {
      role: 'user',
      content: promptText || `Analyze attached file(s): ${currentAttachments.map(a => a.name).join(', ')}`,
      attachments: currentAttachments.map(a => ({
        name: a.name,
        previewUrl: a.previewUrl,
        mimeType: a.mimeType
      }))
    };

    const nextHistory = messages.slice(-8).map(m => ({ role: m.role, content: m.content }));
    setMessages(prev => [...prev, userMessage]);
    if (!overridePrompt) setInput('');
    setAttachments([]);
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          history: nextHistory,
          attachments: currentAttachments.map(a => ({
            name: a.name,
            mimeType: a.mimeType,
            base64Data: a.base64Data
          })),
          schoolContext
        })
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || `Server responded with ${response.status}`);
      }
      if (data?.text) {
        setMessages(prev => [...prev, { role: 'assistant', content: data.text }]);
      } else {
        setMessages(prev => [
          ...prev,
          { role: 'assistant', content: 'AI returned an empty response. Please try again with more detail.' }
        ]);
      }
    } catch (error: any) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `Request failed: ${error?.message || 'Could not reach AI assistant server.'}`
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAutoFillTemplate = async () => {
    const target = fillableTemplateAttachment;
    if (!target || isFillingTemplate || isLoading) return;

    const instruction = input.trim();
    const userMessage: Message = {
      role: 'user',
      content:
        instruction ||
        `Auto-fill "${target.name}" with exact school data while keeping the original template layout unchanged.`,
      attachments: [{ name: target.name, mimeType: target.mimeType }]
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setAttachments(prev => prev.filter(a => a.id !== target.id));
    setIsFillingTemplate(true);

    try {
      const res = await fetch('/api/ai-fill-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: target.name,
          mimeType: target.mimeType,
          base64Data: target.base64Data,
          userPrompt: instruction,
          schoolContext
        })
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.filledBase64) {
        throw new Error(data?.error || `Failed to fill template (${res.status})`);
      }

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content:
            data.notes ||
            `Successfully filled ${data.appliedCount} cell(s)/field(s) in "${target.name}" using live school data without changing any formatting or layout.`,
          filledArtifact: {
            fileName: data.fileName,
            mimeType: data.mimeType,
            base64Data: data.filledBase64,
            appliedCount: data.appliedCount || 0,
            notes: data.notes,
            appliedSummary: data.appliedSummary
          }
        }
      ]);
    } catch (error: any) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `Template Auto-Fill failed: ${error?.message || 'Unknown error'}`
        }
      ]);
    } finally {
      setIsFillingTemplate(false);
    }
  };

  const renderAttachmentIcon = (name: string, mime: string) => {
    const lower = name.toLowerCase();
    if (mime.startsWith('image/')) return <ImageIcon size={13} className="text-blue-600 shrink-0" />;
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
      return <FileSpreadsheet size={13} className="text-emerald-600 shrink-0" />;
    }
    return <FileText size={13} className="text-purple-600 shrink-0" />;
  };

  return (
    <div className="fixed bottom-5 right-5 z-[9999] no-print flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              height: isMinimized ? '48px' : isExpanded ? 'min(82vh, 720px)' : 'min(76vh, 560px)',
              width: isMinimized ? '320px' : isExpanded ? 'min(94vw, 760px)' : 'min(92vw, 410px)'
            }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col mb-3"
          >
            {/* Header */}
            <div className="bg-slate-900 p-3 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="bg-purple-600 p-1.5 rounded-lg shrink-0">
                  <Sparkles size={15} />
                </div>
                <div className="min-w-0">
                  <span className="font-bold text-xs sm:text-sm block truncate">
                    School AI &amp; Template Assistant
                  </span>
                  {!isMinimized && (
                    <span className="text-[10px] text-emerald-300 block truncate">
                      {schoolContext
                        ? `Live: ${schoolContext.studentSummary.totalActive} Students · ${schoolContext.teacherSummary.activeStaff} Staff · Pictures/PDF/Word/Excel`
                        : 'Pictures, PDF, Word (.docx) & Excel (.xlsx)'}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!isMinimized && (
                  <button
                    type="button"
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="p-1.5 hover:bg-white/10 rounded-md transition-colors cursor-pointer"
                    title={isExpanded ? 'Compact size' : 'Expand window'}
                  >
                    {isExpanded ? <Shrink size={14} /> : <Expand size={14} />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMinimized(!isMinimized)}
                  className="p-1.5 hover:bg-white/10 rounded-md transition-colors cursor-pointer"
                  title={isMinimized ? 'Restore' : 'Minimize'}
                >
                  {isMinimized ? <Maximize2 size={14} /> : <MinusCircle size={14} />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 hover:bg-white/10 rounded-md transition-colors cursor-pointer"
                  title="Close"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {!isMinimized && (
              <>
                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 bg-slate-50">
                  {messages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] flex gap-2 ${
                          msg.role === 'user' ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <div
                          className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${
                            msg.role === 'user'
                              ? 'bg-blue-100 text-blue-600'
                              : 'bg-purple-100 text-purple-600'
                          }`}
                        >
                          {msg.role === 'user' ? <User size={14} /> : <Bot size={14} />}
                        </div>
                        <div className="space-y-2 min-w-0">
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 justify-end">
                              {msg.attachments.map((att, aIdx) => (
                                <div
                                  key={aIdx}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-200/80 text-slate-800 text-[11px] font-semibold"
                                >
                                  {att.previewUrl ? (
                                    <img
                                      src={att.previewUrl}
                                      alt={att.name}
                                      className="w-5 h-5 rounded object-cover"
                                    />
                                  ) : (
                                    renderAttachmentIcon(att.name, att.mimeType)
                                  )}
                                  <span className="truncate max-w-[160px]">{att.name}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          <div
                            className={`p-3 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words ${
                              msg.role === 'user'
                                ? 'bg-blue-600 text-white rounded-tr-none'
                                : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-xs'
                            }`}
                          >
                            {msg.content}
                          </div>

                          {msg.filledArtifact && (
                            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-bold text-emerald-900 min-w-0">
                                  <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                                  <span className="truncate">{msg.filledArtifact.fileName}</span>
                                </div>
                                <span className="text-[11px] font-mono font-bold text-emerald-800 shrink-0">
                                  {msg.filledArtifact.appliedCount} filled
                                </span>
                              </div>

                              {msg.filledArtifact.appliedSummary &&
                                msg.filledArtifact.appliedSummary.length > 0 && (
                                  <div className="max-h-28 overflow-y-auto bg-white border border-emerald-100 rounded-lg p-2 space-y-1 text-[11px] font-mono text-slate-700">
                                    {msg.filledArtifact.appliedSummary.slice(0, 12).map((s, sIdx) => (
                                      <div key={sIdx} className="truncate">
                                        {s.cellAddress
                                          ? `${s.sheetName}!${s.cellAddress} → ${s.value}`
                                          : `${s.slotId} → ${s.newText}`}
                                      </div>
                                    ))}
                                  </div>
                                )}

                              <button
                                type="button"
                                onClick={() =>
                                  downloadBase64File(
                                    msg.filledArtifact!.base64Data,
                                    msg.filledArtifact!.fileName,
                                    msg.filledArtifact!.mimeType
                                  )
                                }
                                className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Download size={14} />
                                Download Filled Original Template
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                  {(isLoading || isFillingTemplate) && (
                    <div className="flex justify-start">
                      <div className="max-w-[85%] flex gap-2">
                        <div className="shrink-0 w-7 h-7 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center">
                          <Bot size={14} />
                        </div>
                        <div className="px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 rounded-tl-none shadow-xs flex items-center gap-2 text-xs text-slate-600">
                          <Loader2 size={14} className="animate-spin text-purple-600" />
                          <span>
                            {isFillingTemplate
                              ? 'Mapping exact school data into template...'
                              : 'Analyzing with live school records...'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Quick Chips when idle and no attachments */}
                {messages.length <= 2 && attachments.length === 0 && (
                  <div className="px-3 py-2 border-t border-slate-100 bg-white flex flex-wrap gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSend('Give today school enrollment, boys/girls & staff summary')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      School Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-800 cursor-pointer"
                    >
                      + Attach DEO Excel/Word Template
                    </button>
                  </div>
                )}

                {/* Attached Files Preview + One-Click Template Fill Trigger */}
                {attachments.length > 0 && (
                  <div className="px-3 py-2 border-t border-slate-200 bg-slate-50 space-y-2 shrink-0">
                    <div className="flex flex-wrap gap-1.5">
                      {attachments.map(att => (
                        <div
                          key={att.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800"
                        >
                          {att.previewUrl ? (
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              className="w-4 h-4 rounded object-cover"
                            />
                          ) : (
                            renderAttachmentIcon(att.name, att.mimeType)
                          )}
                          <span className="truncate max-w-[160px]">{att.name}</span>
                          <button
                            type="button"
                            onClick={() => setAttachments(prev => prev.filter(a => a.id !== att.id))}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>

                    {fillableTemplateAttachment && (
                      <button
                        type="button"
                        onClick={handleAutoFillTemplate}
                        disabled={isFillingTemplate || isLoading}
                        className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Wand2 size={14} />
                        Fill &ldquo;{fillableTemplateAttachment.name}&rdquo; with Exact School Data
                      </button>
                    )}
                  </div>
                )}

                {/* Input Bar */}
                <div className="p-3 border-t border-slate-200 bg-white shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf,.xlsx,.xls,.csv,.docx"
                    onChange={handleFilesSelected}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isLoading || isFillingTemplate}
                      className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer shrink-0"
                      title="Attach Picture, PDF, Word (.docx), or Excel (.xlsx)"
                    >
                      <Paperclip size={16} />
                    </button>
                    <input
                      type="text"
                      value={input}
                      onChange={e => setInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleSend()}
                      placeholder="Ask or attach Picture / PDF / Word / Excel..."
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => handleSend()}
                      disabled={(!input.trim() && attachments.length === 0) || isLoading || isFillingTemplate}
                      className="p-2 bg-purple-600 text-white rounded-xl hover:bg-purple-700 disabled:bg-purple-300 transition-colors cursor-pointer shrink-0"
                    >
                      <Send size={15} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-14 h-14 rounded-full flex items-center justify-center shadow-xl transition-colors cursor-pointer ${
          isOpen ? 'bg-slate-800 text-white' : 'bg-purple-600 text-white'
        }`}
        title="Open Smart School AI & Template Assistant"
      >
        {isOpen ? <X size={24} /> : <Sparkles size={24} />}
      </motion.button>
    </div>
  );
};
