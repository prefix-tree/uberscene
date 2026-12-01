import "@uberscene/player/fonts.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import * as file from "../video";
import source from "../video.tsx?raw";
import { TooltipProvider } from "@/components/ui/tooltip";
import { openDemo } from "@/lib/demo";
import { VideoEditor } from "@/registry/editor/editor";
import "./index.css";

const executor = openDemo(file, source);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <VideoEditor executor={executor} source={source} element={file.default()} title="UberScene editor" />
    </TooltipProvider>
  </StrictMode>,
);
