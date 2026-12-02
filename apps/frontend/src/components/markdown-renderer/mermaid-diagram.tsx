'use client';

import React, { useEffect, useId, useState } from 'react';

interface MermaidDiagramProps {
  chart: string;
}

type RenderState =
  | { status: 'loading' }
  | { status: 'ready'; svg: string }
  | { status: 'error'; message: string };

type MermaidApi = (typeof import('mermaid'))['default'];

let mermaidPromise: Promise<MermaidApi> | null = null;

function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((module) => {
      const mermaid = module.default;

      mermaid.initialize({
        startOnLoad: false,
        // Article content is model-generated: never allow raw HTML, scripts or
        // click handlers inside diagram labels.
        securityLevel: 'strict',
        theme: 'base',
        fontFamily: '"DejaVu Sans Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
        themeVariables: {
          background: '#080b07',
          primaryColor: '#101a0b',
          primaryTextColor: '#e8f5d8',
          primaryBorderColor: '#c9ff3d',
          secondaryColor: '#16230d',
          secondaryTextColor: '#e8f5d8',
          secondaryBorderColor: '#6f8f45',
          tertiaryColor: '#0d1409',
          tertiaryTextColor: '#cfe0bb',
          tertiaryBorderColor: '#2f3d22',
          lineColor: '#c9ff3d',
          textColor: '#e8f5d8',
          mainBkg: '#101a0b',
          nodeBorder: '#c9ff3d',
          clusterBkg: '#0d1409',
          clusterBorder: '#3d4f2a',
          edgeLabelBackground: '#080b07',
          actorBkg: '#101a0b',
          actorBorder: '#c9ff3d',
          actorTextColor: '#e8f5d8',
          signalColor: '#c9ff3d',
          signalTextColor: '#e8f5d8',
          labelBoxBkgColor: '#101a0b',
          labelBoxBorderColor: '#c9ff3d',
          noteBkgColor: '#16230d',
          noteBorderColor: '#6f8f45',
          noteTextColor: '#e8f5d8',
        },
        flowchart: {
          curve: 'basis',
          htmlLabels: false,
          useMaxWidth: true,
        },
        sequence: {
          useMaxWidth: true,
        },
      });

      return mermaid;
    });
  }

  return mermaidPromise;
}

export const MermaidDiagram: React.FC<MermaidDiagramProps> = ({ chart }) => {
  const reactId = useId();
  const renderId = `mermaid-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [result, setResult] = useState<{ chart: string; state: RenderState }>({
    chart: '',
    state: { status: 'loading' },
  });

  // A changed chart immediately falls back to the loading state without an
  // extra setState round-trip inside the effect.
  const state: RenderState = result.chart === chart ? result.state : { status: 'loading' };

  useEffect(() => {
    let cancelled = false;

    loadMermaid()
      .then((mermaid) => mermaid.render(renderId, chart.trim()))
      .then(({ svg }) => {
        if (!cancelled) setResult({ chart, state: { status: 'ready', svg } });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : String(error);
        setResult({ chart, state: { status: 'error', message } });
      });

    return () => {
      cancelled = true;
    };
  }, [chart, renderId]);

  return (
    <figure className="my-8 border border-border bg-card">
      <figcaption className="flex items-center justify-between border-b border-border/80 bg-background/50 px-4 py-2">
        <span className="text-[11px] sm:text-xs uppercase tracking-widest text-lime font-mono">
          DIAGRAM // MERMAID
        </span>
      </figcaption>

      {state.status === 'ready' ? (
        <div
          className="mermaid-diagram overflow-x-auto p-3 sm:p-5 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full"
          // Mermaid output is generated locally with securityLevel: 'strict'.
          dangerouslySetInnerHTML={{ __html: state.svg }}
        />
      ) : (
        <div className="overflow-x-auto p-4 sm:p-5">
          <pre className="text-xs sm:text-sm font-mono text-lime-light leading-relaxed">
            <code>{chart}</code>
          </pre>
          {state.status === 'error' && (
            <p className="mt-3 text-[11px] uppercase tracking-widest text-lime/60">
              Diagram could not be rendered — showing its source.
            </p>
          )}
        </div>
      )}
    </figure>
  );
};
