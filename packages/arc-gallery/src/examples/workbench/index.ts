import type { Demos } from "../../gallery/types.ts";
import Analysis from "./analysis.tsx";
import analysis from "./analysis.tsx?raw";
import CheckResults from "./check-results.tsx";
import checkResults from "./check-results.tsx?raw";
import CommandKeys from "./command-keys.tsx";
import ContextPickers from "./context-pickers.tsx";
import contextPickers from "./context-pickers.tsx?raw";
import ContractSurface from "./contract-surface.tsx";
import contractSurface from "./contract-surface.tsx?raw";
import RunLog from "./run-log.tsx";
import runLog from "./run-log.tsx?raw";
import WorkspaceSearch from "./workspace-search.tsx";
import workspaceSearch from "./workspace-search.tsx?raw";
import commandKeys from "./command-keys.tsx?raw";
import Problems from "./problems.tsx";
import problems from "./problems.tsx?raw";
import ShareDialog from "./share-dialog.tsx";
import shareDialog from "./share-dialog.tsx?raw";
import StatusBar from "./status-bar.tsx";
import statusBar from "./status-bar.tsx?raw";
import TestResults from "./test-results.tsx";
import TitleBarFit from "./title-bar-fit.tsx";
import titleBarFit from "./title-bar-fit.tsx?raw";
import testResults from "./test-results.tsx?raw";
import WorkbenchFrame from "./workbench-frame.tsx";
import WorkbenchParts from "./workbench-parts.tsx";
import workbenchParts from "./workbench-parts.tsx?raw";
import workbenchFrame from "./workbench-frame.tsx?raw";
import WorkbenchStates from "./workbench-states.tsx";
import workbenchStates from "./workbench-states.tsx?raw";

export const demos: Demos = {
  "workbench-frame": { component: WorkbenchFrame, code: workbenchFrame },
  "workbench-parts": { component: WorkbenchParts, code: workbenchParts },
  "title-bar-fit": { component: TitleBarFit, code: titleBarFit },
  problems: { component: Problems, code: problems },
  "test-results": { component: TestResults, code: testResults },
  "check-results": { component: CheckResults, code: checkResults },
  analysis: { component: Analysis, code: analysis },
  "status-bar": { component: StatusBar, code: statusBar },
  "share-dialog": { component: ShareDialog, code: shareDialog },
  "command-keys": { component: CommandKeys, code: commandKeys },
  "run-log": { component: RunLog, code: runLog },
  "contract-surface": { component: ContractSurface, code: contractSurface },
  "workspace-search": { component: WorkspaceSearch, code: workspaceSearch },
  "context-pickers": { component: ContextPickers, code: contextPickers },
  "workbench-states": { component: WorkbenchStates, code: workbenchStates },
};
