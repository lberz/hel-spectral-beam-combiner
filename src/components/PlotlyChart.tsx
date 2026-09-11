import { useEffect, useRef } from 'react';
import type { Config, Data, Layout } from 'plotly.js';
// plotly.js-dist-min is CJS; Vite may wrap it so .default is the real API.
// @ts-expect-error no bundled types
import PlotlyImport from 'plotly.js-dist-min';

type PlotlyAPI = {
  newPlot: (
    el: HTMLElement,
    data: Data[],
    layout?: Partial<Layout>,
    config?: Partial<Config>,
  ) => Promise<unknown>;
  react: (
    el: HTMLElement,
    data: Data[],
    layout?: Partial<Layout>,
    config?: Partial<Config>,
  ) => Promise<unknown>;
  purge: (el: HTMLElement) => void;
  Plots: { resize: (el: HTMLElement) => void };
};

function resolvePlotly(): PlotlyAPI {
  const mod = PlotlyImport as unknown as PlotlyAPI & { default?: PlotlyAPI };
  const api = (mod && typeof mod.newPlot === 'function' ? mod : mod?.default) as PlotlyAPI;
  if (!api || typeof api.newPlot !== 'function') {
    throw new Error('Plotly failed to load (newPlot missing)');
  }
  return api;
}

const Plotly = resolvePlotly();

interface Props {
  data: Data[];
  layout?: Partial<Layout>;
  config?: Partial<Config>;
  style?: React.CSSProperties;
  useResizeHandler?: boolean;
  className?: string;
}

export default function PlotlyChart({
  data,
  layout,
  config,
  style,
  useResizeHandler = true,
  className,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const plotted = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const run = plotted.current ? Plotly.react : Plotly.newPlot;
    plotted.current = true;
    void run.call(Plotly, el, data, layout ?? {}, config ?? {});

    return () => {
      // keep node; purge only on unmount
    };
  }, [data, layout, config]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return () => {
      Plotly.purge(el);
      plotted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!useResizeHandler) return;
    const el = ref.current;
    if (!el) return;
    const onResize = () => {
      try {
        Plotly.Plots.resize(el);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('resize', onResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(el);
    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [useResizeHandler]);

  return <div ref={ref} className={className} style={style} />;
}
