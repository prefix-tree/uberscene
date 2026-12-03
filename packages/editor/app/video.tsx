import { Composition, Mask, Title, Track } from "@uberscene/kit";

/** The notes' size, shared by name: the editor shows it locked, since an edit cannot rewrite a name. */
const NOTE = 28;

/** A titles-only video, so the demo needs no media files. */
export default function Video() {
  return (
    <Composition fps={30} width={1280} height={720} theme={{ extends: "midnight" }}>
      <Track id="headlines" name="Headlines" layout="free">
        <Title
          id="intro"
          start={0}
          duration={2.5}
          style={{ preset: "h1", size: 96 }}
          transform={{
            opacity: [
              { at: 0, value: 0 },
              { at: 0.5, value: 1 },
            ],
          }}
        >
          Premiere Pro as code
        </Title>
        <Title id="file" start={3} duration={2.5} style={{ preset: "h1", size: 96 }}>
          A video is a file
        </Title>
        <Title id="outro" start={6} duration={2.5} style={{ preset: "h1", size: 96 }}>
          Edit it anywhere
        </Title>
      </Track>
      <Track id="notes" name="Notes" layout="free">
        <Title id="hint" start={1} duration={4} style={{ size: 36 }} box={{ x: 640, y: 560, origin: "center" }}>
          Drag a bar, then open Source
        </Title>
        <Title
          id="credit"
          start={6.5}
          duration={2}
          style={{ size: NOTE }}
          box={{ x: 640, y: 620, origin: "center" }}
          transform={{ rotation: { type: "wiggle", amount: 1, frequency: 0.5 } }}
        >
          Every part is a shadcn component
        </Title>
      </Track>
      <Track id="tags" name="Tags" layout="free">
        <Title id="tag" start={0} duration={2.5} style={{ size: NOTE }} box={{ x: 200, y: 90, origin: "center" }}>
          Masks take keys too
          <Mask
            id="reveal"
            shape={{ rect: { x: 0, y: 0, width: 1, height: 1 } }}
            opacity={[
              { at: 0, value: 0 },
              { at: 1, value: 1 },
            ]}
          />
        </Title>
      </Track>
    </Composition>
  );
}
