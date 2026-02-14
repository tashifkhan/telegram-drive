'use client';

import React, { useState, useEffect } from 'react';
import { 
  Search, Plus, HardDrive, Users, Clock, Star, Trash2, 
  Cloud, Settings, Grid, List, ArrowDown, 
  MoreVertical, Folder, FileText, Image as ImageIcon, Film, 
  File, ChevronRight, Moon, Sun, 
  Send, Radio, Bot, MessageCircle, Link, DownloadCloud, Eye,
  Command, Activity, Shield, Zap
} from 'lucide-react';

const TelegramDrive = () => {
  // --- State ---
  const [currentView, setCurrentView] = useState<'grid' | 'list'>('grid');
  const [activeTab, setActiveTab] = useState('My Cloud');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDarkMode, setIsDarkMode] = useState(true); 
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  
  // Navigation State
  const [currentFolderId, setCurrentFolderId] = useState('root');
  const [breadcrumbs, setBreadcrumbs] = useState([{ id: 'root', name: 'My Cloud' }]);

  // --- Mock Data: Simulating the Backend DB ---
  const [files, setFiles] = useState([
    // Root Level (Virtual Folders)
    { 
      id: '1', parentId: 'root', name: 'Movies & Series', 
      type: 'folder', icon: Folder, color: 'text-indigo-500',
      source: 'virtual', size: '-', items: 12
    },
    { 
      id: '2', parentId: 'root', name: 'Work Backups', 
      type: 'folder', icon: Folder, color: 'text-emerald-500',
      source: 'virtual', size: '-', items: 8
    },
    { 
      id: '3', parentId: 'root', name: 'Saved Messages', 
      type: 'folder', icon: Folder, color: 'text-blue-500',
      source: 'virtual', size: '-', items: 154
    },
    { 
      id: '4', parentId: 'root', name: 'Design Assets', 
      type: 'folder', icon: Folder, color: 'text-pink-500',
      source: 'virtual', size: '-', items: 43
    },

    // Inside 'Movies & Series' (id: 1)
    { 
      id: '11', parentId: '1', name: 'Dune_Part_Two_2024_4K.mkv', 
      type: 'video', icon: Film, color: 'text-violet-500',
      source: '@4K_Movies_Hub', messageId: 8842, 
      size: '14.2 GB', lastModified: 'Oct 24, 2023', cached: true
    },
    { 
      id: '12', parentId: '1', name: 'Oppenheimer_1080p.mp4', 
      type: 'video', icon: Film, color: 'text-violet-500',
      source: '@Cinema_Archive', messageId: 1205, 
      size: '4.2 GB', lastModified: 'Oct 22, 2023', cached: false
    },

    // Inside 'Work Backups' (id: 2)
    { 
      id: '21', parentId: '2', name: 'Project_Alpha_Assets.zip', 
      type: 'archive', icon: File, color: 'text-amber-500',
      source: '@BackupBot_01', messageId: 455, 
      size: '1.2 GB', lastModified: 'Sep 30, 2023', cached: true
    },
    { 
      id: '22', parentId: '2', name: 'Database_Dump_Oct.sql', 
      type: 'code', icon: FileText, color: 'text-emerald-500',
      source: 'Saved Messages', messageId: 9912, 
      size: '450 MB', lastModified: 'Oct 10, 2023', cached: false
    },
  ]);

  // Channels the backend is syncing with
  const syncedChannels = [
    { id: 'c1', name: 'My Private Storage', type: 'channel', status: 'syncing', size: '120GB' },
    { id: 'c2', name: 'Work Group', type: 'group', status: 'idle', size: '45GB' },
    { id: 'c3', name: 'Media Dump', type: 'channel', status: 'idle', size: '890GB' },
  ];

  // Bots in the pool
  const activeBots = [
    { name: 'Uploader_Bot_01', status: 'active', load: 45 },
    { name: 'Downloader_Bot_X', status: 'idle', load: 0 },
  ];

  // --- Helpers ---
  const currentFiles = files.filter(f => f.parentId === currentFolderId);

  const getFileIcon = (type: string, color: string) => {
    switch (type) {
      case 'folder': return <Folder className={`${color} fill-current opacity-80`} size={40} strokeWidth={1.5} />;
      case 'video': return <Film className={color} size={40} strokeWidth={1.5} />;
      case 'image': return <ImageIcon className={color} size={40} strokeWidth={1.5} />;
      case 'archive': return <File className={color} size={40} strokeWidth={1.5} />;
      case 'code': return <FileText className={color} size={40} strokeWidth={1.5} />;
      default: return <FileText className={color} size={40} strokeWidth={1.5} />;
    }
  };

  // --- Handlers ---
  const handleFileClick = (e: React.MouseEvent, fileId: string) => {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey) {
      setSelectedFileIds(prev => 
        prev.includes(fileId) ? prev.filter(id => id !== fileId) : [...prev, fileId]
      );
    } else {
      setSelectedFileIds([fileId]);
    }
  };

  const handleFileDoubleClick = (file: any) => {
    if (file.type === 'folder') {
      setCurrentFolderId(file.id);
      setBreadcrumbs(prev => [...prev, { id: file.id, name: file.name }]);
      setSelectedFileIds([]);
    }
  };

  const handleBreadcrumbClick = (index: number) => {
    const newBreadcrumbs = breadcrumbs.slice(0, index + 1);
    setBreadcrumbs(newBreadcrumbs);
    setCurrentFolderId(newBreadcrumbs[newBreadcrumbs.length - 1].id);
    setSelectedFileIds([]);
  };

  const handleBackgroundClick = () => setSelectedFileIds([]);

  return (
    // Theme wrapper
    <div className={`${isDarkMode ? 'dark' : ''} contents`}>
      <div className="flex flex-col h-screen overflow-hidden font-sans bg-background text-foreground transition-colors duration-500 selection:bg-primary/20 selection:text-primary">
        
        {/* --- HEADER --- */}
        <header className="flex items-center justify-between px-6 h-18 shrink-0 z-20 bg-background/80 backdrop-blur-xl border-b border-border/40">
          <div className="flex items-center gap-12 min-w-[240px]">
            {/* Logo */}
            <div className="flex items-center gap-3 cursor-pointer group select-none">
              <div className="relative w-10 h-10 flex items-center justify-center">
                 <div className="absolute inset-0 bg-primary/20 rounded-xl rotate-3 transition-transform group-hover:rotate-6"></div>
                 <div className="absolute inset-0 bg-primary rounded-xl -rotate-3 transition-transform group-hover:-rotate-6 flex items-center justify-center shadow-lg shadow-primary/20">
                    <Send size={20} className="text-primary-foreground ml-[-2px] mt-[2px]" />
                 </div>
              </div>
              <div className="flex flex-col">
                <h1 className="text-2xl font-serif font-bold tracking-tight text-foreground leading-none">TG Drive</h1>
                <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mt-0.5">VFS Protocol</span>
              </div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="flex-1 max-w-xl px-8">
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="text-muted-foreground/70 group-focus-within:text-primary transition-colors" size={16} />
              </div>
              <input 
                type="text"
                placeholder="Search filesystem..."
                className="w-full py-2.5 pl-11 pr-4 rounded-full bg-muted/40 hover:bg-muted/60 focus:bg-background border border-transparent focus:border-primary/20 outline-none text-sm transition-all shadow-sm focus:shadow-lg focus:shadow-primary/5 font-sans placeholder:text-muted-foreground/60"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                <kbd className="hidden sm:inline-flex h-5 items-center gap-1 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground opacity-100">
                  <span className="text-xs">⌘</span>K
                </kbd>
              </div>
            </div>
          </div>

          {/* Header Right */}
          <div className="flex items-center gap-4">
             {/* Stats Pill */}
             <div className="hidden md:flex items-center gap-3 px-4 py-1.5 rounded-full bg-muted/30 border border-border/40 backdrop-blur-sm">
                <div className="flex items-center gap-2">
                  <div className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </div>
                  <span className="text-xs font-medium text-muted-foreground font-mono">{activeBots.length} BOTS</span>
                </div>
                <div className="w-px h-3 bg-border"></div>
                <span className="text-xs font-medium text-muted-foreground font-mono">14ms</span>
             </div>

            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2.5 rounded-full hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-all hover:rotate-12 active:scale-95"
            >
              {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            
            <div className="w-9 h-9 bg-gradient-to-br from-primary to-indigo-500 rounded-full flex items-center justify-center text-primary-foreground text-sm font-bold cursor-pointer shadow-lg shadow-primary/20 ring-2 ring-background hover:scale-105 transition-transform">
              JD
            </div>
          </div>
        </header>

        {/* --- BODY --- */}
        <div className="flex flex-1 overflow-hidden">
          
          {/* --- LEFT SIDEBAR --- */}
          <nav className="w-72 flex flex-col py-6 shrink-0 bg-sidebar/50 backdrop-blur-sm border-r border-sidebar-border/50">
            <div className="px-6 mb-8">
              <button className="group relative w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-primary text-primary-foreground font-medium transition-all shadow-md hover:shadow-lg hover:bg-primary/90 active:translate-y-0.5">
                <Plus size={18} />
                <span className="font-medium">Upload Files</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar px-3 space-y-1">
              <div className="px-4 mb-2 text-[10px] font-bold text-muted-foreground uppercase tracking-widest font-mono opacity-70">Library</div>
              <SidebarItem icon={HardDrive} label="My Cloud" active={activeTab === 'My Cloud'} onClick={setActiveTab} />
              <SidebarItem icon={Clock} label="Recent Files" active={activeTab === 'Recent Files'} onClick={setActiveTab} />
              <SidebarItem icon={Star} label="Starred" active={activeTab === 'Starred'} onClick={setActiveTab} />
              <SidebarItem icon={Trash2} label="Trash" active={activeTab === 'Trash'} onClick={setActiveTab} />
              
              <div className="my-6 mx-4 border-b border-border/40" />
              
              <div className="px-4 mb-2 flex items-center justify-between group">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest font-mono opacity-70">Channels</span>
                <Settings size={12} className="text-muted-foreground cursor-pointer hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              
              <div className="space-y-0.5">
                {syncedChannels.map(channel => (
                  <div key={channel.id} className="mx-1 px-3 py-2 rounded-lg flex items-center gap-3 cursor-pointer group hover:bg-sidebar-accent/50 transition-all border border-transparent">
                    <div className={`relative w-8 h-8 rounded-md flex items-center justify-center bg-muted text-muted-foreground group-hover:text-foreground transition-colors border border-border/50`}>
                      {channel.type === 'group' ? <Users size={14} /> : <Radio size={14} />}
                      {channel.status === 'syncing' && (
                        <div className="absolute -bottom-1 -right-1 w-2.5 h-2.5 bg-background rounded-full flex items-center justify-center ring-2 ring-background">
                          <div className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse"></div>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate text-muted-foreground group-hover:text-foreground transition-colors">{channel.name}</div>
                      <div className="flex items-center justify-between mt-0.5">
                         <div className="text-[10px] text-muted-foreground font-mono opacity-50">
                           {channel.size}
                         </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="my-6 mx-4 border-b border-border/40" />
              <SidebarItem icon={Bot} label="Bot Managers" active={activeTab === 'Bot Managers'} onClick={setActiveTab} />
              <SidebarItem icon={Shield} label="Security" active={activeTab === 'Security'} onClick={setActiveTab} />
            </div>

            {/* Storage Meter */}
            <div className="mt-auto mx-4 mb-4 p-4 rounded-xl border border-border/40 bg-muted/20 relative overflow-hidden">
              <div className="flex items-center gap-2 mb-3 relative z-10">
                <div className="text-primary">
                   <Zap size={14} fill="currentColor" />
                </div>
                <span className="font-medium text-xs text-foreground/80">Storage Status</span>
              </div>
              <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden mb-3 relative z-10">
                <div className="h-full bg-primary w-[2%]"></div>
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground font-medium font-mono relative z-10">
                <span>20.4 GB Used</span>
                <span>Unlimited</span>
              </div>
            </div>
          </nav>

          {/* --- MAIN CONTENT --- */}
          <main 
            className="flex-1 flex flex-col relative bg-background"
            onClick={handleBackgroundClick}
          >
            {/* Toolbar */}
            <div className="h-16 border-b border-border/40 flex items-center justify-between px-8 shrink-0 bg-background/50 backdrop-blur-md sticky top-0 z-10">
              <div className="flex items-center gap-2">
                 <button 
                    onClick={() => handleBreadcrumbClick(-1)} // Just a mock for back
                    className="p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors mr-2"
                 >
                    <ArrowDown size={16} className="rotate-90" />
                 </button>
                 <div className="flex items-center text-sm font-medium text-muted-foreground">
                    {breadcrumbs.map((crumb, index) => (
                      <React.Fragment key={crumb.id}>
                        {index > 0 && <span className="mx-2 opacity-40">/</span>}
                        <button 
                          onClick={() => handleBreadcrumbClick(index)}
                          className={`hover:text-foreground transition-colors ${
                            index === breadcrumbs.length - 1 
                              ? 'text-foreground font-semibold px-2 py-1 bg-muted/50 rounded-md' 
                              : ''
                          }`}
                        >
                          {crumb.name}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
              </div>
              
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-lg border border-border/40">
                  <button 
                    onClick={() => setCurrentView('list')}
                    className={`p-1.5 rounded-md transition-all ${currentView === 'list' 
                      ? 'bg-background shadow-sm text-primary ring-1 ring-border/50' 
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                  >
                    <List size={16} />
                  </button>
                  <button 
                    onClick={() => setCurrentView('grid')}
                    className={`p-1.5 rounded-md transition-all ${currentView === 'grid' 
                      ? 'bg-background shadow-sm text-primary ring-1 ring-border/50' 
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                  >
                    <Grid size={16} />
                  </button>
                </div>
                <div className="w-px h-6 bg-border mx-2"></div>
                <button className="p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors">
                   <Activity size={18} />
                </button>
                <button className="p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors">
                   <MoreVertical size={18} />
                </button>
              </div>
            </div>

            {/* Filter Bar / Table Header */}
            {currentView === 'list' && (
              <div className="px-8 py-3 grid grid-cols-12 gap-4 border-b border-border/40 text-[10px] font-bold uppercase tracking-widest text-muted-foreground bg-muted/10">
                 <div className="col-span-5 pl-4 flex items-center gap-1 cursor-pointer hover:text-primary transition-colors">Name <ArrowDown size={10} /></div>
                 <div className="col-span-3">Source</div>
                 <div className="col-span-2">Size</div>
                 <div className="col-span-2 text-right pr-4">Actions</div>
              </div>
            )}

            {/* Files Area */}
            <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
              
              {currentFiles.length === 0 && (
                 <div className="h-full flex flex-col items-center justify-center opacity-40 text-muted-foreground">
                    <div className="w-32 h-32 bg-muted/50 rounded-full flex items-center justify-center mb-6">
                      <Folder size={64} strokeWidth={0.5} />
                    </div>
                    <p className="text-xl font-serif font-medium text-foreground">Empty Directory</p>
                    <p className="text-sm mt-2">Upload files or sync a Telegram channel</p>
                 </div>
              )}

              {/* Grid View */}
              {currentView === 'grid' && (
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-6">
                  {currentFiles.map((file) => {
                     const isSelected = selectedFileIds.includes(file.id);
                     return (
                      <div 
                        key={file.id}
                        onClick={(e) => handleFileClick(e, file.id)}
                        onDoubleClick={() => handleFileDoubleClick(file)}
                        className={`group relative flex flex-col rounded-2xl transition-all duration-300 cursor-pointer ${
                          isSelected
                            ? 'bg-primary/5 ring-2 ring-primary shadow-lg shadow-primary/10 scale-[1.02]' 
                            : 'bg-card hover:bg-muted/40 hover:scale-[1.02] hover:shadow-xl hover:shadow-black/5 ring-1 ring-border/40'
                        }`}
                      >
                         <div className="aspect-[5/4] flex items-center justify-center p-6 relative overflow-hidden rounded-t-2xl">
                            {/* Glow effect behind icon */}
                            <div className={`absolute inset-0 opacity-0 group-hover:opacity-20 transition-opacity duration-500 bg-gradient-to-tr from-transparent via-${file.color.split('-')[1]}-500/30 to-transparent`}></div>
                            
                            <div className="relative z-10 transition-transform duration-300 group-hover:scale-110 drop-shadow-md">
                               {getFileIcon(file.type, file.color)}
                            </div>
                            
                            {/* Cached Status */}
                            {file.type !== 'folder' && (
                              <div className={`absolute top-3 right-3 p-1 rounded-full backdrop-blur-md transition-all ${file.cached ? 'bg-emerald-500/10 text-emerald-600' : 'bg-muted/60 text-muted-foreground'}`}>
                                  {file.cached ? <DownloadCloud size={10} /> : <Cloud size={10} />}
                              </div>
                            )}
                         </div>

                         <div className="p-4 pt-2">
                           <div className="text-sm font-medium truncate mb-1.5 text-foreground leading-tight">{file.name}</div>
                           <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                              <span>
                                 {file.type === 'folder' ? `${file.items} items` : file.size}
                              </span>
                              {/* @ts-ignore */}
                              {file.sourceChannel && <div className="flex items-center gap-1 opacity-50"><MessageCircle size={10} /></div>}
                           </div>
                         </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* List View */}
              {currentView === 'list' && (
                <div className="flex flex-col gap-2">
                   {currentFiles.map((file) => {
                     const isSelected = selectedFileIds.includes(file.id);
                     return (
                      <div 
                        key={file.id}
                        onClick={(e) => handleFileClick(e, file.id)}
                        onDoubleClick={() => handleFileDoubleClick(file)}
                        className={`grid grid-cols-12 items-center px-4 py-3 rounded-xl cursor-pointer transition-all duration-200 border ${
                          isSelected
                            ? 'bg-primary/5 border-primary/50 shadow-sm' 
                            : 'bg-card border-transparent hover:bg-muted/40 hover:border-border/60 hover:shadow-sm'
                        }`}
                      >
                        <div className="col-span-5 flex items-center gap-4 min-w-0">
                           <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isSelected ? 'bg-background' : 'bg-muted/40'}`}>
                             {file.type === 'folder' 
                                ? <Folder size={20} className={file.color} fill="currentColor" fillOpacity={0.2} />
                                : file.type === 'video' ? <Film size={20} className={file.color} />
                                : <File size={20} className={file.color} />
                             }
                           </div>
                           <div className="min-w-0 flex flex-col gap-0.5">
                             <span className={`text-sm font-medium truncate ${isSelected ? 'text-primary' : 'text-foreground'}`}>{file.name}</span>
                             <span className="text-[10px] text-muted-foreground md:hidden">{file.size}</span>
                           </div>
                        </div>

                        <div className="col-span-3 text-xs flex items-center gap-2 min-w-0">
                           {file.source === 'virtual' ? (
                              <span className="px-2 py-0.5 rounded-md bg-muted/50 text-muted-foreground text-[10px] font-mono">Virtual</span>
                           ) : (
                             <div className="flex items-center gap-1.5 text-blue-500 hover:text-blue-600 transition-colors">
                                <Send size={12} />
                                <span className="truncate font-medium cursor-pointer hover:underline text-[11px]">
                                   {file.source}
                                </span>
                             </div>
                           )}
                        </div>

                        <div className="col-span-2 text-xs font-mono text-muted-foreground">
                          {file.size}
                        </div>

                        <div className="col-span-2 flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                           <ActionBtn icon={Eye} />
                           <ActionBtn icon={Link} />
                           <ActionBtn icon={MoreVertical} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

// Sub-components
const SidebarItem = ({ icon: Icon, label, active, onClick }: { icon: any, label: string, active: boolean, onClick: (label: string) => void }) => (
  <button
    onClick={() => onClick(label)}
    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 group ${
      active 
        ? 'bg-sidebar-accent text-foreground shadow-sm ring-1 ring-border/50'
        : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground'
    }`}
  >
    <Icon size={18} className={`transition-colors ${active ? 'text-primary' : 'text-muted-foreground/70 group-hover:text-foreground'}`} />
    <span>{label}</span>
  </button>
);

const ActionBtn = ({ icon: Icon }: { icon: any }) => (
  <button className="p-2 rounded-lg hover:bg-background border border-transparent hover:border-border shadow-sm text-muted-foreground hover:text-foreground transition-all">
    <Icon size={14} />
  </button>
);

export default TelegramDrive;
