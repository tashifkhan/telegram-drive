'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { 
  Cloud, Search, FolderOpen, Clock, Users, AlertTriangle, 
  Star, Trash2, Settings, CloudUpload, Home, ChevronRight, 
  Grid, List, Filter, Info, MoreVertical, PlayCircle, 
  Image as ImageIcon, FileText, File, Video, Share2, 
  MoreHorizontal, Table, Bell, X, Minus, Pause, CheckCircle, 
  Eye, Film, FolderArchive, Activity
} from 'lucide-react';
import UploadProgressModal from '../components/upload/UploadProgressModal';
import { Button } from "@/components/ui/button"
import { ModeToggle } from "@/components/mode-toggle"

const FileManagerDashboard = () => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground font-sans selection:bg-primary/20 selection:text-primary">
      {/* Sidebar */}
      <aside className={`w-64 bg-sidebar border-r border-sidebar-border flex flex-col justify-between shrink-0 transition-all duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} fixed md:relative z-30 h-full`}>
        {/* Logo Area */}
        <div className="p-6 flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center text-primary-foreground shadow-lg shadow-primary/20">
            <Cloud size={20} fill="currentColor" />
          </div>
          <h1 className="text-xl font-serif font-bold tracking-tight text-foreground flex items-center gap-2">
            TG Drive 
            <span className="text-[10px] font-sans font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20">v2</span>
          </h1>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto custom-scrollbar">
          <SidebarItem icon={FolderOpen} label="My Files" active />
          <SidebarItem icon={Clock} label="Recent" />
          <SidebarItem icon={Users} label="Shared" />
          <SidebarItem icon={AlertTriangle} label="Orphans" badge="12" alert />
          <SidebarItem icon={Star} label="Starred" />
          <SidebarItem icon={Trash2} label="Trash" />
        </nav>

        {/* Storage & Footer */}
        <div className="p-4 border-t border-sidebar-border/50 bg-sidebar/50 backdrop-blur-sm">
          <div className="bg-sidebar-accent/50 rounded-xl p-4 mb-3 border border-sidebar-border/50">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Storage</span>
              <span className="text-xs font-bold text-primary">Free</span>
            </div>
            <div className="w-full bg-muted/50 h-1.5 rounded-full overflow-hidden mb-2">
              <div className="bg-primary h-full rounded-full w-[2%] shadow-[0_0_8px_rgba(var(--primary),0.6)]"></div>
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
              <span>1.2 GB Used</span>
              <span>∞ Unlimited</span>
            </div>
          </div>
          
          <Link href="/admin/settings" className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-all w-full text-sm font-medium group">
            <Settings size={18} className="group-hover:rotate-90 transition-transform duration-500" />
            <span>Settings</span>
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative bg-background/50 backdrop-blur-xl">
        {/* Top Header */}
        <header className="h-16 flex items-center justify-between px-6 bg-background/80 backdrop-blur-md border-b border-border/40 z-10 shrink-0 sticky top-0">
          {/* Search Bar */}
          <div className="flex-1 max-w-2xl relative group ml-12 md:ml-0">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="text-muted-foreground group-focus-within:text-primary transition-colors" size={16} />
            </div>
            <input 
              className="block w-full pl-10 pr-4 py-2 bg-muted/40 hover:bg-muted/60 focus:bg-background border border-transparent focus:border-primary/20 focus:ring-0 rounded-xl transition-all placeholder:text-muted-foreground/60 text-sm shadow-sm focus:shadow-md focus:shadow-primary/5 outline-none" 
              placeholder="Search files, folders..." 
              type="text"
            />
            <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
              <span className="text-[10px] font-mono font-medium text-muted-foreground bg-background border border-border px-1.5 py-0.5 rounded shadow-sm opacity-60">⌘K</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 ml-6">
            {/* Notifications */}
            <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full transition-colors relative group hidden sm:block">
              <Bell size={20} />
              <span className="absolute top-2 right-2 h-2 w-2 bg-red-500 rounded-full border-2 border-background group-hover:animate-ping"></span>
              <span className="absolute top-2 right-2 h-2 w-2 bg-red-500 rounded-full border-2 border-background"></span>
            </button>

            {/* Mode Toggle */}
            <ModeToggle />

            {/* Upload Button */}
            <Button 
              onClick={() => setShowUploadModal(true)}
              className="hidden sm:flex items-center gap-2 shadow-lg shadow-primary/20 border border-primary/20"
            >
              <CloudUpload size={18} className="group-hover:-translate-y-0.5 transition-transform" />
              <span>Upload</span>
            </Button>

            {/* Profile */}
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-primary to-indigo-500 p-[2px] cursor-pointer hover:scale-105 transition-transform shadow-md">
              <div className="rounded-full w-full h-full bg-background flex items-center justify-center overflow-hidden">
                <span className="font-bold text-xs text-primary">JD</span>
              </div>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 scroll-smooth custom-scrollbar">
          {/* Breadcrumbs & Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
            <nav aria-label="Breadcrumb" className="flex">
              <ol className="inline-flex items-center space-x-1 md:space-x-2 text-sm">
                <li className="inline-flex items-center">
                  <a href="#" className="text-muted-foreground hover:text-foreground transition-colors p-1 hover:bg-muted rounded-md">
                    <Home size={16} />
                  </a>
                </li>
                <li>
                  <div className="flex items-center">
                    <ChevronRight size={14} className="text-muted-foreground/50 mx-1" />
                    <a href="#" className="font-medium text-muted-foreground hover:text-foreground transition-colors">Movies</a>
                  </div>
                </li>
                <li aria-current="page">
                  <div className="flex items-center">
                    <ChevronRight size={14} className="text-muted-foreground/50 mx-1" />
                    <span className="font-semibold text-foreground bg-muted/50 px-2 py-0.5 rounded-md">Action</span>
                  </div>
                </li>
              </ol>
            </nav>

            {/* View Toggles & Sorting */}
            <div className="flex items-center gap-2">
              <div className="flex bg-muted/30 rounded-lg p-1 border border-border/50">
                <button 
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'grid' ? 'bg-background shadow-sm text-primary ring-1 ring-border/50' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                >
                  <Grid size={16} />
                </button>
                <button 
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'list' ? 'bg-background shadow-sm text-primary ring-1 ring-border/50' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                >
                  <List size={16} />
                </button>
              </div>
              <div className="h-6 w-px bg-border/50 mx-1"></div>
              <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors border border-transparent hover:border-border/50">
                <Filter size={18} />
              </button>
              <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors border border-transparent hover:border-border/50">
                <Info size={18} />
              </button>
            </div>
          </div>

          {/* Folders Section */}
          <section className="mb-8">
            <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground/70 mb-4 px-1 flex items-center gap-2">
              <FolderOpen size={14} /> Folders
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              <FolderCard label="2023 Releases" items="12 items" />
              <FolderCard label="Classics" items="45 items" />
              <FolderCard label="Shared with Me" items="8 items" shared />
              <FolderCard label="Documents" items="156 items" />
            </div>
          </section>

          {/* Files Section */}
          <section>
            <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground/70 mb-4 px-1 flex items-center gap-2">
              <FileText size={14} /> Files
            </h2>
            
            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                <Link href="/video/1">
                  <FileCard 
                    type="video" 
                    name="Interstellar_2014_1080p.mp4" 
                    size="2.4 GB" 
                    date="Today"
                    format="MP4"
                    color="bg-purple-500"
                  />
                </Link>
                <FileCard 
                  type="image" 
                  name="Vacation_Maui.jpg" 
                  size="4.2 MB" 
                  date="Yesterday"
                  format="JPG"
                  color="bg-pink-500"
                />
                <FileCard 
                  type="pdf" 
                  name="Project_Specs_v2.pdf" 
                  size="1.2 MB" 
                  date="2 days ago"
                  format="PDF"
                  color="bg-red-500"
                />
                <FileCard 
                  type="zip" 
                  name="Source_Code_Backup.zip" 
                  size="450 MB" 
                  date="Last week"
                  format="ZIP"
                  color="bg-amber-500"
                />
                 <Link href="/video/2">
                  <FileCard 
                    type="video" 
                    name="Blade_Runner_Final.mkv" 
                    size="8.1 GB" 
                    date="Last Month"
                    format="MKV"
                    color="bg-blue-500"
                  />
                 </Link>
              </div>
            ) : (
               <div className="bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm">
                 <table className="w-full text-left text-sm">
                   <thead className="bg-muted/30 text-xs uppercase font-medium text-muted-foreground border-b border-border/50">
                     <tr>
                       <th className="px-6 py-3 w-10"></th>
                       <th className="px-6 py-3 cursor-pointer hover:text-primary transition-colors">Name</th>
                       <th className="px-6 py-3 cursor-pointer hover:text-primary transition-colors">Size</th>
                       <th className="px-6 py-3 cursor-pointer hover:text-primary transition-colors">Date</th>
                       <th className="px-6 py-3 text-right">Action</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-border/30">
                     <ListRow name="Meeting_Notes_Oct.docx" size="24 KB" date="Oct 24, 2023" type="doc" />
                     <ListRow name="Budget_2024.xlsx" size="1.8 MB" date="Oct 22, 2023" type="sheet" />
                     <ListRow name="Project_Proposal.pdf" size="4.5 MB" date="Oct 20, 2023" type="pdf" />
                   </tbody>
                 </table>
               </div>
            )}
          </section>
        </div>
      </main>

      {/* Upload Progress Modal */}
      <UploadProgressModal open={showUploadModal} onOpenChange={setShowUploadModal} />
    </div>
  );
};

