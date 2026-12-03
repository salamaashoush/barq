import { PasskeyPrompt, toast } from "@barqjs/arc";
import { layer } from "@barqjs/css";

const demo = layer("demo");
const column = demo({ maxWidth: "28rem", marginInline: "auto", width: "100%" });

export default function Passkey() {
  let attempts = 0;

  return (
    <div class={column}>
      <PasskeyPrompt
        description="The first try fails, as a dismissed browser prompt would; Retry succeeds."
        onAuthenticate={async () => {
          await new Promise((resolve) => setTimeout(resolve, 900));
          attempts += 1;
          if (attempts === 1) throw new Error("NotAllowedError");
          toast.success("Signed in with your passkey");
        }}
        onFallback={() => toast("Use your password instead")}
      />
    </div>
  );
}
