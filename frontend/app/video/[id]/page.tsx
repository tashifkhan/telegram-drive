'use client';

import React from 'react';
import { 
  ArrowLeft, Search, Bell, Cloud, Play, Volume2, Maximize, 
  Settings, MoreVertical, Link as LinkIcon, Download, Calendar, 
  HardDrive, FileVideo, FolderOpen, PlayCircle, Music, Film, Monitor
} from 'lucide-react';

const VideoPlayer = () => {
  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground font-sans selection:bg-primary/20 selection:text-primary">
      
      {/* Top Navigation Bar */}
      <header className="h-16 border-b border-border/50 bg-background/80 backdrop-blur-md flex items-center justify-between px-6 z-20 shrink-0 sticky top-0">
        <div className="flex items-center gap-4">
          <button className="p-2 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft size={20} />
          </button>
          
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground shadow-lg shadow-primary/20">
              <Cloud size={16} fill="currentColor" />
            </div>
            <h1 className="font-serif font-bold text-lg hidden sm:block">Telegram Drive</h1>
          </div>

          <div className="h-6 w-px bg-border/50 mx-2 hidden md:block"></div>

          <nav className="hidden md:flex items-center text-sm font-medium">
            <a href="#" className="text-muted-foreground hover:text-primary transition-colors">My Cloud</a>
            <span className="mx-2 text-muted-foreground/40">/</span>
            <a href="#" className="text-muted-foreground hover:text-primary transition-colors">Vacation 2023</a>
            <span className="mx-2 text-muted-foreground/40">/</span>
            <span className="text-foreground bg-muted/50 px-2 py-0.5 rounded-md">drone_footage_beach.mp4</span>
          </nav>
        </div>

        <div className="flex items-center gap-3">
           <button className="p-2 text-muted-foreground hover:text-foreground transition-colors">
              <Search size={20} />
           </button>
           <button className="p-2 text-muted-foreground hover:text-foreground transition-colors relative">
              <Bell size={20} />
              <span className="absolute top-2 right-2 w-2 h-2 bg-primary rounded-full ring-2 ring-background"></span>
           </button>
           <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-blue-600 ml-2 border border-border shadow-sm p-0.5">
             <div className="w-full h-full rounded-full bg-background flex items-center justify-center font-bold text-xs text-primary">JD</div>
           </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex flex-1 overflow-hidden">
        
        {/* Left: Video Player & Info */}
        <main className="flex-1 flex flex-col overflow-y-auto relative custom-scrollbar">
          
          {/* Video Player Container */}
          <div className="w-full bg-black aspect-video relative group flex items-center justify-center overflow-hidden shadow-2xl">
            {/* Ambient Glow */}
            <div className="absolute -inset-10 bg-primary/20 blur-3xl opacity-20 group-hover:opacity-40 transition-opacity duration-1000 pointer-events-none"></div>
            
            {/* Background Placeholder */}
            <div className="absolute inset-0 bg-neutral-900 opacity-80 flex items-center justify-center">
               <Film size={64} className="text-white/10" />
            </div>

            {/* Overlay Gradient */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20 pointer-events-none"></div>

            {/* Big Play Button */}
            <button className="w-20 h-20 bg-primary/90 hover:bg-primary text-white rounded-full flex items-center justify-center transform hover:scale-110 transition-all shadow-[0_0_30px_rgba(var(--primary),0.5)] backdrop-blur-sm z-10 group/btn border border-white/20">
              <Play size={40} className="ml-2 fill-current" />
            </button>

            {/* Controls Bar (Bottom) */}
            <div className="absolute bottom-0 left-0 right-0 p-6 transition-transform duration-300 translate-y-2 group-hover:translate-y-0 opacity-0 group-hover:opacity-100">
               {/* Progress Bar */}
               <div className="w-full h-1.5 bg-white/20 rounded-full mb-4 cursor-pointer relative group/progress hover:h-2 transition-all">
                  <div className="absolute top-0 left-0 h-full w-[35%] bg-primary rounded-full relative shadow-[0_0_10px_rgba(var(--primary),0.8)]">
                     <div className="absolute right-0 top-1/2 transform -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow-lg opacity-0 group-hover/progress:opacity-100 transition-opacity scale-0 group-hover/progress:scale-100"></div>
                  </div>
               </div>
               
               <div className="flex items-center justify-between text-white">
                  <div className="flex items-center gap-6">
                     <button className="hover:text-primary transition-colors transform active:scale-95"><Play size={24} fill="currentColor" /></button>
                     <div className="flex items-center gap-2 group/vol">
                        <button className="hover:text-primary transition-colors"><Volume2 size={24} /></button>
                        <div className="w-0 overflow-hidden group-hover/vol:w-24 transition-all duration-300">
                           <div className="w-20 h-1 bg-white/30 rounded-full ml-2">
                              <div className="w-[60%] h-full bg-white rounded-full"></div>
                           </div>
                        </div>
                     </div>
                     <span className="text-xs font-mono font-medium opacity-80 bg-black/50 px-2 py-1 rounded">04:23 / 12:45</span>
                  </div>
                  <div className="flex items-center gap-4">
                     <button className="hover:text-primary transition-colors"><Settings size={20} /></button>
                     <button className="hover:text-primary transition-colors"><Maximize size={20} /></button>
                  </div>
               </div>
            </div>
          </div>

          {/* Metadata & Actions Section */}
          <div className="p-8 max-w-5xl mx-auto w-full">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-8">
               {/* Title & Meta */}
               <div>
                  <h2 className="text-2xl font-bold text-foreground mb-2 leading-tight tracking-tight">drone_footage_beach_4k.mp4</h2>
                  <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                     <span className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-muted/50 border border-border/50 font-mono text-xs">
                        <Calendar size={12} /> Oct 24, 2023
                     </span>
                     <span className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-muted/50 border border-border/50 font-mono text-xs">
                        <HardDrive size={12} /> 1.4 GB
                     </span>
                     <span className="bg-primary/10 text-primary px-2 py-1 rounded-md text-xs font-bold uppercase border border-primary/20 tracking-wider">MP4</span>
                     <span className="bg-muted text-muted-foreground px-2 py-1 rounded-md text-xs font-bold uppercase border border-border/50">H.264</span>
                  </div>
               </div>

               {/* Primary Actions */}
               <div className="flex items-center gap-3 shrink-0">
                  <button className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-card border border-border hover:bg-muted text-foreground transition-all font-medium text-sm shadow-sm hover:shadow">
                     <LinkIcon size={16} />
                     Copy Stream Link
                  </button>
                  <button className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground transition-all font-medium text-sm shadow-lg shadow-primary/25 border border-primary/20 active:scale-95">
                     <Download size={16} />
                     Download File
                  </button>
               </div>
            </div>

            <div className="h-px bg-border/50 w-full mb-8"></div>

            {/* Additional File Info */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
               <div className="md:col-span-2 space-y-4">
                  <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                     <FileVideo size={18} className="text-primary" /> Description
                  </h3>
                  <p className="text-muted-foreground leading-relaxed text-sm p-4 bg-muted/20 rounded-xl border border-border/50">
                     Raw footage from the DJI Mini 3 Pro flight over the northern coast. Includes shots of the lighthouse and the cliffside. Color grading has not been applied yet. Captured in D-Cinelike profile.
                  </p>
               </div>
               
               <div className="bg-card rounded-xl border border-border/50 p-5 h-fit shadow-sm">
                  <h3 className="text-sm font-bold text-foreground uppercase tracking-wider mb-4 border-b border-border/50 pb-2">Properties</h3>
                  <div className="space-y-3 font-mono text-sm">
                     <Property label="Resolution" value="3840 x 2160" />
                     <Property label="Frame Rate" value="60 fps" />
                     <Property label="Bitrate" value="120 Mbps" />
                     <Property label="Audio" value="AAC Stereo" />
                     <Property label="Duration" value="12m 45s" />
                  </div>
               </div>
            </div>
          </div>
        </main>

        {/* Right Sidebar: Playlist */}
        <aside className="w-80 bg-card border-l border-border/50 flex flex-col shrink-0 hidden xl:flex z-10 shadow-xl shadow-black/5">
           <div className="p-5 border-b border-border/50 flex justify-between items-center bg-muted/20">
              <h3 className="font-bold text-foreground flex items-center gap-2">
                 <FolderOpen size={16} className="text-primary" /> In this folder
              </h3>
              <span className="text-[10px] font-bold bg-muted text-muted-foreground px-2 py-1 rounded border border-border uppercase tracking-wide">12 Files</span>
           </div>

           <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
              <PlaylistItem active title="drone_footage_beach.mp4" size="1.4 GB" duration="12:45" />
              <PlaylistItem title="concert_clip_01.mov" size="240 MB" duration="03:12" />
              <PlaylistItem title="office_tour_v2.mp4" size="890 MB" duration="15:45" />
              <PlaylistItem title="podcast_episode_4.mp3" size="45 MB" duration="04:20" type="audio" />
              <PlaylistItem title="hiking_trip_part1.mkv" size="1.1 GB" duration="08:30" />
              <PlaylistItem title="project_demo_final.mp4" size="2.2 GB" duration="22:10" />
           </div>

           <div className="p-4 border-t border-border/50 bg-muted/20">
              <button className="w-full py-2.5 px-3 rounded-xl border border-border bg-card text-muted-foreground text-sm font-medium hover:bg-muted hover:text-foreground transition-colors flex items-center justify-center gap-2 shadow-sm">
                 <FolderOpen size={16} />
                 View Full Folder
              </button>
           </div>
        </aside>
      </div>
    </div>
  );
};

// --- Sub-components ---

const Property = ({ label, value }: any) => (
   <div className="flex justify-between items-center">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="text-foreground font-medium">{value}</span>
   </div>
);

const PlaylistItem = ({ title, size, duration, active, type }: any) => (
   <div className={`flex gap-3 p-2.5 rounded-xl cursor-pointer transition-all group border ${active ? 'bg-primary/5 border-primary/20 shadow-sm' : 'hover:bg-muted border-transparent hover:border-border/50'}`}>
      <div className={`relative w-24 h-16 rounded-lg overflow-hidden shrink-0 ${active ? 'ring-2 ring-primary/50' : ''}`}>
         {type === 'audio' ? (
             <div className="w-full h-full bg-gradient-to-br from-purple-500/20 to-indigo-500/20 flex items-center justify-center text-indigo-500">
                <Music size={24} />
             </div>
         ) : (
            <div className="w-full h-full bg-muted flex items-center justify-center text-muted-foreground">
                <Film size={24} className="opacity-50" />
            </div>
         )}
         
         <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity">
            <PlayCircle size={20} className="text-white drop-shadow-md" />
         </div>
         <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-mono px-1 rounded-sm backdrop-blur-sm">{duration}</span>
      </div>
      
      <div className="flex flex-col justify-center min-w-0 flex-1">
         <h4 className={`text-sm font-medium truncate transition-colors ${active ? 'text-primary' : 'text-foreground group-hover:text-primary'}`}>{title}</h4>
         <p className="text-[10px] text-muted-foreground mt-1 font-mono">{active ? 'Playing • ' : ''}{size}</p>
      </div>
      
      {active && (
          <div className="flex items-center pr-1">
             <div className="flex gap-0.5 items-end h-3">
                 <div className="w-0.5 bg-primary animate-[bounce_1s_infinite] h-full"></div>
                 <div className="w-0.5 bg-primary animate-[bounce_1.2s_infinite] h-[60%]"></div>
                 <div className="w-0.5 bg-primary animate-[bounce_0.8s_infinite] h-[80%]"></div>
             </div>
          </div>
      )}
   </div>
);

export default VideoPlayer;
