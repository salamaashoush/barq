import { ResetPasswordForm } from "@barqjs/arc";
import { layer } from "@barqjs/css";

const demo = layer("demo");
const column = demo({ maxWidth: "28rem", marginInline: "auto", width: "100%" });

export default function ResetPassword() {
  return (
    <div class={column}>
      <ResetPasswordForm
        signInHref="#sign-in"
        onSubmit={async (password) => {
          await new Promise((resolve) => setTimeout(resolve, 800));
          if (password.includes("password"))
            return { form: "That password appears in known breaches. Choose another." };
          return undefined;
        }}
      />
    </div>
  );
}
