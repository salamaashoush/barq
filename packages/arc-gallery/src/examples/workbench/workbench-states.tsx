import { Grid } from "@barqjs/arc";
import { CheckResults, ConsoleLogView, ProblemsPanel, TestResults } from "@barqjs/arc-workbench";

export default function WorkbenchStates() {
  return (
    <Grid columns={{ base: 1, lg: 2 }} gap={4}>
      <ProblemsPanel problems={[]} isLoading />
      <TestResults tests={[]} onRunAll={() => {}} />
      <CheckResults
        checks={[]}
        errorMessage="The solver could not start: no solver is installed."
      />
      <ConsoleLogView entries={[]} aria-label="Output" />
    </Grid>
  );
}
