import { Composition, Title, Track } from "@uberscene/kit";

export { manifest } from "./composition";

export const defaults = {};

/** A white card crossing a black frame at 900 px a second, with the film shutter's motion blur. */
export default function Video() {
  return (
    <Composition
      fps={30}
      width={640}
      height={360}
      background={{ type: "color", color: "#000000" }}
      motionBlur={{ shutterAngle: 180, samples: 8 }}
    >
      <Track id="titles" layout="free">
        <Title
          id="card"
          start={0}
          duration={1}
          box={{
            x: [
              { at: 0, value: 0 },
              { at: 1, value: 900 },
            ],
            y: 130,
            width: 60,
            height: 100,
          }}
          style={{ color: "#ffffff", background: "#ffffff" }}
        >
          {" "}
        </Title>
      </Track>
    </Composition>
  );
}
