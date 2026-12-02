import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, X } from 'lucide-react';
import { UnityPhysicsConfig } from '../game/types';
import { buildUnityReadme, buildUnityScripts } from '../unity/unityScripts';

interface UnityExportModalProps {
  open: boolean;
  physics: UnityPhysicsConfig;
  onClose: () => void;
  onDownloadZip: () => void;
}

export function UnityExportModal({
  open,
  physics,
  onClose,
  onDownloadZip,
}: UnityExportModalProps) {
  const scripts = useMemo(() => buildUnityScripts(physics), [physics]);
  const readmeText = useMemo(() => buildUnityReadme(physics), [physics]);
  const [selectedId, setSelectedId] = useState<string>('player');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open) return null;

  const activeScript =
    selectedId === 'readme'
      ? {
          id: 'readme',
          fileName: 'README_UNITY.md',
          path: 'README_UNITY.md',
          summary: 'Guía paso a paso para montar los scripts y prefabs en Unity 6 / 2022 LTS.',
          code: readmeText,
        }
      : scripts.find((s) => s.id === selectedId) || scripts[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeScript.code);
      setCopiedId(activeScript.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1220] shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Proyecto Unity C# — Núcleo Solaris
            </h2>
            <p className="text-xs text-slate-400">
              Scripts sincronizados con tus parámetros físicos actuales ({physics.moveSpeed.toFixed(1)} m/s velocidad, {physics.gravity.toFixed(1)} m/s² gravedad)
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onDownloadZip}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <Download className="h-4 w-4" />
              <span>Descargar Proyecto (.zip)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar inspector de código"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Sidebar + Code Viewer */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* File Explorer */}
          <aside className="flex w-full shrink-0 flex-row gap-1 overflow-x-auto border-b border-slate-800 bg-slate-950/60 p-3 md:w-64 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
            {scripts.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  activeScript.id === s.id
                    ? 'bg-slate-800 text-amber-400'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <FileCode2 className="h-4 w-4 shrink-0 text-sky-400" />
                <span className="truncate">{s.fileName}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSelectedId('readme')}
              className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                activeScript.id === 'readme'
                  ? 'bg-slate-800 text-amber-400'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <FileCode2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="truncate">README_UNITY.md</span>
            </button>
          </aside>

          {/* Code Pane */}
          <div className="flex min-h-0 flex-1 flex-col bg-[#080d17]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2.5">
              <div className="min-w-0">
                <div className="font-mono-code truncate text-xs text-sky-300">
                  {activeScript.path}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{activeScript.summary}</p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
              >
                {copiedId === activeScript.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar archivo</span>
                  </>
                )}
              </button>
            </div>
            <pre className="font-mono-code flex-1 overflow-auto p-4 text-xs leading-relaxed text-slate-200">
              <code>{activeScript.code}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
