import { createAudioPlayer } from 'expo-audio';

export function playScan() {
  const player = createAudioPlayer(require('../assets/audio/mood-scan.wav'));
  try {
    player.play();
  } catch (error) {
    player.remove();
    throw error;
  }
  return () => player.remove();
}
