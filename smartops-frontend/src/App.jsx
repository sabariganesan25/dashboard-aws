import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { Activity, Box, BarChart3, Terminal, Network, TrendingUp, ShieldCheck } from 'lucide-react';
import { socket } from './socket';

import Overview from './pages/Overview';
import Kubernetes from './pages/Kubernetes';
import Metrics from './pages/Metrics';
import Logs from './pages/Logs';
import Kafka from './pages/Kafka';
import Autoscaling from './pages/Autoscaling';
import Health from './pages/Health';

const SidebarLink = ({ to, icon: Icon, children }) => (
  <NavLink 
    to={to} 
    className={({ isActive }) => 
      `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
        isActive 
          ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30' 
          : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
      }`
    }
  >
    <Icon className="w-5 h-5" />
    <span className="font-medium tracking-wide">{children}</span>
  </NavLink>
);

function App() {
  const [isConnected, setIsConnected] = useState(socket.connected);

  useEffect(() => {
    function onConnect() { setIsConnected(true); }
    function onDisconnect() { setIsConnected(false); }

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  return (
    <BrowserRouter>
      <div className="flex h-screen bg-[#0f172a] text-slate-50 overflow-hidden">
        
        {/* Sidebar */}
        <div className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0">
          <div className="p-6 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500 flex items-center justify-center">
                <Activity className="text-white w-5 h-5" />
              </div>
              <h1 className="text-xl font-bold tracking-wider text-white">SmartOps</h1>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto py-6 px-4 space-y-2">
            <SidebarLink to="/overview" icon={Activity}>Overview</SidebarLink>
            <SidebarLink to="/kubernetes" icon={Box}>Kubernetes</SidebarLink>
            <SidebarLink to="/metrics" icon={BarChart3}>Metrics</SidebarLink>
            <SidebarLink to="/logs" icon={Terminal}>Logs Stream</SidebarLink>
            <SidebarLink to="/kafka" icon={Network}>Kafka Streams</SidebarLink>
            <SidebarLink to="/autoscaling" icon={TrendingUp}>Autoscaling</SidebarLink>
            <SidebarLink to="/health" icon={ShieldCheck}>Health</SidebarLink>
          </div>
          
          <div className="p-4 border-t border-slate-800 bg-slate-900/50">
            <div className="flex items-center justify-between px-2">
              <span className="text-sm font-medium text-slate-400">WebSocket</span>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {isConnected ? 'Live' : 'Offline'}
                </span>
                <span className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'bg-emerald-500 shadow-[0_0_8px_#10b981]' : 'bg-rose-500'}`}></span>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto bg-gradient-to-br from-slate-900 to-[#0f172a]">
          <Routes>
            <Route path="/" element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<Overview />} />
            <Route path="/kubernetes" element={<Kubernetes />} />
            <Route path="/metrics" element={<Metrics />} />
            <Route path="/logs" element={<Logs />} />
            <Route path="/kafka" element={<Kafka />} />
            <Route path="/autoscaling" element={<Autoscaling />} />
            <Route path="/health" element={<Health />} />
          </Routes>
        </div>

      </div>
    </BrowserRouter>
  );
}

export default App;
