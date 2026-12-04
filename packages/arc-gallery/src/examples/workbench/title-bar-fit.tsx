import { createSignal } from "@barqjs/core";
import {
  Button,
  IconButton,
  SegmentedControl,
  Stack,
  ThemeToggle,
  ToolbarSeparator,
} from "@barqjs/arc";
import { Workbench } from "@barqjs/arc-workbench";
import { layout, surface } from "@barqjs/arc/style";
import { layer } from "@barqjs/css";
import { Calculator } from "@barqjs/lucide/icons/calculator";
import { Download } from "@barqjs/lucide/icons/download";
import { Globe } from "@barqjs/lucide/icons/globe";
import { Network } from "@barqjs/lucide/icons/network";
import { Play } from "@barqjs/lucide/icons/play";
import { Rocket } from "@barqjs/lucide/icons/rocket";
import { Share2 } from "@barqjs/lucide/icons/share-2";
import { Target } from "@barqjs/lucide/icons/target";
import { Wallet } from "@barqjs/lucide/icons/wallet";

const demo = layer("demo");
const frame = demo(surface.bordered, layout.clip, { height: "12rem", marginInline: "auto" });

const WIDTHS = [
  { value: "100%", label: "Full" },
  { value: "56rem", label: "Medium" },
  { value: "40rem", label: "Narrow" },
  { value: "26rem", label: "Phone" },
];

export default function TitleBarFit() {
  const [width, setWidth] = createSignal("100%");
  return (
    <Stack gap={3}>
      <SegmentedControl
        aria-label="Width"
        size="sm"
        items={WIDTHS}
        value={width()}
        onChange={setWidth}
      />
      <div class={frame} style={{ width: width() }} data-scale="ide" data-density="compact">
        <Workbench
          fill="parent"
          aria-label="Busy title bar"
          brand={{ mark: <Calculator />, title: "Calc" }}
          project={{ label: "Interest rates", onPress: () => {} }}
          palette
          barStart={
            <Button size="sm" variant="ghost">
              <Target aria-hidden="true" />
              Web target
            </Button>
          }
          barEnd={
            <>
              <Button size="sm" variant="outline">
                <Globe aria-hidden="true" />
                Preview
              </Button>
              <Button size="sm" variant="outline">
                <Rocket aria-hidden="true" />
                Deploy
              </Button>
              <Button size="sm">
                <Play aria-hidden="true" />
                Run
              </Button>
              <ToolbarSeparator />
              <Button size="sm" variant="outline">
                <Network aria-hidden="true" />
                Local network
              </Button>
              <Button size="sm" variant="outline">
                <Wallet aria-hidden="true" />
                alice
              </Button>
              <ToolbarSeparator />
              <IconButton label="Export project" size="sm" tooltipSide="bottom">
                <Download />
              </IconButton>
              <IconButton label="Share" size="sm" tooltipSide="bottom">
                <Share2 />
              </IconButton>
              <ThemeToggle size="icon-sm" />
            </>
          }
        >
          <p>Editor</p>
        </Workbench>
      </div>
    </Stack>
  );
}
