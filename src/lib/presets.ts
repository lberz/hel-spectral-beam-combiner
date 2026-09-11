import type { Channel, GlobalParams, PresetId } from './types';
import { createEvenChannels, redistributeWavelengths } from './physics';

export interface PresetDef {
  id: PresetId;
  label: string;
  tooltip: string;
  apply: (channels: Channel[], params: GlobalParams) => {
    channels: Channel[];
    params: GlobalParams;
  };
}

function baseChannels(params: GlobalParams, overrides?: Partial<Channel>): Channel[] {
  return createEvenChannels(params.nChannels, params.lambdaMinNm, params.lambdaMaxNm, {
    powerW: overrides?.powerW ?? 100,
    fwhmNm: overrides?.fwhmNm ?? 0.4,
    shape: overrides?.shape ?? 'gaussian',
    spotUrad: overrides?.spotUrad ?? 50,
  });
}

export const PRESETS: PresetDef[] = [
  {
    id: 'equal',
    label: 'Equal P / Δλ',
    tooltip: 'Baseline: equal power and bandwidth — clean comparison of grating trades.',
    apply: (_ch, params) => ({
      params: { ...params, bandwidthScale: 1, powerScale: 1, spotScale: 1 },
      channels: baseChannels(params, { powerW: 100, fwhmNm: 0.4 }),
    }),
  },
  {
    id: 'powerTaper',
    label: 'Power taper',
    tooltip: 'Edge channels get less power — softens angular wings of the combined beam.',
    apply: (_ch, params) => {
      const channels = baseChannels(params, { fwhmNm: 0.4 });
      const n = channels.length;
      return {
        params: { ...params, bandwidthScale: 1, powerScale: 1 },
        channels: channels.map((c, i) => {
          // Cosine taper: center = 100 W, edges ≈ 40 W
          const t = n === 1 ? 0 : (2 * i) / (n - 1) - 1;
          const w = 0.4 + 0.6 * Math.cos((Math.PI / 2) * t);
          return { ...c, powerW: Math.round(100 * w * 10) / 10 };
        }),
      };
    },
  },
  {
    id: 'narrowHighFill',
    label: 'Narrow / high-fill',
    tooltip: 'Tight Δλ packs the band hard — high spectral fill, watch crosstalk rise.',
    apply: (_ch, params) => ({
      params: { ...params, bandwidthScale: 1, powerScale: 1 },
      channels: baseChannels(params, { powerW: 100, fwhmNm: 0.15, shape: 'gaussian' }),
    }),
  },
  {
    id: 'wideLowCrosstalk',
    label: 'Wide / low-XT',
    tooltip: 'Wider band + moderate Δλ → larger gaps, lower crosstalk, lower spectral fill.',
    apply: (_ch, params) => {
      const p = {
        ...params,
        bandwidthScale: 1,
        powerScale: 1,
        lambdaMinNm: 1020,
        lambdaMaxNm: 1090,
      };
      return {
        params: p,
        channels: baseChannels(p, { powerW: 100, fwhmNm: 0.25, shape: 'gaussian', spotUrad: 40 }),
      };
    },
  },
  {
    id: 'oneFaulted',
    label: '1 channel off',
    tooltip: 'Middle channel faulted — see gap in spectrum and hit to total power / fill.',
    apply: (ch, params) => {
      let channels =
        ch.length === params.nChannels
          ? redistributeWavelengths(ch, params.lambdaMinNm, params.lambdaMaxNm)
          : baseChannels(params);
      channels = channels.map((c) => ({ ...c, enabled: true, powerW: c.powerW || 100 }));
      const mid = Math.floor(channels.length / 2);
      channels = channels.map((c, i) =>
        i === mid ? { ...c, enabled: false, powerW: c.powerW } : c,
      );
      return { params: { ...params }, channels };
    },
  },
];
