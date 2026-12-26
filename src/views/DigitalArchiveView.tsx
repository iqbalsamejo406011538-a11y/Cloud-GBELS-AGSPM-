import React, { useState, useRef } from 'react';
import { 
  Library, 
  Search, 
  Download, 
  FileText, 
  Calendar, 
  User, 
  Filter, 
  Trash2, 
  Archive,
  Eye,
  ArrowDownToLine,
  FileBadge,
  ClipboardList,
  Mail,
  X,
  Printer,
  ShieldCheck,
  UploadCloud,
  CheckCircle2,
  HardDrive
} from 'lucide-react';
import { DigitalArchiveEntry } from '../types';
import { printArchivedDocument, printMultipleArchivedDocuments, getArchiveFullDocumentHtml, isDocumentLandscape } from '../lib/archiveService';
import { StorageService } from '../lib/storage';

interface DigitalArchiveViewProps {
  archive: DigitalArchiveEntry[];
  onSaveArchive: (updated: DigitalArchiveEntry[]) => void;
}

export const DigitalArchiveView: React.FC<DigitalArchiveViewProps> = ({ archive, onSaveArchive }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [viewingItem, setViewingItem] = useState<DigitalArchiveEntry | null>(null);
  const [backupSuccessMsg, setBackupSuccessMsg] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categories = [
    'All', 
    'Certificate', 
    'Result', 
    'Report', 
    'Official Letter', 
    'Exam Slip', 
    'Question Paper', 
    'Official Document', 
    'Other'
  ];

  const filteredArchive = archive.filter(item => {
    const matchesSearch = item.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         item.metadata?.studentName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.metadata?.grNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.metadata?.refNo?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const handleToggleSelectAll = () => {
    if (selectedItemIds.size > 0 && selectedItemIds.size === filteredArchive.length) {
      setSelectedItemIds(new Set());
    } else {
      setSelectedItemIds(new Set(filteredArchive.map(item => item.id)));
    }
  };

  const handleToggleSelectItem = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedItemIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDelete = async (id: string) => {
    const itemToDelete = archive.find(item => item.id === id);
    const itemName = itemToDelete ? `"${itemToDelete.title}"` : 'this document';
    
    if (confirm(`Permanent Vault Protection:\nAre you sure you want to permanently remove ${itemName} from the Digital Archive?\n\n(Documents are kept permanently in the vault and are only removed when you explicitly confirm deletion here).`)) {
      const updated = await StorageService.deleteArchiveItemPermanently(id, archive);
      onSaveArchive(updated);
      setSelectedItemIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (viewingItem?.id === id) {
        setViewingItem(null);
      }
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedItemIds.size === 0) return;
    const count = selectedItemIds.size;
    if (confirm(`Permanent Vault Protection:\nAre you sure you want to delete ${count} selected archived document${count > 1 ? 's' : ''}?\n\n(They will only be deleted because you selected them).`)) {
      const idsArray: string[] = Array.from(selectedItemIds);
      const updated = await StorageService.deleteMultipleArchiveItemsPermanently(idsArray, archive);
      onSaveArchive(updated);
      setSelectedItemIds(new Set());
    }
  };

  const handleExportVaultBackup = () => {
    if (archive.length === 0) {
      alert('The archive vault is currently empty. Nothing to export.');
      return;
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(archive, null, 2));
    const downloadAnchor = document.createElement('a');
    const today = new Date().toISOString().split('T')[0];
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `Digital_Archive_Vault_Backup_${today}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();

    setBackupSuccessMsg(`Exported backup of ${archive.length} documents successfully!`);
    setTimeout(() => setBackupSuccessMsg(''), 4000);
  };

  const handleImportVaultBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], "UTF-8");
      fileReader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string) as DigitalArchiveEntry[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            const map = new Map<string, DigitalArchiveEntry>();
            // Keep existing entries
            archive.forEach(item => map.set(item.id, item));
            // Add restored entries
            parsed.forEach(item => {
              if (item.id && item.title) {
                map.set(item.id, item);
              }
            });
            const merged = Array.from(map.values());
            merged.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
            onSaveArchive(merged);
            setBackupSuccessMsg(`Successfully restored/merged ${parsed.length} documents into the permanent vault!`);
            setTimeout(() => setBackupSuccessMsg(''), 4500);
          } else {
            alert('Invalid backup format. Please choose a valid JSON backup file.');
          }
        } catch (err) {
          alert('Could not parse the backup file. Please ensure it is a valid JSON file.');
        }
      };
    }
    // reset input
    if (e.target) e.target.value = '';
  };

  const handlePrintSelected = () => {
    const selectedItems = archive.filter(item => selectedItemIds.has(item.id));
    if (selectedItems.length === 0) return;
    printMultipleArchivedDocuments(selectedItems);
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Certificate': return <FileBadge className="text-amber-600" size={18} />;
      case 'Result': return <ClipboardList className="text-emerald-600" size={18} />;
      case 'Report': return <FileText className="text-blue-600" size={18} />;
      case 'Official Letter': return <Mail className="text-purple-600" size={18} />;
      case 'Exam Slip': return <FileText className="text-orange-600" size={18} />;
      case 'Question Paper': return <FileText className="text-teal-600" size={18} />;
      case 'Official Document': return <FileBadge className="text-sky-600" size={18} />;
      default: return <Archive className="text-slate-600" size={18} />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 p-6 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shadow-sm">
            <Library size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg md:text-xl font-bold text-slate-900">Digital Archive Vault</h1>
              <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                <ShieldCheck size={12} className="text-emerald-600" />
                Permanent Storage
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium">Your permanent multi-tier repository for all certificates, gazettes, result sheets & official dak</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Backup Vault Export */}
          <button
            type="button"
            onClick={handleExportVaultBackup}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Download full JSON backup of all archived documents for offline safety"
          >
            <Download size={14} className="text-slate-500" />
            <span>Export Vault Backup</span>
          </button>

          {/* Backup Vault Import */}
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleImportVaultBackup} 
            accept=".json" 
            className="hidden" 
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg text-xs font-bold border border-indigo-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Restore or merge archived documents from a backup JSON file"
          >
            <UploadCloud size={14} className="text-indigo-600" />
            <span>Restore Backup</span>
          </button>

          <div className="bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-100 flex items-center gap-2">
            <HardDrive size={14} />
            <span>Vault Total: {archive.length} Permanent Docs</span>
          </div>
        </div>
      </div>

      {/* Backup Success Toast / Alert */}
      {backupSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{backupSuccessMsg}</span>
        </div>
      )}

      {/* Permanent Vault Guarantee Info Banner */}
      <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200/80 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <ShieldCheck size={18} />
          </div>
          <div>
            <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
              <span>Permanent IndexedDB Multi-Tier Protection Active</span>
              <span className="text-[10px] text-emerald-800 bg-emerald-100/80 px-1.5 py-0.2 rounded font-mono font-normal">دستاويز محفوظ آهن</span>
            </div>
            <p className="text-[11px] text-slate-600">
              All documents in this vault are preserved permanently across browser sessions. Nothing is ever auto-deleted or removed unless you deliberately delete it yourself.
            </p>
          </div>
        </div>
        <div className="text-[11px] font-bold text-emerald-800 shrink-0 hidden md:block">
          ✓ Zero Auto-Purge
        </div>
      </div>

      {/* Floating / Top Bulk Action Bar */}
      {selectedItemIds.size > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md animate-in fade-in sticky top-2 z-20">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white font-black flex items-center justify-center text-xs shadow-xs">
              {selectedItemIds.size}
            </span>
            <div>
              <span className="font-bold text-slate-900 block text-xs">
                {selectedItemIds.size} Archived Item{selectedItemIds.size > 1 ? 's' : ''} Selected
              </span>
              <span className="text-[10px] text-rose-700 font-medium">
                Manual Selection: Selected items will only be deleted if you confirm below.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrintSelected}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs"
            >
              <Printer size={14} />
              <span>Batch Print ({selectedItemIds.size})</span>
            </button>
            <button
              onClick={() => setSelectedItemIds(new Set())}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold transition-colors cursor-pointer text-xs"
            >
              Deselect All
            </button>
            <button
              onClick={handleDeleteSelected}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer text-xs"
            >
              <Trash2 size={14} />
              <span>Delete Selected ({selectedItemIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Filters & Search */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
        <div className="md:col-span-2 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            placeholder="Search by title, student name, or GR No..."
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 transition-all outline-none"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 bg-white border border-slate-200 p-1.5 rounded-xl">
          <Filter size={16} className="text-slate-400 ml-2" />
          <select
            className="flex-1 bg-transparent border-none text-xs focus:ring-0 outline-none"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            {categories.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
        {filteredArchive.length > 0 && (
          <button
            onClick={handleToggleSelectAll}
            className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition-colors cursor-pointer"
          >
            {selectedItemIds.size > 0 && selectedItemIds.size === filteredArchive.length
              ? 'Deselect All'
              : `Select All (${filteredArchive.length})`}
          </button>
        )}
      </div>

      {/* Archive Grid/List */}
      {filteredArchive.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredArchive.map((item) => {
            const isSelected = selectedItemIds.has(item.id);
            return (
            <div 
              key={item.id} 
              className={`rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all group border-b-4 ${
                isSelected ? 'bg-rose-50/60 border-2 border-rose-300 border-b-rose-500 ring-2 ring-rose-200' : 'bg-white border border-slate-200 border-b-indigo-500/20'
              }`}
            >
              <div className="p-4 space-y-3">
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => handleToggleSelectItem(item.id, e as any)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                    />
                    <div className="p-2 bg-slate-50 rounded-lg group-hover:bg-indigo-50 transition-colors">
                      {getCategoryIcon(item.category)}
                    </div>
                  </div>
                  <div className="text-[10px] font-bold uppercase text-slate-500 bg-slate-50 px-2 py-0.5 rounded border border-slate-100">
                    {item.category}
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 line-clamp-1 group-hover:text-indigo-600 transition-colors" title={item.title}>
                    {item.title}
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                    <Calendar size={12} className="shrink-0" />
                    <span>{new Date(item.uploadedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                  </div>
                </div>

                {item.metadata?.studentName && (
                  <div className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg border border-slate-100">
                    <div className="w-6 h-6 bg-white border border-slate-200 rounded-full flex items-center justify-center shrink-0">
                      <User size={10} className="text-slate-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-bold text-slate-800 truncate">{item.metadata.studentName}</p>
                      <p className="text-[9px] text-slate-500 font-medium">GR: {item.metadata.grNo || 'N/A'}</p>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-50">
                  <span className="text-[10px] font-mono text-slate-400">{(item.fileSize / 1024).toFixed(1)} KB</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => printArchivedDocument(item)}
                      className="p-1.5 hover:bg-indigo-50 text-indigo-600 rounded-lg transition-colors cursor-pointer"
                      title="Reprint Document (High-Fidelity)"
                    >
                      <Printer size={16} />
                    </button>
                    <button
                      onClick={() => setViewingItem(item)}
                      className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg transition-colors cursor-pointer"
                      title="Preview Document"
                    >
                      <Eye size={16} />
                    </button>
                    <a
                      href={item.fileUrl}
                      download={item.fileName}
                      className="p-1.5 hover:bg-emerald-50 text-emerald-600 rounded-lg transition-colors"
                      title="Download HTML/File"
                    >
                      <ArrowDownToLine size={16} />
                    </a>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 hover:bg-red-50 text-red-600 rounded-lg transition-colors cursor-pointer"
                      title="Delete Entry Permanently"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border-2 border-dashed border-slate-200 rounded-3xl p-16 flex flex-col items-center justify-center text-center">
          <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-4">
            <Archive size={40} className="text-slate-300" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">Archive Vault is empty</h3>
          <p className="text-sm text-slate-500 max-w-xs mt-1">
            Documents you print, issue, or save will automatically be archived permanently here.
          </p>
        </div>
      )}

      {/* Preview Modal */}
      {viewingItem && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-10">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  {getCategoryIcon(viewingItem.category)}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{viewingItem.title}</h3>
                  <p className="text-[10px] text-slate-500 font-medium">Digital Vault Record • Ref: {viewingItem.metadata?.refNo || 'N/A'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => printArchivedDocument(viewingItem)}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-indigo-700 transition-colors shadow-sm cursor-pointer"
                >
                  <Printer size={14} />
                  Reprint Document
                </button>
                <a
                  href={viewingItem.fileUrl}
                  download={viewingItem.fileName}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-emerald-700 transition-colors shadow-sm"
                >
                  <Download size={14} />
                  Download
                </a>
                <button
                  onClick={() => setViewingItem(null)}
                  className="p-2 hover:bg-slate-100 text-slate-400 rounded-full transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-auto bg-slate-200 p-4 sm:p-8 flex justify-center">
              {viewingItem.htmlContent ? (
                <iframe
                  srcDoc={getArchiveFullDocumentHtml(viewingItem)}
                  title={viewingItem.title}
                  className={`w-full bg-white shadow-2xl border border-slate-200 rounded-lg p-2 ${
                    isDocumentLandscape(viewingItem) ? 'max-w-[297mm] min-h-[600px]' : 'max-w-[210mm] min-h-[900px]'
                  }`}
                />
              ) : viewingItem.fileType.startsWith('image/') || viewingItem.fileUrl.startsWith('data:image/') ? (
                <img 
                  src={viewingItem.fileUrl} 
                  alt={viewingItem.title} 
                  className="max-w-full h-auto shadow-2xl rounded-lg bg-white p-2"
                />
              ) : (
                <iframe
                  src={viewingItem.fileUrl}
                  title={viewingItem.title}
                  className="w-full max-w-[210mm] min-h-[1200px] bg-white shadow-2xl border-none rounded-lg"
                />
              )}
            </div>
            
            <div className="p-4 border-t border-slate-100 bg-white flex justify-between items-center text-[10px] font-mono text-slate-400">
              <span>Archived on: {new Date(viewingItem.uploadedAt).toLocaleString()}</span>
              <span>ID: {viewingItem.id}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

