import { AbsoluteFill, Track, useVideoConfig } from 'remotion';
import { Backdrop } from './Backdrop';
import { Dance, Hello, Intro, Milk, Outro } from './scenes';

// 15 s at 30 fps: sail in 3 s, hello 2.5 s, milk 3.5 s, dance 3.5 s, call to action 2.5 s.
export const NailongPromo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Backdrop />
      <Track name="Scenes">
        <Intro name="Sail in" durationInFrames={3 * fps} start={0} />
        <Hello name="Hello" from={3 * fps} durationInFrames={2.5 * fps} start={3 * fps} />
        <Milk name="Milk" from={5.5 * fps} durationInFrames={3.5 * fps} start={5.5 * fps} />
        <Dance name="Dance" from={9 * fps} durationInFrames={3.5 * fps} start={9 * fps} />
        <Outro name="Come play" from={12.5 * fps} durationInFrames={2.5 * fps} start={12.5 * fps} url="shiroe28.github.io/Nailong" />
      </Track>
    </AbsoluteFill>
  );
};
