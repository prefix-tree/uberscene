import { Clip, Composition, Title, Track } from "@uberscene/kit";

export { manifest } from "./composition";

export const defaults = {};

/** Solid blue footage under a red card that multiplies with it: black where they meet, as on a clip. */
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360} background={{ type: "color", color: "#000000" }}>
      <Track id="main">
        <Clip id="solid" src="asset:solid" in={0} out={1} />
      </Track>
      <Track id="titles" layout="free">
        <Title
          id="card"
          start={0}
          duration={1}
          blend="multiply"
          box={{ x: 320, y: 180, width: 200, height: 100, origin: "center" }}
          style={{ color: "#ff0000", background: "#ff0000" }}
        >
          {" "}
        </Title>
      </Track>
    </Composition>
  );
}
