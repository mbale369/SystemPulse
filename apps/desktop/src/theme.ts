import type {Theme} from './preferences.ts';

/**
 * X-Ray Black 3.0 — source unique des couleurs (tableau de bord et capsule).
 * Titanium : structure et CPU · Jade : RAM et actions · Amethyst : GPU.
 * Amber : attention · Copper : critique. Aucun Sapphire (bleu) ici.
 * Les surfaces restent opaques : le contraste ne dépend pas du fond d'écran.
 */
export const palettes = {
  dark: {
    bg:'#101011',glow:'#292929',surface:'#1b1b1d',card:'#2c2c2e',line:'#3a3a3d',border:'#85898d',
    text:'#e8e6df',muted:'#b5b5b1',accent:'#64b8a0','on-accent':'#101011',
    cpu:'#adb8c1',gpu:'#b9a6e4',warning:'#d8a45d',critical:'#e29a82',shine:'#f2f5f714',shadow:'#00000066',
  },
  light: {
    bg:'#eceae4',glow:'#faf9f5',surface:'#faf9f6',card:'#eae8e1',line:'#d3d0c7',border:'#75746e',
    text:'#1b1b1d',muted:'#55544f',accent:'#1f6653','on-accent':'#ffffff',
    cpu:'#4d565d',gpu:'#5f4a96',warning:'#7a4a0c',critical:'#963e27',shine:'#ffffffcc',shadow:'#1b1b1d1f',
  },
} as const;

export function applyTheme(theme:Theme):void {
  const root=document.documentElement;
  root.dataset.theme=theme;root.style.colorScheme=theme;
  for(const [key,value] of Object.entries(palettes[theme]))root.style.setProperty(`--${key}`,value);
}
