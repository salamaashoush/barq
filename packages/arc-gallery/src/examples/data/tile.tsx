import { For, createSignal } from "@barqjs/core";
import { Badge, Grid, IconButton, Image, Stack, Text, Tile, toast } from "@barqjs/arc";
import { Star } from "@barqjs/lucide/icons/star";

import { asset } from "../../gallery/asset.ts";

const ADD_ONS = [
  {
    id: "sso",
    name: "Single sign-on",
    price: "$6 / seat",
    line: "SAML and OIDC with automatic group sync.",
  },
  {
    id: "audit",
    name: "Audit log",
    price: "$4 / seat",
    line: "Twelve months of signed events and exports.",
  },
  {
    id: "sla",
    name: "99.99% SLA",
    price: "$99 / month",
    line: "Dedicated support channel and uptime credits.",
  },
];

export default function TileExample() {
  const [selected, setSelected] = createSignal<ReadonlySet<string>>(new Set(["sso", "audit"]));
  const [starred, setStarred] = createSignal(false);

  function toggle(id: string, on: boolean): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Stack gap={6}>
      <Stack gap={2}>
        <Text size="sm" weight="medium">
          A link, a button, media at the top and at the start
        </Text>
        <Grid columns={{ base: 1, cqMd: 2 }} gap={4}>
          <Tile
            href="#tiles"
            eyebrow="Guide"
            title="Set up single sign-on"
            description="Connect Acme to your identity provider in four steps."
            media={<Image src={asset("/media/aurora.svg")} alt="" aspectRatio={16 / 9} />}
            footer={
              <Text size="xs" color="muted">
                6 minute read
              </Text>
            }
          />
          <Stack gap={4}>
            <Tile
              onPress={() => toast("Opening the billing report")}
              eyebrow={<Badge variant="secondary">Report</Badge>}
              title="Billing, November"
              description="Revenue, refunds and failed payments by region."
              actions={
                <IconButton
                  label={starred() ? "Unstar" : "Star"}
                  size="sm"
                  isPressed={starred()}
                  onPress={() => setStarred(!starred())}
                >
                  <Star />
                </IconButton>
              }
            />
            <Tile
              mediaPosition="start"
              media={<Image src={asset("/media/dunes.svg")} alt="" aspectRatio={1} />}
              title="Brand assets"
              description="Logos and colours for Acme partners."
            />
            <Tile
              title="Legacy exports"
              description="Retired in October."
              isDisabled
              href="#tiles"
            />
          </Stack>
        </Grid>
      </Stack>
      <Stack gap={2}>
        <Text size="sm" weight="medium">
          Selectable — pick the add-ons you want
        </Text>
        <Grid columns={{ base: 1, cqSm: 3 }} gap={4}>
          <For each={ADD_ONS}>
            {(each) => (
              <Tile
                eyebrow={each.price}
                title={each.name}
                description={each.line}
                selected={selected().has(each.id)}
                onSelectedChange={(on) => toggle(each.id, on)}
              />
            )}
          </For>
        </Grid>
      </Stack>
    </Stack>
  );
}
