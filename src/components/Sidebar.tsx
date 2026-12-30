import React from 'react';
import { Home, Headphones, Mic, AudioWaveform, Database, FileText, Settings, X } from 'lucide-react';
import type { NavTab } from '../types';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'Home', label: 'Home', icon: Home },
  { id: 'Reviewer', label: 'Clip Viewer', icon: Headphones },
  { id: 'Record', label: 'Record', icon: Mic },
  { id: 'Analyse', label: 'Analyse', icon: AudioWaveform },
  { id: 'Dataset', label: 'Dataset', icon: Database },
  { id: 'Reports', label: 'Reports', icon: FileText },
  { id: 'Settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
}) => {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col justify-between overflow-hidden border-r border-[#22302A] bg-[#0D1310] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Forest bottom overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-80 opacity-35">
          <img
            src="/images/sidebar-forest.jpg"
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover object-bottom"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0D1310] via-[#0D1310]/65 to-transparent" />
        </div>

        {/* Brand & Nav */}
        <div className="relative z-10 flex flex-col gap-8 p-6">
          <div className="flex items-start justify-between">
            <button
              type="button"
              onClick={() => {
                onSelectTab('Home');
                onCloseMobile();
              }}
              className="flex items-center gap-2.5 text-left focus:outline-none"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#22302A] bg-[#142E24]">
                <svg viewBox="0 0 32 32" className="h-6 w-6 text-[#F3F4F6]" fill="none" aria-hidden="true">
                  <path
                    d="M6 23C10.5 23 18.5 21 24.5 14.5C21 15.2 17.5 16.5 14 19C16.2 15.8 19.5 13 24 11.5C18 11 11.5 14.2 6 23Z"
                    fill="#34D399"
                    opacity="0.9"
                  />
                  <path
                    d="M13.5 15.5C12.2 13.8 12.6 11.2 14.3 9.8C15.5 8.8 17.3 8.9 18.4 9.9L20.5 9.2L19.4 11.2C19.7 12.8 18.8 14.6 17.1 15.4C15.8 16 14.4 16 13.5 15.5Z"
                    fill="currentColor"
                  />
                  <circle cx="17.2" cy="11.2" r="0.8" fill="#0D1310" />
                </svg>
              </div>
              <div className="flex flex-col">
                <span className="font-[var(--font-display)] text-[18px] leading-tight font-bold text-[#F3F4F6]">
                  CWS
                </span>
                <span className="text-[11px] leading-tight font-medium text-[#9CA3AF]">
                  Centre for Wildlife Studies
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#192420] hover:text-[#F3F4F6] lg:hidden"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav aria-label="Primary Navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSelectTab(id);
                    onCloseMobile();
                  }}
                  className={`flex w-full items-center gap-3.5 rounded-full px-4 py-2.5 text-left text-[14px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#1B3B2E] text-[#F3F4F6] ring-1 ring-[#34D399]/25'
                      : 'text-[#9CA3AF] hover:bg-[#192420] hover:text-[#F3F4F6]'
                  }`}
                >
                  <Icon className={`h-4.5 w-4.5 shrink-0 ${isActive ? 'text-[#34D399]' : ''}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer */}
        <div className="relative z-10 border-t border-[#22302A]/60 p-6">
          <p className="text-[14px] font-semibold text-[#F3F4F6]">Team Sparkshift</p>
          <p className="text-[12.5px] text-[#9CA3AF]">Atria Institute of Technology</p>
        </div>
      </aside>
    </>
  );
};
