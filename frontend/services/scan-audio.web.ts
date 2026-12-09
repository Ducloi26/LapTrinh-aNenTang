import { Asset } from 'expo-asset';

export function playScan() {
  const media = new Audio(Asset.fromModule(require('../assets/audio/mood-scan.wav')).uri);
  void media.play().catch(() => {});
  return () => {
    media.pause();
    media.removeAttribute('src');
    media.load();
  };
}
