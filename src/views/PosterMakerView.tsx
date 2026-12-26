import React, { useState, useRef } from 'react';
import { Image as ImageIcon, Download, Printer, Type, LayoutTemplate, Upload, Trash2, Maximize } from 'lucide-react';
import { InstitutionalSettings } from '../types';
import { triggerPrint } from '../lib/utils';
import { SchoolLogo } from '../components/SchoolLogo';

interface PosterMakerViewProps {
  settings: InstitutionalSettings;
}

type TemplateType = 'defense_day' | 'admission' | 'minimalist';

export default function PosterMakerView({ settings }: PosterMakerViewProps) {
  const [template, setTemplate] = useState<TemplateType>('defense_day');
  
  // Text Fields
  const [titleEnglish, setTitleEnglish] = useState<string>('YOM-E-DIFA PAKISTAN');
  const [titleUrdu, setTitleUrdu] = useState<string>('یوم دفاع پاکستان');
  const [subtitle, setSubtitle] = useState<string>('6 SEPTEMBER 1965');
  const [mainMessage, setMainMessage] = useState<string>('OUR SALUTE TO THE UNSUNG HEROES\nOF PAKISTAN');
  const [urduMessage, setUrduMessage] = useState<string>('ہماری بہادر افواج کے لیے:\nآپ کا عزم، قربانی اور بہادری ہماری آزادی کی ضمانت ہے۔\nآپ کی شجاعت کو سلام! پاکستان زندہ باد!');
  
  // Images
  const [bgImage, setBgImage] = useState<string>('');
  const [heroImage, setHeroImage] = useState<string>('');
  const [portraitImage, setPortraitImage] = useState<string>('');
  const [logoOverride, setLogoOverride] = useState<string>('');

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, setter: React.Dispatch<React.SetStateAction<string>>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setter(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePrint = () => {
    triggerPrint('portrait');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Poster & Banner Studio</h1>
          <p className="text-slate-600 mt-1">Design and print school posters, admission banners, and event flexes.</p>
        </div>
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Printer size={18} />
          Print / Save PDF
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Controls */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-5">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <LayoutTemplate size={16} /> Theme Template
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setTemplate('defense_day')}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${
                    template === 'defense_day' ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  National / Event Flex
                </button>
                <button
                  onClick={() => setTemplate('admission')}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${
                    template === 'admission' ? 'bg-blue-600 text-white border-blue-700' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Admissions Banner
                </button>
              </div>
            </div>

            <hr className="border-slate-100" />

            <div className="space-y-4">
              <label className="block text-sm font-bold text-slate-700 flex items-center gap-1.5">
                <Type size={16} /> Typography & Content
              </label>
              
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Main Title (Urdu/Sindhi)</label>
                <input
                  type="text"
                  value={titleUrdu}
                  onChange={(e) => setTitleUrdu(e.target.value)}
                  dir="rtl"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-right font-urdu"
                  placeholder="یوم دفاع پاکستان"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Sub-title (Date / Info)</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  placeholder="6 SEPTEMBER 1965"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Main Headline (English)</label>
                <textarea
                  value={mainMessage}
                  onChange={(e) => setMainMessage(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Details Message (Urdu)</label>
                <textarea
                  value={urduMessage}
                  onChange={(e) => setUrduMessage(e.target.value)}
                  rows={3}
                  dir="rtl"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-urdu leading-loose text-right"
                />
              </div>
            </div>

            <hr className="border-slate-100" />

            <div className="space-y-4">
              <label className="block text-sm font-bold text-slate-700 flex items-center gap-1.5">
                <ImageIcon size={16} /> Imagery & Assets
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Background Image</label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 cursor-pointer bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg px-3 py-2 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 transition-colors">
                    <Upload size={14} /> Upload Background
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, setBgImage)} />
                  </label>
                  {bgImage && (
                    <button onClick={() => setBgImage('')} className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg border border-rose-100 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Center Graphic (e.g. Soldiers/Building)</label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 cursor-pointer bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg px-3 py-2 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 transition-colors">
                    <Upload size={14} /> Upload Graphic
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, setHeroImage)} />
                  </label>
                  {heroImage && (
                    <button onClick={() => setHeroImage('')} className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg border border-rose-100 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Top-Left Portrait (e.g. Quaid-e-Azam)</label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 cursor-pointer bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg px-3 py-2 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 transition-colors">
                    <Upload size={14} /> Upload Portrait
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, setPortraitImage)} />
                  </label>
                  {portraitImage && (
                    <button onClick={() => setPortraitImage('')} className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg border border-rose-100 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Preview Area */}
        <div className="lg:col-span-8 flex flex-col">
          <div className="bg-slate-200/50 p-4 rounded-xl border border-slate-200 flex-1 flex items-center justify-center overflow-x-auto print:p-0 print:bg-white print:border-none">
            
            <div className="poster-container shadow-2xl print:shadow-none print:m-0 bg-white relative overflow-hidden" style={{ width: '210mm', height: '297mm', maxWidth: '100%', aspectRatio: '1/1.414' }}>
              
              {/* Template: Defense Day / Event Flex */}
              {template === 'defense_day' && (
                <div className="absolute inset-0 bg-emerald-900 overflow-hidden flex flex-col">
                  {/* Background Image Layer */}
                  {bgImage ? (
                    <img src={bgImage} alt="background" className="absolute inset-0 w-full h-full object-cover opacity-60" />
                  ) : (
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-emerald-700 via-emerald-900 to-green-950 opacity-90"></div>
                  )}

                  {/* Golden Border Frame */}
                  <div className="absolute inset-4 border-2 border-amber-400/80 rounded-sm outline outline-2 outline-offset-4 outline-amber-400/40 z-10 pointer-events-none"></div>
                  
                  {/* Content Layout */}
                  <div className="relative z-20 flex-1 flex flex-col justify-between p-8 pt-10">
                    
                    {/* TOP SECTION: Portrait, Title, Logo */}
                    <div className="flex justify-between items-start">
                      {/* Left: Portrait */}
                      <div className="w-32 h-40 bg-emerald-800/80 border-2 border-amber-400 rounded-b-full shadow-xl overflow-hidden flex items-end justify-center relative">
                        {portraitImage ? (
                          <img src={portraitImage} alt="Portrait" className="absolute inset-0 w-full h-full object-cover" />
                        ) : (
                          <div className="text-amber-400/50 flex flex-col items-center pb-8 text-center text-xs">
                            <ImageIcon size={32} className="mb-2" />
                            <span>Portrait<br/>Placeholder</span>
                          </div>
                        )}
                      </div>

                      {/* Center: Main Title */}
                      <div className="flex-1 text-center px-4 flex flex-col items-center justify-start mt-2">
                        <div className="w-16 h-16 rounded-full border border-amber-400/50 flex items-center justify-center mb-3">
                          <span className="text-amber-400 font-serif text-2xl">★</span>
                        </div>
                        <h2 className="text-5xl md:text-7xl text-amber-400 font-urdu drop-shadow-[0_4px_4px_rgba(0,0,0,0.8)] whitespace-pre-wrap leading-tight font-black" dir="rtl" style={{ textShadow: '2px 4px 10px rgba(0,0,0,0.8), -1px -1px 0 #b45309, 1px -1px 0 #b45309, -1px 1px 0 #b45309, 1px 1px 0 #b45309' }}>
                          {titleUrdu}
                        </h2>
                        <div className="flex items-center gap-4 mt-2">
                          <span className="text-amber-400">★</span>
                          <span className="text-amber-300 tracking-[0.3em] font-sans text-lg font-bold drop-shadow-md uppercase">
                            {subtitle}
                          </span>
                          <span className="text-amber-400">★</span>
                        </div>
                      </div>

                      {/* Right: School Logo Shield */}
                      <div className="w-36 flex flex-col items-center text-center -mt-2">
                        <div className="bg-white p-3 rounded-full shadow-xl border-4 border-amber-400 flex items-center justify-center mb-3 relative">
                          <div className="absolute inset-0 border border-emerald-900 rounded-full scale-105 pointer-events-none"></div>
                          {logoOverride ? (
                            <img src={logoOverride} alt="Logo" className="w-24 h-24 object-contain" />
                          ) : (
                            <SchoolLogo size={90} schoolNameText={settings.schoolName} semisCodeText={settings.semisCode} hideText />
                          )}
                        </div>
                        <div className="bg-emerald-800 border border-amber-400 text-amber-300 font-urdu text-[11px] px-3 py-1 rounded-full shadow-md whitespace-nowrap" dir="rtl">
                          {settings.sindhiUrduName || settings.schoolName}
                        </div>
                      </div>
                    </div>

                    {/* MIDDLE SECTION: Hero Graphics & English Headline */}
                    <div className="flex-1 flex flex-col items-center justify-center relative mt-6 mb-4">
                       <div className="absolute top-0 text-center z-30 w-full px-8">
                         {mainMessage.split('\n').map((line, i) => (
                           <h3 key={i} className={`font-sans font-black uppercase text-center ${i === 0 ? 'text-2xl text-slate-200' : 'text-5xl text-amber-500'} drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)]`} style={i !== 0 ? { textShadow: '2px 2px 0px #000, -1px -1px 0px #000' } : {}}>
                             {line}
                           </h3>
                         ))}
                       </div>

                       <div className="flex-1 w-full flex items-end justify-center pb-4 relative z-20 mt-16">
                          {heroImage ? (
                            <img src={heroImage} alt="Hero Graphics" className="max-h-full max-w-full object-contain filter drop-shadow-2xl" />
                          ) : (
                            <div className="w-full h-64 border-2 border-dashed border-emerald-500/30 rounded-2xl flex flex-col items-center justify-center text-emerald-400/60 font-sans text-sm tracking-widest bg-emerald-800/20 backdrop-blur-sm">
                              <Upload size={48} className="mb-4 opacity-50" />
                              UPLOAD MAIN GRAPHIC (PNG WITH TRANSPARENCY)
                            </div>
                          )}
                       </div>
                    </div>

                    {/* BOTTOM SECTION: Urdu Text & Organizer Footer */}
                    <div className="text-center space-y-6">
                      <div className="px-10">
                        {urduMessage.split('\n').map((line, i) => (
                          <p key={i} className={`font-urdu drop-shadow-[0_2px_4px_rgba(0,0,0,1)] text-white font-bold leading-relaxed text-right ${i === 0 ? 'text-3xl text-emerald-200 mb-2' : 'text-4xl'}`} dir="rtl" style={{ textShadow: '2px 2px 0px #000' }}>
                            {line}
                          </p>
                        ))}
                      </div>

                      <div className="border-t-2 border-b-2 border-amber-400/50 py-3 bg-emerald-900/80 backdrop-blur mx-4 relative">
                        <div className="text-amber-400 font-bold tracking-widest uppercase text-sm mb-1 drop-shadow-md">ORGANIZED BY:</div>
                        <div className="text-white font-black text-2xl uppercase tracking-wide drop-shadow-md">
                          {settings.schoolName}
                        </div>
                        {(settings.taluka || settings.district) && (
                          <div className="text-emerald-200 text-sm font-semibold uppercase tracking-wider mt-1">
                            {settings.taluka && `TALUKA ${settings.taluka}`} {settings.district && `DISTRICT ${settings.district}`} SINDH PAKISTAN
                          </div>
                        )}
                        
                        {/* Footer Stars */}
                        <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-emerald-900 px-4 flex gap-2">
                          {[...Array(9)].map((_, i) => (
                            <span key={i} className="text-amber-400 text-lg">★</span>
                          ))}
                        </div>
                      </div>
                    </div>

                  </div>
                </div>
              )}

              {/* Template: Admission Banner */}
              {template === 'admission' && (
                <div className="absolute inset-0 bg-white overflow-hidden flex flex-col">
                  {bgImage && (
                    <img src={bgImage} alt="background" className="absolute inset-0 w-full h-full object-cover opacity-20" />
                  )}
                  
                  {/* Admission Header Shapes */}
                  <div className="absolute top-0 left-0 w-full h-64 bg-blue-700 rounded-b-[100px] shadow-xl z-0"></div>
                  <div className="absolute top-0 right-0 w-64 h-64 bg-amber-400 rounded-bl-full z-0 opacity-90"></div>

                  <div className="relative z-10 p-10 h-full flex flex-col">
                    <div className="flex justify-between items-start">
                      <div className="text-white">
                        <h2 className="text-6xl font-black uppercase tracking-tight shadow-sm drop-shadow-md">ADMISSIONS</h2>
                        <h3 className="text-4xl font-bold text-blue-200 mt-1 uppercase shadow-sm drop-shadow-md">OPEN {settings.currentAcademicYear}</h3>
                        <p className="mt-4 text-blue-50 font-medium max-w-sm">Secure a bright future for your child at one of the leading educational institutions.</p>
                      </div>
                      <div className="bg-white p-2 rounded-2xl shadow-2xl border-4 border-amber-400">
                        {logoOverride ? (
                            <img src={logoOverride} alt="Logo" className="w-28 h-28 object-contain" />
                          ) : (
                            <SchoolLogo size={110} schoolNameText={settings.schoolName} semisCodeText={settings.semisCode} hideText />
                        )}
                      </div>
                    </div>

                    <div className="flex-1 flex mt-12 gap-8">
                      <div className="flex-1 flex flex-col justify-center">
                        <h1 className="text-5xl font-urdu font-black text-blue-900 leading-normal text-right mb-6 border-r-8 border-amber-400 pr-6" dir="rtl">
                          {titleUrdu || 'نئے تعلیمی سال کے لیے داخلے جاری ہیں'}
                        </h1>
                        <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 shadow-sm border-l-8 border-l-blue-600">
                           <p className="text-slate-700 font-urdu text-3xl leading-relaxed text-right" dir="rtl">
                             {urduMessage || 'ہمارے اسکول میں بہترین تعلیم اور تربیت کی فراہمی کے لیے داخلے اوپن ہیں۔ آج ہی تشریف لائیں۔'}
                           </p>
                        </div>
                      </div>
                      <div className="w-1/3 bg-blue-50 rounded-3xl border-4 border-white shadow-xl overflow-hidden relative">
                         {heroImage ? (
                           <img src={heroImage} alt="Hero" className="absolute inset-0 w-full h-full object-cover" />
                         ) : (
                           <div className="absolute inset-0 flex items-center justify-center text-blue-300 font-bold text-center p-4">
                             UPLOAD STUDENT PHOTO
                           </div>
                         )}
                      </div>
                    </div>

                    <div className="mt-8 bg-blue-900 text-white p-6 rounded-2xl shadow-xl flex items-center justify-between">
                      <div>
                        <div className="text-blue-300 font-bold uppercase text-sm">Institution Name</div>
                        <div className="text-2xl font-black">{settings.schoolName}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-amber-400 font-bold text-xl">{settings.helplineNumber || 'Contact Us'}</div>
                        <div className="text-blue-200 text-sm">{settings.taluka && `${settings.taluka},`} {settings.district}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              
            </div>
          </div>
          
          <div className="mt-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
             <Maximize size={14} /> Design is tailored for A4 Portrait printing. Use standard Browser Print (Ctrl+P).
          </div>
        </div>
      </div>
    </div>
  );
}
