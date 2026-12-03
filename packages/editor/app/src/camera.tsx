import "@uberscene/player/fonts.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import * as file from "../camera-video";
import source from "../camera-video.tsx?raw";
import { TooltipProvider } from "@/components/ui/tooltip";
import { openDemo } from "@/lib/demo";
import { VideoEditor } from "@/registry/editor/editor";
import "./index.css";

// The camera page: titles on tracks at two depths under a camera that has moved, for the end-to-end tests.
const executor = openDemo(file, source, file.manifest);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <VideoEditor
        executor={executor}
        source={source}
        element={file.default()}
        name="camera-video.tsx"
        title="UberScene editor"
      />
    </TooltipProvider>
  </StrictMode>,
);
