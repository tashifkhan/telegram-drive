'use client';

import React, { useState } from 'react';
import { 
  X, Minus, Cloud, FileText, CheckCircle, Eye, Film, 
  Pause, Play, AlertCircle, FolderArchive, Image as ImageIcon, 
  Clock, Activity, Maximize2 
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"

interface UploadProgressModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const UploadProgressModal = ({ open, onOpenChange }: UploadProgressModalProps) => {
  const [isMinimized, setIsMinimized] = useState(false);

  // If minimized, we show a small floating trigger instead of the full dialog
  // This logic mimics the "minimized" state, but standard Dialogs usually close.
  // For this UX, if "minimized", we essentially close the dialog but show a toaster/floating widget.
  // However, the prompt asked to use Shadcn Dialog for the main modal.
  // We'll treat "minimize" as closing the modal but keeping a state in the parent or showing a separate widget.
  // For simplicity here, if minimized, we'll render the floating widget *outside* the Dialog.

  if (isMinimized && open) {
      return (
          <div className="fixed bottom-6 right-6 z-50 bg-card border border-border rounded-xl shadow-2xl shadow-black/20 p-4 flex items-center gap-4 animate-in slide-in-from-bottom-5 cursor-pointer hover:scale-105 transition-transform" onClick={() => setIsMinimized(false)}>
              <div className="relative">
                 <div className="w-10 h-10 rounded-full border-4 border-muted flex items-center justify-center text-xs font-bold text-primary">62%</div>
                 <svg className="absolute top-0 left-0 w-10 h-10 -rotate-90">
                     <circle cx="20" cy="20" r="18" stroke="currentColor" strokeWidth="4" fill="transparent" className="text-primary" strokeDasharray="113" strokeDashoffset="42" strokeLinecap="round" />
                 </svg>
              </div>
              <div>
                  <h3 className="text-sm font-bold text-foreground">Uploading 4 files</h3>
                  <p className="text-xs text-muted-foreground font-mono">8.4 MB/s • 3m rem</p>
              </div>
          </div>
      )
  }

  return (
    <Dialog open={open && !isMinimized} onOpenChange={onOpenChange}>
      <DialogContent 
        className="max-w-2xl p-0 gap-0 overflow-hidden border-border/50 shadow-2xl"
        onMinimize={() => setIsMinimized(true)}
      >
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-border/50 flex items-center justify-between bg-muted/20">
          <div>
            <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg text-primary">
                 <Cloud size={20} />
              </div>
              Upload Queue
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-1 ml-11 font-medium">
              4 active uploads • 1 pending
            </DialogDescription>
          </div>
          {/* Custom controls removed here since they are now in the DialogContent wrapper */}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 max-h-[60vh] custom-scrollbar bg-background/50">
          
          {/* Item 1: Completed / Deduplicated */}
          <div className="bg-emerald-500/5 rounded-xl p-4 border border-emerald-500/20 relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-emerald-500/5 to-transparent -translate-x-full animate-[shimmer_3s_infinite]"></div>
            <div className="relative z-10 flex items-center gap-4">
              <div className="relative w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0 text-emerald-500 ring-1 ring-emerald-500/20">
                <FileText size={24} strokeWidth={1.5} />
                <div className="absolute -bottom-1 -right-1 bg-card rounded-full p-0.5 shadow-sm border border-emerald-500/20">
                  <CheckCircle size={14} className="text-emerald-500 fill-emerald-500/20" />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start mb-1">
                  <div>
                    <h3 className="font-semibold text-foreground text-sm truncate pr-4">Company_Brand_Guidelines_v3.pdf</h3>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 mt-0.5">
                      <CheckCircle size={12} />
                      File already exists (Deduplicated)
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-emerald-500 hover:bg-emerald-500/10" title="View File">
                    <Eye size={18} />
                  </Button>
                </div>
                <div className="flex justify-between items-center text-xs mt-2">
                  <span className="text-muted-foreground">Link created instantly</span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 font-bold text-[10px] uppercase tracking-wide border border-emerald-500/20">Instant Upload</span>
                </div>
              </div>
            </div>
          </div>

          {/* Item 2: Active Upload */}
          <div className="bg-card rounded-xl p-4 border border-border/50 group relative overflow-hidden shadow-sm">
            <div className="relative z-10 flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0 text-indigo-500 ring-1 ring-indigo-500/20">
                <Film size={24} strokeWidth={1.5} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-semibold text-foreground text-sm truncate pr-4" title="vacation_footage_2023_4k.mp4">vacation_footage_2023_4k.mp4</h3>
                    <p className="text-xs text-muted-foreground font-mono">1.2 GB • TUS Protocol</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7" title="Pause">
                      <Pause size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 hover:text-red-500 hover:bg-red-500/10" title="Cancel">
                      <X size={14} />
                    </Button>
                  </div>
                </div>
                
                {/* Visual Chunk Progress */}
                <div className="mb-2 space-y-1">
                  <Progress value={75} className="h-1.5" />
                  <div className="flex gap-0.5 h-1 w-full opacity-50">
                    {[...Array(12)].map((_, i) => <div key={i} className={`flex-1 h-full rounded-full ${i < 9 ? 'bg-primary' : 'bg-muted'}`}></div>)}
                  </div>
                </div>

                <div className="flex justify-between items-center text-xs">
                  <span className="text-primary font-bold">Uploading Chunk 9/12</span>
                  <div className="flex gap-4 text-muted-foreground font-mono">
                    <span className="flex items-center gap-1"><Activity size={12} /> 8.4 MB/s</span>
                    <span className="flex items-center gap-1"><Clock size={12} /> 45s rem</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Item 3: Another Active */}
          <div className="bg-card rounded-xl p-4 border border-border/50 relative">
            <div className="relative z-10 flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-orange-500/10 flex items-center justify-center shrink-0 text-orange-500 ring-1 ring-orange-500/20">
                <FolderArchive size={24} strokeWidth={1.5} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-semibold text-foreground text-sm truncate pr-4">project_assets_backup.zip</h3>
                    <p className="text-xs text-muted-foreground font-mono">450 MB • TUS Protocol</p>
                  </div>
                  <div className="flex items-center gap-1">
                     <Button variant="ghost" size="icon" className="h-7 w-7" title="Pause">
                      <Pause size={14} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 hover:text-red-500 hover:bg-red-500/10" title="Cancel">
                      <X size={14} />
                    </Button>
                  </div>
                </div>
                <div className="mb-2">
                  <Progress value={15} className="h-1.5" />
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-primary font-medium">Starting...</span>
                  <div className="flex gap-4 text-muted-foreground font-mono">
                    <span className="flex items-center gap-1"><Clock size={12} /> 3m 12s rem</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

           {/* Item 4: Pending */}
           <div className="bg-muted/30 rounded-xl p-4 border border-dashed border-border opacity-70 hover:opacity-100 transition-opacity">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center shrink-0 text-muted-foreground">
                <FileText size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="font-medium text-foreground/80 text-sm truncate">Quarterly_Report_Q3.pdf</h3>
                    <p className="text-xs text-muted-foreground font-mono">2.4 MB • Waiting for queue...</p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-7 w-7 hover:text-red-500" title="Remove">
                    <X size={14} />
                  </Button>
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Global Footer */}
        <div className="bg-muted/30 px-6 py-4 border-t border-border/50 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Global Progress</span>
            <span className="text-sm font-black text-primary font-mono">62%</span>
          </div>
          <Progress value={62} className="h-2 mb-4" />
          
          <div className="flex justify-end gap-3">
            <Button 
                variant="outline" 
                onClick={() => setIsMinimized(true)}
            >
                Hide to Background
            </Button>
            <Button>
                Cancel All
            </Button>
          </div>
        </div>

      </DialogContent>
    </Dialog>
  );
};

export default UploadProgressModal;
