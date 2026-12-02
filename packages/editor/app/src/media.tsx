import "@uberscene/player/fonts.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import * as file from "../media-video";
import source from "../media-video.tsx?raw";
import { TooltipProvider } from "@/components/ui/tooltip";
import { openDemo } from "@/lib/demo";
import { VideoEditor } from "@/registry/editor/editor";
import "./index.css";

// The media the end-to-end tests generate with ffmpeg into public/media (git-ignored): see e2e/media.setup.ts.
const media = { bars: "/media/bars.webm", tone: "/media/tone.ogg" };
const executor = openDemo(file, source, file.manifest);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <VideoEditor
        executor={executor}
        source={source}
        element={file.default()}
        media={media}
        name="media-video.tsx"
        title="UberScene editor"
      />
    </TooltipProvider>
  </StrictMode>,
);
