import { Mail } from "@barqjs/lucide/icons/mail";
import { MessageSquare } from "@barqjs/lucide/icons/message-square";
import { Phone } from "@barqjs/lucide/icons/phone";
import { Button, Grid, ProfileCard, Stack, Text } from "@barqjs/arc";

const NOW = "2026-11-26T10:00:00Z";

export default function ProfileCardExample() {
  return (
    <Stack gap={6}>
      <Grid columns={{ base: 1, cqMd: 2 }} gap={6}>
        <Stack gap={2}>
          <Text size="xs" weight="medium" color="muted">
            Card variant
          </Text>
          <ProfileCard
            person={{ name: "Salama Ashoush" }}
            title="Design systems"
            presence="online"
            status={{ emoji: "🎧", text: "Heads down until lunch" }}
            timeZone="Africa/Cairo"
            now={NOW}
            actions={
              <>
                <Button size="sm">
                  <MessageSquare aria-hidden="true" />
                  Message
                </Button>
                <Button size="sm" variant="outline">
                  <Phone aria-hidden="true" />
                  Call
                </Button>
              </>
            }
            contacts={[
              {
                key: "email",
                label: "Email",
                value: "salama@example.com",
                href: "mailto:salama@example.com",
                icon: <Mail />,
              },
              {
                key: "phone",
                label: "Phone",
                value: "+20 100 555 0142",
                href: "tel:+201005550142",
                icon: <Phone />,
              },
            ]}
            about="Builds arc and the gallery you are reading. Ask about tokens, charts or right-to-left layout."
          />
        </Stack>
        <Stack gap={2}>
          <Text size="xs" weight="medium" color="muted">
            Side panel variant
          </Text>
          <div
            style={{
              background: "var(--sunken, var(--muted))",
              border: "1px solid var(--border)",
              "border-radius": "var(--radius-lg, 0.75rem)",
            }}
          >
            <ProfileCard
              variant="panel"
              person={{ name: "Ana Lima" }}
              title="Year 4 teacher"
              presence="away"
              status={{ emoji: "🌴", text: "On leave", expiresAt: "2026-12-01T00:00:00Z" }}
              timeZone="Europe/Lisbon"
              now={NOW}
              actions={
                <>
                  <Button size="sm">
                    <MessageSquare aria-hidden="true" />
                    Message
                  </Button>
                  <Button size="sm" variant="outline">
                    <Mail aria-hidden="true" />
                    Email
                  </Button>
                </>
              }
              contacts={[
                {
                  key: "email",
                  label: "Email",
                  value: "ana.lima@example.com",
                  href: "mailto:ana.lima@example.com",
                  icon: <Mail />,
                },
              ]}
              about="Leads Year 4 literacy and coordinates parent-teacher conferences."
            />
          </div>
        </Stack>
      </Grid>
      <Grid columns={{ base: 1, cqMd: 2 }} gap={6}>
        <Stack gap={2}>
          <Text size="xs" weight="medium" color="muted">
            Loading state
          </Text>
          <ProfileCard person={{ name: "Loading" }} loading />
        </Stack>
        <Stack gap={2}>
          <Text size="xs" weight="medium" color="muted">
            Missing person
          </Text>
          <ProfileCard person={{ name: "Removed" }} missing />
        </Stack>
      </Grid>
    </Stack>
  );
}
