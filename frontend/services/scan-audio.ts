import { createAudioPlayer } from 'expo-audio';

export function playScan() {
  const player = createAudioPlayer(require('../assets/audio/mood-scan.wav'));
  let settle!: () => void;
  const finished = new Promise<void>(resolve => { settle = resolve; });
  const status = player.addListener('playbackStatusUpdate', event => {
    if (event.didJustFinish) settle();
  });
  const stop = () => {
    status.remove();
    player.remove();
    settle();
  };
  try {
    player.play();
  } catch {
    stop();
    return { finished, stop() {} };
  }
  return { finished, stop };
}
