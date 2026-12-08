import { Asset } from 'expo-asset';

export function playScan() {
  const media = new Audio(Asset.fromModule(require('../assets/audio/mood-scan.wav')).uri);
  let settle!: () => void;
  const finished = new Promise<void>(resolve => { settle = resolve; });
  media.onended = media.onerror = settle;
  void media.play().catch(settle);
  return {
    finished,
    stop() {
      media.onended = media.onerror = null;
      media.pause();
      media.removeAttribute('src');
      media.load();
      settle();
    },
  };
}
