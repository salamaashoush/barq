import { Button, Link, SignInForm, Text, toast } from "@barqjs/arc";
import { layer } from "@barqjs/css";
import { Building2 } from "@barqjs/lucide/icons/building-2";

const demo = layer("demo");
const column = demo({ maxWidth: "28rem", marginInline: "auto", width: "100%" });

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function SignIn() {
  return (
    <div class={column}>
      <SignInForm
        description="Use salama@example.com with any password. Any other address is refused."
        defaultEmail="salama@example.com"
        providers={
          <Button variant="outline" onPress={() => toast("Redirecting to your identity provider")}>
            <Building2 aria-hidden="true" />
            Continue with Acme SSO
          </Button>
        }
        forgotHref="#forgot-password"
        onSubmit={async (values) => {
          await wait(800);
          if (values.email !== "salama@example.com") {
            return { fields: { email: "No account uses this address" } };
          }
          if (values.password.length < 8) return { form: "That email and password do not match." };
          toast.success(`Signed in${values.remember ? ", and remembered on this device" : ""}`);
          return undefined;
        }}
        onMagicLink={async (email) => {
          await wait(600);
          toast(`Sign-in link sent to ${email}`);
        }}
        onPasskey={async () => {
          await wait(600);
          throw new Error("The passkey was dismissed");
        }}
        footer={
          <Text size="sm" color="muted">
            No account? <Link href="#sign-up">Sign up</Link>
          </Text>
        }
      />
    </div>
  );
}