// --- Sub-components ---

const SidebarItem = ({ icon: Icon, label, active, badge, alert }: any) => (
  <a href="#" className={`flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all group relative overflow-hidden ${active ? 'bg-sidebar-accent text-foreground shadow-sm ring-1 ring-border/50' : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground'}`}>
    {active && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-primary rounded-r-full"></div>}
    <Icon size={18} className={`transition-colors ${active ? 'text-primary' : alert ? 'text-amber-500' : 'text-muted-foreground group-hover:text-foreground'}`} />
    <span>{label}</span>
    {badge && (
      <span className="ml-auto text-[10px] bg-muted text-muted-foreground font-mono px-1.5 py-0.5 rounded border border-border/50 shadow-sm">{badge}</span>
    )}
  </a>
);

const FolderCard = ({ label, items, shared }: any) => (
  <div className="group relative bg-card border border-border/50 hover:border-primary/50 rounded-xl p-4 cursor-pointer transition-all hover:shadow-lg hover:shadow-primary/5 hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm ring-1 ring-transparent hover:ring-primary/20">
    <div className="flex items-center justify-between mb-3">
      <div className={`p-2.5 rounded-lg ${shared ? 'bg-indigo-500/10 text-indigo-500' : 'bg-primary/10 text-primary'}`}>
        {shared ? <Users size={20} /> : <FolderOpen size={20} fill="currentColor" fillOpacity={0.2} />}
      </div>
      <button className="opacity-0 group-hover:opacity-100 p-1 hover:bg-muted rounded-md transition-all text-muted-foreground hover:text-foreground">
        <MoreVertical size={16} />
      </button>
    </div>
    <p className="text-sm font-medium text-card-foreground truncate">{label}</p>
    <p className="text-xs text-muted-foreground mt-1 font-mono">{items}</p>
  </div>
);

const FileCard = ({ type, name, size, date, format, color }: any) => {
  let Icon = File;
  if (type === 'video') Icon = Video;
  if (type === 'image') Icon = ImageIcon;
  if (type === 'pdf') Icon = FileText;
  if (type === 'zip') Icon = FolderOpen; // Generic archive

  return (
    <div className="group bg-card border border-border/50 rounded-xl overflow-hidden hover:shadow-xl hover:shadow-primary/5 transition-all duration-300 flex flex-col hover:-translate-y-1 ring-1 ring-transparent hover:ring-primary/20 cursor-pointer h-full">
      <div className={`relative h-36 flex items-center justify-center overflow-hidden group-hover:brightness-110 transition-all ${type === 'video' ? 'bg-black' : 'bg-muted/30'}`}>
        
        {type === 'video' ? (
           <>
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-900/40 to-purple-900/40 opacity-50"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-12 h-12 bg-white/10 backdrop-blur-md border border-white/20 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg">
                 <PlayCircle size={24} className="text-white ml-1" />
              </div>
            </div>
           </>
        ) : (
          <div className={`text-opacity-80 ${color.replace('bg-', 'text-')}`}>
             {type === 'image' && <ImageIcon size={48} strokeWidth={1} />}
             {type === 'pdf' && <FileText size={48} strokeWidth={1} />}
             {type === 'zip' && <FolderOpen size={48} strokeWidth={1} />}
          </div>
        )}

        <div className="absolute top-2 left-2">
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${type === 'video' ? 'bg-black/50 text-white border-white/10' : 'bg-background/80 text-foreground border-border'} backdrop-blur-md border uppercase shadow-sm`}>
            {format}
          </span>
        </div>
        
        {/* Selection Checkbox */}
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
           <div className="w-5 h-5 rounded border border-white/50 bg-black/20 hover:bg-primary hover:border-primary transition-colors"></div>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-medium text-foreground truncate group-hover:text-primary transition-colors" title={name}>{name}</h3>
            <p className="text-xs text-muted-foreground mt-1 font-mono">{size} • {date}</p>
          </div>
          <button className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity">
            <MoreVertical size={16} />
          </button>
        </div>
        
        {type === 'video' && (
           <button className="mt-3 w-full py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-semibold hover:bg-primary hover:text-primary-foreground transition-all flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transform translate-y-2 group-hover:translate-y-0 duration-300">
             <Share2 size={12} /> Stream
           </button>
        )}
      </div>
    </div>
  );
};

const ListRow = ({ name, size, date, type }: any) => {
   let Icon = FileText;
   let colorClass = "text-muted-foreground";
   if (type === 'doc') { Icon = FileText; colorClass = "text-blue-500"; }
   if (type === 'sheet') { Icon = Table; colorClass = "text-emerald-500"; }
   if (type === 'pdf') { Icon = File; colorClass = "text-red-500"; }

   return (
    <tr className="hover:bg-muted/30 transition-colors group cursor-pointer">
      <td className="px-6 py-4">
        <div className={`p-2 rounded-lg bg-muted/50 w-fit ${colorClass}`}>
           <Icon size={18} />
        </div>
      </td>
      <td className="px-6 py-4 font-medium text-foreground group-hover:text-primary transition-colors">
        {name}
      </td>
      <td className="px-6 py-4 font-mono text-xs text-muted-foreground">{size}</td>
      <td className="px-6 py-4 text-xs text-muted-foreground">{date}</td>
      <td className="px-6 py-4 text-right">
        <button className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors opacity-0 group-hover:opacity-100">
          <MoreHorizontal size={18} />
        </button>
      </td>
    </tr>
   );
};

export default FileManagerDashboard;
