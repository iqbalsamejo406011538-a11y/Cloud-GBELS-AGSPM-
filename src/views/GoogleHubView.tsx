import React, { useState, useEffect, useRef } from 'react';
import {
  Globe,
  Search,
  Plus,
  ExternalLink,
  Bookmark,
  BookmarkCheck,
  Folder,
  FileText,
  FileSpreadsheet,
  FormInput,
  Sparkles,
  RefreshCw,
  Maximize2,
  Minimize2,
  Trash2,
  Edit,
  Share2,
  Check,
  X,
  Compass,
  LayoutGrid,
  List,
  ShieldAlert,
  ArrowLeft,
  ArrowRight,
  Eye,
  Layers,
  BookOpen,
  Building
} from 'lucide-react';
import { InstitutionalSettings } from '../types';
import { GoogleWorkspacePanel } from '../components/GoogleWorkspacePanel';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';

interface SavedLink {
  id: string;
  title: string;
  url: string;
  category: 'google_docs' | 'google_drive' | 'google_forms' | 'education' | 'government' | 'search_tool' | 'custom';
  description?: string;
  tags?: string[];
  isPinned?: boolean;
  addedAt: string;
}

interface GoogleHubViewProps {
  settings: InstitutionalSettings;
}

const DEFAULT_LINKS: SavedLink[] = [
  {
    id: 'link-1',
    title: 'Sindh School Education & Literacy Department',
    url: 'https://www.sindheducation.gov.pk/',
    category: 'government',
    description: 'Official Portal for Sindh Education Department Regulations, Notifications & Grants.',
    tags: ['Sindh Govt', 'Education', 'Notifications'],
    isPinned: true,
    addedAt: '2026-08-01'
  },
  {
    id: 'link-2',
    title: 'Google Drive - School Official Records & Archives',
    url: 'https://docs.google.com/document/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/preview',
    category: 'google_docs',
    description: 'Central Google Docs archive for School Annual Reports & Faculty Directives.',
    tags: ['Google Docs', 'School Records', 'Annual Plan'],
    isPinned: true,
    addedAt: '2026-08-10'
  },
  {
    id: 'link-3',
    title: 'GBELS Student Admission & Registration Google Form',
    url: 'https://docs.google.com/forms/d/e/1FAIpQLSc_EXAMPLE_FORM/viewform?embedded=true',
    category: 'google_forms',
    description: 'Online Google Form for New Student Admissions and Parent Feedback.',
    tags: ['Google Forms', 'Admissions', 'Online Form'],
    isPinned: true,
    addedAt: '2026-08-15'
  },
  {
    id: 'link-4',
    title: 'BISE Larkana Board - Official Results & Notifications',
    url: 'https://www.biselrk.edu.pk/',
    category: 'education',
    description: 'Board of Intermediate & Secondary Education Larkana Official Results Portal.',
    tags: ['Larkana Board', 'Exams', 'Results'],
    isPinned: false,
    addedAt: '2026-08-20'
  },
  {
    id: 'link-5',
    title: 'Google Search Engine & Academic Research Portal',
    url: 'https://www.google.com/search?igu=1&q=Sindh+School+Education+Department',
    category: 'search_tool',
    description: 'Embedded Google Search Portal for live web research directly inside dashboard.',
    tags: ['Google Search', 'Research', 'Live Query'],
    isPinned: true,
    addedAt: '2026-08-22'
  },
  {
    id: 'link-6',
    title: 'Wikipedia - History of Education in Sindh',
    url: 'https://en.wikipedia.org/wiki/Education_in_Pakistan',
    category: 'education',
    description: 'Reference encyclopedia article regarding educational frameworks in Pakistan and Sindh.',
    tags: ['Wikipedia', 'Reference', 'History'],
    isPinned: false,
    addedAt: '2026-08-25'
  }
];

