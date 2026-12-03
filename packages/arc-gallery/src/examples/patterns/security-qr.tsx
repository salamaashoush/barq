import { createSignal } from "@barqjs/core";
import {
  ApprovalReview,
  PasskeyManager,
  type PasskeyItem,
  QrVerificationCard,
  type QrVerificationStatus,
  SegmentedControl,
  Stack,
  TwoFactorSetup,
} from "@barqjs/arc";

export default function SecurityQrDemo() {
  const [qrStatus, setQrStatus] = createSignal<QrVerificationStatus>("pending", {
    ownedWrite: true,
  });
  const [passkeys, setPasskeys] = createSignal<readonly PasskeyItem[]>(
    [
      {
        id: "pk-1",
        name: "MacBook Pro Touch ID",
        createdAt: "2026-10-12T09:00:00Z",
        lastUsedAt: "2026-12-01T15:30:00Z",
        synced: true,
      },
      {
        id: "pk-2",
        name: "YubiKey 5C",
        createdAt: "2026-09-04T11:20:00Z",
        lastUsedAt: null,
      },
    ],
    { ownedWrite: true },
  );
  const [totpEnabled, setTotpEnabled] = createSignal(false, { ownedWrite: true });
  const [enrolling, setEnrolling] = createSignal(true, { ownedWrite: true });
  const [selectedCred, setSelectedCred] = createSignal("cred-passport", { ownedWrite: true });

  return (
    <Stack gap={6}>
      <Stack gap={3}>
        <SegmentedControl
          aria-label="QR verification status"
          value={qrStatus()}
          onChange={(v) => setQrStatus(v as QrVerificationStatus)}
          items={[
            { value: "pending", label: "Pending" },
            { value: "verifying", label: "Verifying" },
            { value: "verified", label: "Verified" },
            { value: "expired", label: "Expired" },
            { value: "failed", label: "Failed" },
          ]}
        />
        <QrVerificationCard
          value="openid4vp://authorize?client_id=owlid-demo&nonce=849201"
          status={qrStatus()}
          hint="Open OwlID Wallet on your phone and scan to share your verified credential."
          manualCode="OWL-8492-0194"
          deepLinkHref="#open-wallet"
          onRetry={() => setQrStatus("pending")}
        />
      </Stack>

      <ApprovalReview
        requester={{
          name: "Farida University Admissions",
          origin: "https://admissions.farida.edu",
          badge: "Verified RP",
        }}
        summary="Requests selective disclosure of age and student status via zero-knowledge proof."
        facts={[
          { id: "protocol", term: "Protocol", details: "OpenID4VP · SD-JWT" },
          { id: "retention", term: "Retention", details: "Not stored after verification" },
        ]}
        groups={[
          {
            id: "identity",
            title: "Identity Credential",
            subtitle: "Choose which credential answers this query",
            candidates: [
              { id: "cred-passport", label: "Passport · Issued Oct 2026" },
              { id: "cred-id", label: "National ID · Issued May 2026" },
            ],
            selectedCandidateId: selectedCred(),
            onSelectCandidate: setSelectedCred,
            items: [
              { id: "age", label: "age_over_18", detail: "Predicate (true)", mono: true },
              { id: "name", label: "Full legal name", detail: "Disclosed" },
            ],
          },
        ]}
        onApprove={() => {}}
        onDeny={() => {}}
      />

      <PasskeyManager
        passkeys={passkeys()}
        onAdd={() =>
          setPasskeys((prev) => [
            ...prev,
            {
              id: `pk-${String(prev.length + 1)}`,
              name: `New Passkey ${String(prev.length + 1)}`,
              createdAt: new Date().toISOString(),
            },
          ])
        }
        onRename={(id, name) =>
          setPasskeys((prev) => prev.map((item) => (item.id === id ? { ...item, name } : item)))
        }
        onRemove={(id) => setPasskeys((prev) => prev.filter((item) => item.id !== id))}
      />

      <TwoFactorSetup
        enabled={totpEnabled()}
        enrollment={
          enrolling()
            ? {
                uri: "otpauth://totp/Arc:sara@acme.dev?secret=JBSWY3DPEHPK3PXP&issuer=Arc",
                secret: "JBSWY3DPEHPK3PXP",
              }
            : undefined
        }
        recoveryCodes={
          totpEnabled() ? ["4F8K-92LM", "7P2Q-11XZ", "9R4T-66VN", "2C8M-30WB"] : undefined
        }
        onStart={() => setEnrolling(true)}
        onCancelEnrollment={() => setEnrolling(false)}
        onConfirm={() => {
          setEnrolling(false);
          setTotpEnabled(true);
        }}
        onDisable={() => setTotpEnabled(false)}
      />
    </Stack>
  );
}
