'use client';

import React, { useState } from 'react';
import { 
  Cloud, LayoutDashboard, Folder, Shield, History, Settings, 
  Menu, Home, Save, RefreshCw, Plus, MoreVertical, 
  Bot, User, Trash2, ToggleRight, CheckCircle, Database, 
  Search, Server, Wrench, Power, ArrowRight, Activity, 
  AlertTriangle, Lock
} from 'lucide-react';

const AdminSettings = () => {
  return (
    <div className="flex min-h-screen bg-background text-foreground font-sans selection:bg-primary/20 selection:text-primary">
      
      {/* Sidebar */}
      <aside className="w-72 bg-card border-r border-border hidden md:flex flex-col fixed h-full z-20 shadow-xl shadow-black/5">
        <div className="h-18 flex items-center px-6 border-b border-border/50">
          <div className="flex items-center gap-3 text-primary font-bold text-xl font-serif tracking-tight">
            <div className="p-1.5 bg-primary/10 rounded-lg">
                <Cloud size={24} />
            </div>
            <span>TG Drive <span className="text-xs font-sans font-normal text-muted-foreground ml-1">Admin</span></span>
          </div>
        </div>
        
        <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto custom-scrollbar">
          <NavItem icon={LayoutDashboard} label="Dashboard" />
          <NavItem icon={Folder} label="Files Explorer" />
          <NavItem icon={Settings} label="Admin Settings" active />
          <NavItem icon={Shield} label="Access Control" />
          <NavItem icon={History} label="Audit Logs" />
          
          <div className="my-6 border-b border-border/50 mx-2"></div>
          <div className="px-4 mb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70">System</div>
          <NavItem icon={Database} label="Database" />
          <NavItem icon={Server} label="Nodes" />
        </nav>

        <div className="p-4 border-t border-border/50 bg-muted/20">
          <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-card border border-border/50 shadow-sm">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold ring-2 ring-background">
                AD
            </div>
            <div className="flex flex-col overflow-hidden">
              <span className="text-sm font-bold truncate">Admin User</span>
              <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wide">Super Admin</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:ml-72 min-h-screen flex flex-col bg-background/50 backdrop-blur-sm">
        {/* Header */}
        <header className="h-18 bg-background/80 backdrop-blur-md border-b border-border/50 flex items-center justify-between px-8 sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <button className="md:hidden text-muted-foreground hover:text-foreground">
              <Menu size={24} />
            </button>
            <nav className="flex items-center text-sm font-medium text-muted-foreground">
              <a href="#" className="hover:text-primary transition-colors flex items-center gap-1"><Home size={14} /> Home</a>
              <span className="mx-2 opacity-30">/</span>
              <span className="text-foreground">Settings</span>
              <span className="mx-2 opacity-30">/</span>
              <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 text-xs font-bold uppercase tracking-wide">Telegram Config</span>
            </nav>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-xs font-bold uppercase tracking-wider">
               <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                System Operational
            </div>
            <button className="bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold px-5 py-2 rounded-xl shadow-lg shadow-primary/20 transition-all flex items-center gap-2 active:scale-95 border border-primary/20">
              <Save size={16} />
              Save Changes
            </button>
          </div>
        </header>

        {/* Content Area */}
        <div className="p-8 max-w-7xl mx-auto w-full space-y-8">
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-6 border-b border-border/40">
            <div>
              <h1 className="text-3xl font-bold text-foreground tracking-tight font-serif">Telegram Configuration</h1>
              <p className="text-muted-foreground mt-2 max-w-2xl">Manage your bot swarm, user sessions, and channel synchronization settings. Ensure your MTProto API credentials are secure.</p>
            </div>
            <button className="text-muted-foreground hover:text-primary transition-colors text-sm flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-muted border border-transparent hover:border-border">
              <RefreshCw size={16} /> Refresh Status
            </button>
          </div>

          {/* Grid Layout */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
            
            {/* Main Column */}
            <div className="xl:col-span-2 space-y-8">
              
              {/* Accounts Card */}
              <div className="bg-card border border-border/50 rounded-2xl shadow-sm overflow-hidden">
                <div className="p-6 border-b border-border/50 flex justify-between items-center bg-muted/20">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-500/10 rounded-lg text-blue-500">
                        <Bot size={20} />
                    </div>
                    <div>
                        <h2 className="font-bold text-foreground">Connected Accounts</h2>
                        <p className="text-xs text-muted-foreground">Manage bot tokens and user sessions</p>
                    </div>
                  </div>
                  <button className="text-xs bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 px-3 py-2 rounded-lg transition-colors flex items-center gap-2 font-bold uppercase tracking-wide">
                    <Plus size={14} /> Add Account
                  </button>
                </div>
                
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted/30 text-muted-foreground uppercase font-bold text-xs border-b border-border/50">
                      <tr>
                        <th className="px-6 py-4 tracking-wider">Account Identity</th>
                        <th className="px-6 py-4 tracking-wider">Type</th>
                        <th className="px-6 py-4 tracking-wider">Session ID</th>
                        <th className="px-6 py-4 tracking-wider">Status</th>
                        <th className="px-6 py-4 text-right tracking-wider">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/30">
                      <AccountRow 
                        name="Uploader_Bot_01" 
                        handle="@td_upload_bot" 
                        type="Bot Token" 
                        sessionId="7129...Ad9z" 
                        status="Online" 
                        icon={Bot}
                        color="text-blue-500"
                        bg="bg-blue-500/10"
                      />
                      <AccountRow 
                        name="Admin_Session_Main" 
                        handle="+1 234 *** 890" 
                        type="User Session" 
                        sessionId="AgAC...1z9x" 
                        status="FloodWait" 
                        icon={User}
                        color="text-purple-500"
                        bg="bg-purple-500/10"
                      />
                      <AccountRow 
                        name="Index_Bot_04" 
                        handle="@td_idx_bot" 
                        type="Bot Token" 
                        sessionId="6291...Bd2x" 
                        status="Offline" 
                        icon={Bot}
                        color="text-orange-500"
                        bg="bg-orange-500/10"
                      />
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sync Channels Card */}
              <div className="bg-card border border-border/50 rounded-2xl shadow-sm overflow-hidden">
                <div className="p-6 border-b border-border/50 flex justify-between items-center bg-muted/20">
                  <div className="flex items-center gap-3">
                     <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-500">
                        <RefreshCw size={20} />
                     </div>
                     <div>
                        <h2 className="font-bold text-foreground">Sync Channels</h2>
                        <p className="text-xs text-muted-foreground">Auto-index files from these sources</p>
                    </div>
                  </div>
                  
                  {/* Toggle */}
                  <div className="flex items-center gap-3 bg-background border border-border/50 px-3 py-1.5 rounded-full">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Auto-Sync</span>
                    <button className="text-primary hover:text-primary/80 transition-colors">
                        <ToggleRight size={28} fill="currentColor" className="text-primary/20" />
                    </button>
                  </div>
                </div>

                <div className="p-6">
                  {/* Add Input */}
                  <div className="flex gap-3 mb-6">
                    <div className="relative flex-1">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <span className="text-muted-foreground font-mono text-xs font-bold">ID:</span>
                      </div>
                      <input className="block w-full pl-10 pr-4 py-2.5 bg-muted/30 border border-border/50 rounded-xl text-sm placeholder:text-muted-foreground/50 focus:ring-2 focus:ring-primary/20 focus:border-primary/50 transition-all outline-none font-mono" placeholder="-100..." type="text"/>
                    </div>
                    <div className="relative flex-1">
                      <input className="block w-full px-4 py-2.5 bg-muted/30 border border-border/50 rounded-xl text-sm placeholder:text-muted-foreground/50 focus:ring-2 focus:ring-primary/20 focus:border-primary/50 transition-all outline-none" placeholder="Alias (Optional)" type="text"/>
                    </div>
                    <button className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 rounded-xl transition-all shadow-sm active:scale-95">
                      <Plus size={20} />
                    </button>
                  </div>

                  {/* Channel List */}
                  <div className="space-y-3">
                    <ChannelItem name="Movies Archive 2023" id="-1009827364511" lastSynced="2 mins ago" />
                    <ChannelItem name="Dev Resources" id="-1001122334455" lastSynced="1 hour ago" />
                  </div>
                </div>
              </div>

            </div>

            {/* Sidebar Column */}
            <div className="space-y-8">
              
              {/* Health Card */}
              <div className="bg-card border border-border/50 rounded-2xl shadow-sm p-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                    <Activity size={80} />
                </div>
                
                <div className="flex items-center gap-3 mb-6 relative z-10">
                   <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-500">
                      <Server size={20} />
                   </div>
                  <h2 className="font-bold text-foreground">System Health</h2>
                </div>
                
                <div className="space-y-6 relative z-10">
                  <StatBar label="Redis Cache" status="Healthy" statusColor="text-emerald-500" value={45} color="bg-primary" detail1="Used: 45MB" detail2="Hit Ratio: 98%" />
                  <StatBar label="PostgreSQL" status="Active" statusColor="text-emerald-500" value={25} color="bg-indigo-500" detail1="Conns: 12/50" detail2="Latency: 2ms" />
                  <StatBar label="Meilisearch" status="Indexing" statusColor="text-amber-500" value={60} color="bg-amber-500" detail1="Docs: 45.2k" detail2="Job: 452/900" isAnimated />
                </div>
              </div>

              {/* Quick Actions */}
              <div className="bg-gradient-to-br from-card to-muted/30 border border-border/50 rounded-2xl shadow-sm p-6">
                <h3 className="font-bold text-muted-foreground mb-4 text-xs uppercase tracking-wider flex items-center gap-2">
                    <Wrench size={14} /> Maintenance
                </h3>
                <div className="space-y-3">
                  <ActionButton label="Clear FloodWait" icon={CheckCircle} />
                  <ActionButton label="Rebuild Index" icon={Database} />
                  <ActionButton label="Restart Backend" icon={Power} danger />
                </div>
              </div>

              {/* Logs Preview */}
              <div className="bg-black/90 border border-border/50 rounded-2xl p-5 font-mono text-[10px] md:text-xs shadow-inner">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/10">
                  <span className="text-gray-400 font-bold uppercase tracking-wider flex items-center gap-2"><Activity size={12} /> Live Logs</span>
                  <a className="text-primary hover:underline cursor-pointer flex items-center gap-1">View All <ArrowRight size={10} /></a>
                </div>
                <div className="space-y-2.5 max-h-48 overflow-y-auto pr-2 custom-scrollbar opacity-90">
                  <LogEntry time="14:02:11" level="INFO" msg="Sync started for channel -100982..." color="text-emerald-400" />
                  <LogEntry time="14:02:45" level="WARN" msg="Rate limit hit, sleeping 4s" color="text-amber-400" />
                  <LogEntry time="14:03:01" level="DEBUG" msg="Redis key expired: session_temp_4" color="text-blue-400" />
                  <LogEntry time="14:05:12" level="INFO" msg="File 49301.mkv indexed successfully." color="text-emerald-400" />
                </div>
              </div>

            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

// --- Sub-components ---

const NavItem = ({ icon: Icon, label, active }: any) => (
  <a href="#" className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group ${active ? 'bg-primary/10 text-primary shadow-sm border border-primary/20' : 'text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent'}`}>
    <Icon size={18} className={active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'} />
    {label}
  </a>
);

const AccountRow = ({ name, handle, type, sessionId, status, icon: Icon, color, bg }: any) => (
  <tr className="hover:bg-muted/30 transition-colors group">
    <td className="px-6 py-4">
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center ${color}`}>
          <Icon size={18} />
        </div>
        <div>
          <div className="font-bold text-foreground text-sm">{name}</div>
          <div className="text-xs text-muted-foreground font-mono">{handle}</div>
        </div>
      </div>
    </td>
    <td className="px-6 py-4 text-muted-foreground text-sm">{type}</td>
    <td className="px-6 py-4 font-mono text-xs text-muted-foreground bg-muted/30 px-2 py-1 rounded w-fit">{sessionId}</td>
    <td className="px-6 py-4">
      {status === 'Online' && (
         <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 uppercase tracking-wide">
             <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Online
         </span>
      )}
      {status === 'FloodWait' && (
         <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20 uppercase tracking-wide">
             <AlertTriangle size={10} /> FloodWait
         </span>
      )}
      {status === 'Offline' && (
         <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-500/10 text-red-500 border border-red-500/20 uppercase tracking-wide">
             <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Offline
         </span>
      )}
    </td>
    <td className="px-6 py-4 text-right">
      <button className="text-muted-foreground hover:text-foreground transition-colors p-1.5 hover:bg-muted rounded-lg opacity-0 group-hover:opacity-100">
        <MoreVertical size={16} />
      </button>
    </td>
  </tr>
);

const ChannelItem = ({ name, id, lastSynced }: any) => (
  <div className="flex items-center justify-between p-4 bg-card rounded-xl border border-border/50 hover:border-primary/30 hover:shadow-md transition-all group">
    <div className="flex items-center gap-4">
      <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition-colors">
        <Lock size={18} />
      </div>
      <div>
        <div className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">{name}</div>
        <div className="text-xs font-mono text-muted-foreground">{id}</div>
      </div>
    </div>
    <div className="flex items-center gap-6">
      <div className="text-right hidden sm:block">
        <div className="text-[10px] uppercase font-bold text-muted-foreground/70">Last Synced</div>
        <div className="text-xs font-medium text-emerald-500">{lastSynced}</div>
      </div>
      <button className="text-muted-foreground hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 p-2 hover:bg-red-500/10 rounded-lg">
        <Trash2 size={16} />
      </button>
    </div>
  </div>
);

const StatBar = ({ label, status, statusColor, value, color, detail1, detail2, isAnimated }: any) => (
    <div>
        <div className="flex justify-between items-center mb-2">
            <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-foreground">{label}</span>
            </div>
            <span className={`text-xs font-bold font-mono uppercase ${statusColor}`}>{status}</span>
        </div>
        <div className="w-full bg-muted rounded-full h-2 mb-2 overflow-hidden">
            <div className={`${color} h-2 rounded-full relative ${isAnimated ? 'overflow-hidden' : ''}`} style={{ width: `${value}%` }}>
                {isAnimated && <div className="absolute inset-0 bg-white/20 animate-[shimmer_2s_infinite]"></div>}
            </div>
        </div>
        <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
            <span>{detail1}</span>
            <span>{detail2}</span>
        </div>
    </div>
);

const ActionButton = ({ label, icon: Icon, danger }: any) => (
  <button className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all group ${danger ? 'bg-red-500/5 border-red-500/20 hover:bg-red-500/10 hover:border-red-500/50' : 'bg-muted/30 border-border/50 hover:bg-card hover:border-primary/30 hover:shadow-sm'}`}>
    <span className={`text-sm font-medium ${danger ? 'text-red-500' : 'text-muted-foreground group-hover:text-foreground'}`}>{label}</span>
    <Icon size={16} className={danger ? 'text-red-500' : 'text-muted-foreground group-hover:text-primary'} />
  </button>
);

const LogEntry = ({ time, level, msg, color }: any) => (
  <div className="flex gap-3 hover:bg-white/5 p-0.5 rounded px-1 transition-colors">
    <span className="text-gray-500">[{time}]</span>
    <span className={`font-bold ${color} w-10`}>{level}:</span>
    <span className="text-gray-300 truncate">{msg}</span>
  </div>
);

export default AdminSettings;
