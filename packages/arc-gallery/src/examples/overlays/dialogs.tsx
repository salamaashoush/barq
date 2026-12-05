import { createSignal } from "@barqjs/core";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldLabel,
  Inline,
  Input,
  Stack,
  Text,
  confirm,
} from "@barqjs/arc";

const TEMPLATES = [
  ["Counter", "A ledger field raised and lowered by two circuits."],
  ["Token", "Mint, transfer and burn with a supply cap."],
  ["Escrow", "Funds held until both parties sign or a deadline passes."],
  ["Auction", "Sealed bids revealed after the closing block."],
  ["Voting", "One vote per registered key, tallied in the open."],
  ["Registry", "Names bound to owners, renewed every year."],
  ["Timelock", "Withdrawals unlocked only after a set time."],
  ["Multisig", "Two of three keys approve each payment."],
  ["Faucet", "Small amounts sent at most once a day per account."],
  ["Lottery", "A ticket per deposit and one winner per round."],
  ["Membership", "A Merkle tree of members proven without naming them."],
  ["Vault", "Coins held by the contract and paid out on request."],
  ["Oracle", "Prices signed by a feed and read by other contracts."],
  ["Payroll", "Salaries streamed by the block to each employee."],
] as const;

export default function Dialogs() {
  const [name, setName] = createSignal("Acme Cloud");
  const [draft, setDraft] = createSignal(name());
  const [open, setOpen] = createSignal(false);
  const [result, setResult] = createSignal("Nothing decided yet");

  async function removeProject(): Promise<void> {
    const sure = await confirm({
      title: `Delete ${name()}?`,
      description:
        "Its checks, alerts and history are removed for everyone. This cannot be undone.",
      tone: "danger",
      confirmLabel: "Delete project",
    });
    setResult(sure ? `${name()} deleted` : "Kept the project");
  }

  async function leave(): Promise<void> {
    const sure = await confirm({
      title: "Leave without saving?",
      confirmLabel: "Leave",
      cancelLabel: "Stay",
    });
    setResult(sure ? "Left the page" : "Stayed");
  }

  return (
    <Stack gap={4}>
      <Inline gap={2} wrap>
        <Dialog
          isOpen={open()}
          onOpenChange={(next: boolean) => {
            if (next) setDraft(name());
            setOpen(next);
          }}
        >
          <DialogTrigger>
            <Button variant="outline">Rename project</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rename project</DialogTitle>
              <DialogDescription>
                The name shows on the status page and in every alert.
              </DialogDescription>
            </DialogHeader>
            <Field>
              <FieldLabel for="project-name">Name</FieldLabel>
              <Input
                id="project-name"
                value={draft()}
                onInput={(event) => setDraft((event.target as HTMLInputElement).value)}
              />
            </Field>
            <DialogFooter>
              <DialogClose>Cancel</DialogClose>
              <Button
                isDisabled={draft().trim() === ""}
                onPress={() => {
                  setName(draft().trim());
                  setOpen(false);
                }}
              >
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog>
          <DialogTrigger>
            <Button variant="outline">Start from a template</Button>
          </DialogTrigger>
          <DialogContent size="lg">
            <DialogHeader>
              <DialogTitle>Start from a template</DialogTitle>
              <DialogDescription>
                Each one compiles as it is, with tests to run against the simulator.
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Stack gap={3}>
                {TEMPLATES.map(([title, description]) => (
                  <Stack gap={0.5}>
                    <Text weight="medium">{title}</Text>
                    <Text color="muted">{description}</Text>
                  </Stack>
                ))}
              </Stack>
            </DialogBody>
            <DialogFooter>
              <DialogClose>Cancel</DialogClose>
              <DialogClose variant="default" onPress={() => setResult("Started from a template")}>
                Use template
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog>
          <AlertDialogTrigger>
            <Button variant="outline">Revoke API key</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Revoke this key?</AlertDialogTitle>
              <AlertDialogDescription>
                Deploys that use it start failing at once.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onPress={() => setResult("Key revoked")}>Revoke</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Button variant="destructive" onPress={() => void removeProject()}>
          Delete project
        </Button>
        <Button variant="ghost" onPress={() => void leave()}>
          Leave page
        </Button>
      </Inline>
      <Text size="sm" color="muted" aria-live="polite">
        Project: {name()}. {result()}.
      </Text>
    </Stack>
  );
}
