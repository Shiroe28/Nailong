import { Composition, Folder, Still } from 'remotion';
import { PlayButton } from './PlayButton';
import { NailongPromo } from './NailongPromo';
import { Dance, Hello, Intro, Milk, Outro } from './scenes';

const size = { width: 1280, height: 720, fps: 30 } as const;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="NailongPromo" component={NailongPromo} {...size} durationInFrames={450} />
    <Still id="PlayButton" component={PlayButton} width={1000} height={200} />
    <Folder name="Scenes">
      <Composition id="Intro" component={Intro} {...size} durationInFrames={90} defaultProps={{ start: 0 }} />
      <Composition id="Hello" component={Hello} {...size} durationInFrames={75} defaultProps={{ start: 90 }} />
      <Composition id="Milk" component={Milk} {...size} durationInFrames={105} defaultProps={{ start: 165 }} />
      <Composition id="Dance" component={Dance} {...size} durationInFrames={105} defaultProps={{ start: 270 }} />
      <Composition id="Outro" component={Outro} {...size} durationInFrames={75} defaultProps={{ start: 375, url: 'shiroe28.github.io/Nailong' }} />
    </Folder>
  </>
);