export const GoogleHubView: React.FC<GoogleHubViewProps> = ({ settings }) => {
  const [links, setLinks] = useState<SavedLink[]>(() => {
    try {
      const saved = localStorage.getItem('gbels_saved_google_links');
      return saved ? JSON.parse(saved) : DEFAULT_LINKS;
    } catch {
      return DEFAULT_LINKS;
    }
  });

  const [hubMode, setHubMode] = useState<'workspace' | 'links'>('workspace');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeLink, setActiveLink] = useState<SavedLink | null>(links[0] || null);
  const [pendingDeleteLinkId, setPendingDeleteLinkId] = useState<string | null>(null);

  // Embedded viewer state
  const [viewMode, setViewMode] = useState<'embedded' | 'reader' | 'fullscreen'>('embedded');
  const [currentViewUrl, setCurrentViewUrl] = useState<string>(links[0]?.url || 'https://www.google.com/search?igu=1');
  const [isLoadingFrame, setIsLoadingFrame] = useState<boolean>(false);
  const [readerContent, setReaderContent] = useState<{ title: string; excerpt: string; metaDescription: string } | null>(null);
  const [isFetchingReader, setIsFetchingReader] = useState<boolean>(false);

  // Add/Edit Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [editingLink, setEditingLink] = useState<SavedLink | null>(null);
  const [formData, setFormData] = useState<{
    title: string;
    url: string;
    category: SavedLink['category'];
    description: string;
    tags: string;
    isPinned: boolean;
  }>({
    title: '',
    url: '',
    category: 'google_docs',
    description: '',
    tags: '',
    isPinned: false
  });

  const skipLinksCloudPushRef = useRef(true);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      skipLinksCloudPushRef.current = false;
    }, 400);

    const onCloudUpdate = () => {
      skipLinksCloudPushRef.current = true;
      try {
        const saved = localStorage.getItem('gbels_saved_google_links');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) setLinks(parsed);
        }
      } catch {}
      setTimeout(() => {
        skipLinksCloudPushRef.current = false;
      }, 250);
    };

    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    };
  }, []);

  // Save links to localStorage & Cloud Firestore
  useEffect(() => {
    try {
      localStorage.setItem('gbels_saved_google_links', JSON.stringify(links));
    } catch {}
    if (skipLinksCloudPushRef.current) return;
    const timer = setTimeout(() => {
      syncSharedConfigDoc('google_links', 'hub', {
        items: links,
      }).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [links]);

  // Update embed URL when active link changes
  useEffect(() => {
    if (activeLink) {
      let formattedUrl = activeLink.url.trim();
      if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
        formattedUrl = 'https://' + formattedUrl;
      }

      // Convert Google Docs / Sheets / Drive share links to embeddable preview URLs
      if (formattedUrl.includes('docs.google.com/document/d/')) {
        if (!formattedUrl.includes('/preview') && !formattedUrl.includes('/pub')) {
          formattedUrl = formattedUrl.replace(/\/edit.*$/, '/preview').replace(/\/view.*$/, '/preview');
        }
      } else if (formattedUrl.includes('docs.google.com/spreadsheets/d/')) {
        if (!formattedUrl.includes('/pubhtml') && !formattedUrl.includes('/preview')) {
          formattedUrl = formattedUrl.replace(/\/edit.*$/, '/preview').replace(/\/view.*$/, '/preview');
        }
      } else if (formattedUrl.includes('docs.google.com/forms/d/')) {
        if (!formattedUrl.includes('embedded=true')) {
          formattedUrl += (formattedUrl.includes('?') ? '&' : '?') + 'embedded=true';
        }
      } else if (formattedUrl.includes('drive.google.com/file/d/')) {
        formattedUrl = formattedUrl.replace(/\/view.*$/, '/preview');
      }

      setCurrentViewUrl(formattedUrl);
      fetchWebReaderContent(formattedUrl);
    }
  }, [activeLink]);

  // Fetch clean text preview via backend API for sites that block standard iframes
  const fetchWebReaderContent = async (urlToFetch: string) => {
    setIsFetchingReader(true);
    try {
      const response = await fetch('/api/fetch-web-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToFetch })
      });
      if (response.ok) {
        const data = await response.json();
        setReaderContent({
          title: data.title || 'Web Document',
          excerpt: data.excerpt || 'No excerpt available.',
          metaDescription: data.metaDescription || ''
        });
      }
    } catch (e) {
      console.warn('Reader content fetch error:', e);
    } finally {
      setIsFetchingReader(false);
    }
  };

  // Filter links
  const filteredLinks = links.filter(link => {
    const matchesCategory =
      selectedCategory === 'all'
        ? true
        : selectedCategory === 'pinned'
        ? link.isPinned
        : link.category === selectedCategory;

    const query = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !query ||
      link.title.toLowerCase().includes(query) ||
      link.url.toLowerCase().includes(query) ||
      link.description?.toLowerCase().includes(query) ||
      link.tags?.some(t => t.toLowerCase().includes(query));

    return matchesCategory && matchesSearch;
  });

  // Handle direct search / URL submission in the dashboard address bar
  const handleDashboardSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    let target = searchQuery.trim();
    if (target.startsWith('http://') || target.startsWith('https://') || target.includes('.com') || target.includes('.org') || target.includes('.gov')) {
      if (!target.startsWith('http://') && !target.startsWith('https://')) {
        target = 'https://' + target;
      }
      setCurrentViewUrl(target);
      setActiveLink({
        id: `temp-${Date.now()}`,
        title: target,
        url: target,
        category: 'custom',
        description: 'Direct Web Query',
        addedAt: new Date().toISOString().split('T')[0]
      });
      fetchWebReaderContent(target);
    } else {
      // Perform live Google search embedded inside dashboard
      const googleSearchUrl = `https://www.google.com/search?igu=1&q=${encodeURIComponent(target)}`;
      setCurrentViewUrl(googleSearchUrl);
      setActiveLink({
        id: `search-${Date.now()}`,
        title: `Google Search: "${target}"`,
        url: googleSearchUrl,
        category: 'search_tool',
        description: `Live Google search query results for "${target}"`,
        addedAt: new Date().toISOString().split('T')[0]
      });
    }
  };

  // Open modal to add link
  const handleOpenAddModal = () => {
    setEditingLink(null);
    setFormData({
      title: '',
      url: '',
      category: 'google_docs',
      description: '',
      tags: '',
      isPinned: false
    });
    setIsAddModalOpen(true);
  };

  // Open modal to edit link
  const handleOpenEditModal = (link: SavedLink) => {
    setEditingLink(link);
    setFormData({
      title: link.title,
      url: link.url,
      category: link.category,
      description: link.description || '',
      tags: link.tags ? link.tags.join(', ') : '',
      isPinned: link.isPinned || false
    });
    setIsAddModalOpen(true);
  };

  // Save new/edited link
  const handleSubmitLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.url) return;

    const tagsArray = formData.tags
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    if (editingLink) {
      const updated = links.map(l =>
        l.id === editingLink.id
          ? {
              ...l,
              title: formData.title,
              url: formData.url,
              category: formData.category,
              description: formData.description,
              tags: tagsArray,
              isPinned: formData.isPinned
            }
          : l
      );
      setLinks(updated);
    } else {
      const newLinkItem: SavedLink = {
        id: `link-${Date.now()}`,
        title: formData.title,
        url: formData.url,
        category: formData.category,
        description: formData.description,
        tags: tagsArray,
        isPinned: formData.isPinned,
        addedAt: new Date().toISOString().split('T')[0]
      };
      setLinks([newLinkItem, ...links]);
      setActiveLink(newLinkItem);
    }

    setIsAddModalOpen(false);
  };

  // Toggle bookmark pin
  const handleTogglePin = (id: string) => {
    setLinks(links.map(l => (l.id === id ? { ...l, isPinned: !l.isPinned } : l)));
  };

  // Delete link
  const handleDeleteLink = (id: string) => {
    setPendingDeleteLinkId(id);
  };

  const confirmDeleteLink = () => {
    if (!pendingDeleteLinkId) return;
    const remaining = links.filter(l => l.id !== pendingDeleteLinkId);
    setLinks(remaining);
    if (activeLink?.id === pendingDeleteLinkId) {
      setActiveLink(remaining[0] || null);
    }
    setPendingDeleteLinkId(null);
  };

  const handleQuickSaveFromPicker = (item: {
    title: string;
    url: string;
    category: 'google_docs' | 'google_drive' | 'google_forms' | 'custom';
    description?: string;
  }) => {
    const newItem: SavedLink = {
      id: `link-${Date.now()}`,
      title: item.title,
      url: item.url,
      category: item.category,
      description: item.description || 'Added from Google Workspace',
      isPinned: true,
      addedAt: new Date().toISOString().split('T')[0],
    };
    setLinks(prev => [newItem, ...prev]);
    setActiveLink(newItem);
  };

  // Icon selector based on category
  const getCategoryIcon = (category: SavedLink['category']) => {
    switch (category) {
      case 'google_docs':
        return <FileText className="text-blue-600" size={16} />;
      case 'google_drive':
        return <Folder className="text-amber-500" size={16} />;
      case 'google_forms':
        return <FormInput className="text-purple-600" size={16} />;
      case 'education':
        return <BookOpen className="text-emerald-600" size={16} />;
      case 'government':
        return <Building className="text-rose-600" size={16} />;
      case 'search_tool':
        return <Search className="text-cyan-600" size={16} />;
      default:
        return <Globe className="text-slate-600" size={16} />;
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner Header */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shadow-inner">
              <Globe size={28} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-white tracking-tight">
                  Google & Web Link Hub (گوگل لنڪس ۽ ويب هب ڊيش بورڊ)
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-400 text-blue-950 uppercase tracking-wide">
                  Dashboard Open Mode
                </span>
              </div>
              <p className="text-xs text-blue-200 mt-1">
                Save Google Docs, Drive Folders, Forms, Government Portals & Search links. Opens & searches web data directly inside your school dashboard without opening extra browser tabs!
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex bg-white/10 border border-white/20 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setHubMode('workspace')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
                  hubMode === 'workspace' ? 'bg-blue-500 text-white shadow-xs' : 'text-blue-100 hover:text-white'
                }`}
              >
                <LayoutGrid size={14} />
                <span>Workspace Suite (13 Apps)</span>
              </button>
              <button
                type="button"
                onClick={() => setHubMode('links')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
                  hubMode === 'links' ? 'bg-blue-500 text-white shadow-xs' : 'text-blue-100 hover:text-white'
                }`}
              >
                <Globe size={14} />
                <span>Saved Links & Reader</span>
              </button>
            </div>

            {hubMode === 'links' && (
              <button
                onClick={handleOpenAddModal}
                className="px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-extrabold text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer hover:scale-105"
              >
                <Plus size={16} />
                <span>Save New Google Link</span>
              </button>
            )}
          </div>
        </div>

        {/* Universal Search & Web Address Bar directly on Dashboard (Saved Links Mode) */}
        {hubMode === 'links' && (
          <form onSubmit={handleDashboardSearchSubmit} className="mt-5 relative z-10">
            <div className="bg-white/15 backdrop-blur-md border border-white/25 rounded-2xl p-1.5 flex items-center gap-2 shadow-inner focus-within:bg-white focus-within:text-slate-900 focus-within:border-blue-400 transition-all">
              <div className="pl-3 text-blue-300 flex items-center gap-2 font-mono text-xs">
                <Search size={18} className="shrink-0" />
                <span className="hidden sm:inline text-[11px] text-blue-200 font-bold">Google / Web:</span>
              </div>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search saved links OR type any URL / topic (e.g. BISE Larkana, Sindh Education, Google Docs)..."
                className="w-full bg-transparent border-none outline-none text-xs font-semibold text-white focus:text-slate-900 placeholder:text-blue-200/70 focus:placeholder:text-slate-400 px-2 py-1.5"
              />

              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer shadow-xs"
              >
                <Sparkles size={14} />
                <span>Search / Open in Dashboard</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {hubMode === 'workspace' ? (
        <GoogleWorkspacePanel settings={settings} onAddSavedLink={handleQuickSaveFromPicker} />
      ) : (
      /* Main Dashboard Layout: Sidebar Categories & Saved Links + Embedded Open Viewer */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Link Categories & Saved Links List */}
        <div className={`space-y-4 ${viewMode === 'fullscreen' ? 'hidden' : 'lg:col-span-4'}`}>
          {/* Category Filter Chips */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-2xs space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-2 block">
              Categories (زمرا):
            </span>
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'all', label: 'All Links', icon: Layers },
                { id: 'pinned', label: 'Pinned ★', icon: BookmarkCheck },
                { id: 'google_docs', label: 'Docs & Sheets', icon: FileText },
                { id: 'google_forms', label: 'Google Forms', icon: FormInput },
                { id: 'google_drive', label: 'Google Drive', icon: Folder },
                { id: 'government', label: 'Govt Portals', icon: Building },
                { id: 'education', label: 'Education', icon: BookOpen }
              ].map(cat => {
                const IconComponent = cat.icon;
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <IconComponent size={13} />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Links List Cards */}
          <div className="space-y-2.5 max-h-[620px] overflow-y-auto custom-scrollbar pr-1">
            {filteredLinks.length > 0 ? (
              filteredLinks.map((item) => {
                const isSelected = activeLink?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setActiveLink(item)}
                    className={`border rounded-2xl p-3.5 transition-all cursor-pointer relative group space-y-2 ${
                      isSelected
                        ? 'bg-blue-50/90 border-2 border-blue-500 shadow-md ring-2 ring-blue-200'
                        : 'bg-white border-slate-200 hover:border-blue-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-slate-100 border border-slate-200 shrink-0">
                          {getCategoryIcon(item.category)}
                        </div>
                        <div>
                          <h4 className="font-bold text-xs text-slate-900 line-clamp-1 group-hover:text-blue-600 transition-colors">
                            {item.title}
                          </h4>
                          <span className="text-[10px] text-slate-400 font-mono block truncate max-w-[180px]">
                            {item.url}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTogglePin(item.id);
                          }}
                          className={`p-1 rounded-lg transition-colors ${
                            item.isPinned ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-300 hover:text-amber-500'
                          }`}
                          title={item.isPinned ? 'Unpin Link' : 'Pin to Favorites'}
                        >
                          <Bookmark size={14} fill={item.isPinned ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEditModal(item);
                          }}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-100"
                          title="Edit Link"
                        >
                          <Edit size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteLink(item.id);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100"
                          title="Delete Link"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {item.description && (
                      <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}

                    {item.tags && item.tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-1">
                        {item.tags.map((tag, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[9px] font-bold border border-slate-200"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 space-y-2">
                <Globe size={32} className="mx-auto text-slate-300" />
                <p className="text-xs font-bold text-slate-600">No saved Google links found</p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Click "Save New Google Link" above to add Docs, Sheets, Forms or educational web URLs.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Dashboard Open Mode Embedded Web Viewer */}
        <div
          className={`bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col overflow-hidden ${
            viewMode === 'fullscreen' ? 'col-span-12 min-h-[82vh]' : 'lg:col-span-8 min-h-[620px]'
          }`}
        >
          {/* Dashboard Embed Viewer Top Control Bar */}
          <div className="bg-slate-900 text-white p-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-3 h-3 rounded-full bg-rose-500" />
              <div className="w-3 h-3 rounded-full bg-amber-500" />
              <div className="w-3 h-3 rounded-full bg-emerald-500" />
              <span className="font-extrabold text-xs text-blue-300 truncate ml-1">
                {activeLink ? activeLink.title : 'Dashboard Web Reader'}
              </span>
            </div>

            {/* Embedded URL Bar */}
            <div className="flex-1 max-w-md hidden sm:flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-xl px-3 py-1 font-mono text-[11px] text-slate-300 truncate">
              <Globe size={13} className="text-blue-400 shrink-0" />
              <span className="truncate">{currentViewUrl}</span>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setIsLoadingFrame(true);
                  const iframe = document.getElementById('dashboard-embedded-frame') as HTMLIFrameElement;
                  if (iframe) iframe.src = currentViewUrl;
                  setTimeout(() => setIsLoadingFrame(false), 800);
                }}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
                title="Reload Page inside Dashboard"
              >
                <RefreshCw size={14} className={isLoadingFrame ? 'animate-spin text-blue-400' : ''} />
              </button>

              <button
                onClick={() => setViewMode(viewMode === 'embedded' ? 'reader' : 'embedded')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${
                  viewMode === 'reader'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
                title="Switch between Direct Embed and Clean Reader Mode"
              >
                <Eye size={13} />
                <span>{viewMode === 'reader' ? 'Reader View' : 'Live Embed'}</span>
              </button>

              <button
                onClick={() => setViewMode(viewMode === 'fullscreen' ? 'embedded' : 'fullscreen')}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
                title={viewMode === 'fullscreen' ? 'Exit Fullscreen' : 'Expand Dashboard View'}
              >
                {viewMode === 'fullscreen' ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>

              {currentViewUrl && (
                <a
                  href={currentViewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
                  title="Open in External Tab (Optional)"
                >
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
          </div>

          {/* Embedded Viewing Canvas Container */}
          <div className="flex-1 bg-slate-100 relative min-h-[500px] flex flex-col">
            {viewMode === 'reader' ? (
              /* Clean Text Reader View for restricted websites */
              <div className="p-6 overflow-y-auto max-h-[700px] custom-scrollbar space-y-4 bg-white text-slate-900">
                <div className="border-b border-slate-200 pb-4">
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 uppercase tracking-wide">
                    Clean Text Reader Mode
                  </span>
                  <h2 className="text-lg font-black text-slate-900 mt-2">
                    {readerContent?.title || activeLink?.title}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono mt-1">{currentViewUrl}</p>
                </div>

                {isFetchingReader ? (
                  <div className="py-12 text-center space-y-3">
                    <Sparkles size={28} className="mx-auto text-blue-600 animate-spin" />
                    <p className="text-xs font-bold text-slate-600">Fetching web page data for dashboard reading...</p>
                  </div>
                ) : (
                  <div className="space-y-4 text-xs leading-relaxed text-slate-700">
                    {readerContent?.metaDescription && (
                      <div className="p-3 bg-blue-50 border-l-4 border-blue-600 rounded-r-xl font-medium text-blue-950">
                        {readerContent.metaDescription}
                      </div>
                    )}

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl whitespace-pre-line font-mono text-[11px]">
                      {readerContent?.excerpt || 'Document loaded in Open Mode.'}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Live Direct iFrame Open Mode */
              <div className="w-full h-full flex-1 relative bg-white">
                <iframe
                  id="dashboard-embedded-frame"
                  src={currentViewUrl}
                  title={activeLink?.title || 'Embedded Google Viewer'}
                  className="w-full h-full border-none min-h-[580px] rounded-b-2xl"
                  sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                  onLoad={() => setIsLoadingFrame(false)}
                />
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Confirmation Dialog for Deleting Saved Link */}
      {pendingDeleteLinkId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm shadow-2xl p-5 space-y-4 text-slate-900">
            <div className="flex items-center gap-2 text-rose-600 font-black text-sm">
              <ShieldAlert size={18} />
              <span>Remove Saved Link?</span>
            </div>
            <p className="text-xs text-slate-600">
              Are you sure you want to remove this saved link from your dashboard?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteLinkId(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteLink}
                className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-black cursor-pointer"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Save / Edit Google Link */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl text-slate-900 overflow-hidden animate-in zoom-in-95">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <Globe size={18} className="text-blue-400" />
                <h3 className="font-extrabold text-sm text-white">
                  {editingLink ? 'Edit Google Link' : 'Save New Google Link (لنڪ شامل ڪريو)'}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitLink} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Google / Web Link Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. GBELS Student Admissions Google Form"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Google URL / Web Address *</label>
                <input
                  type="url"
                  required
                  placeholder="https://docs.google.com/document/d/... or https://www.sindheducation.gov.pk"
                  value={formData.url}
                  onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 font-mono"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Supports Google Docs, Sheets, Forms, Drive folders, BISE Larkana, Govt websites & Google search URLs.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 font-semibold"
                  >
                    <option value="google_docs">Google Docs & Sheets</option>
                    <option value="google_forms">Google Forms</option>
                    <option value="google_drive">Google Drive Folder</option>
                    <option value="education">Educational Portal</option>
                    <option value="government">Government Website</option>
                    <option value="search_tool">Google Search Tool</option>
                    <option value="custom">General Website</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Tags (Comma separated)</label>
                  <input
                    type="text"
                    placeholder="e.g. Admissions, Forms, 2026"
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Brief description of what this link contains..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl p-3 font-medium"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="pin-check"
                  checked={formData.isPinned}
                  onChange={(e) => setFormData({ ...formData, isPinned: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor="pin-check" className="text-slate-700 font-bold cursor-pointer">
                  Pin to Dashboard Pinned Favorites (پن ڪريو)
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Check size={15} />
                  <span>{editingLink ? 'Save Changes' : 'Save Link to Dashboard'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
