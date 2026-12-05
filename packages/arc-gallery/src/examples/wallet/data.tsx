import type { WalletAccount, WalletOption } from "@barqjs/arc-wallet";

interface Tile {
  from: string;
  to: string;
  glyph: string;
}

function tile(look: Tile) {
  const id = `tile-${look.from.slice(1)}`;
  return (
    <svg viewBox="0 0 40 40" role="presentation">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color={look.from} />
          <stop offset="1" stop-color={look.to} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" fill={`url(#${id})`} />
      <path
        d={look.glyph}
        fill="none"
        stroke="#fff"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

const ORBIT = "M20 11a9 9 0 1 0 9 9M20 16a4 4 0 1 0 4 4";
const PEAK = "M11 27l6-12 5 8 3-4 4 8z";
const BOLT = "M22 10l-8 12h6l-2 8 8-12h-6z";
const RING = "M20 12a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM20 17v6M17 20h6";
const GRID = "M13 13h5v5h-5zM22 13h5v5h-5zM13 22h5v5h-5zM24 22v5M22 24.5h5";

export const ACCOUNTS: WalletAccount[] = [
  {
    id: "alice",
    name: "alice",
    address: "k:3f9a1c0e8b7d6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0",
    balance: "1250.5",
    unit: "ACME",
    active: true,
  },
  {
    id: "bob",
    name: "bob",
    address: "k:8c1e4b7a0d3f6c9e2b5a8d1f4c7e0b3a6d9f2c5e8b1a4d7f0c3e6b9a2d5f8c1e4",
    balance: "20",
    unit: "ACME",
  },
  {
    id: "treasury",
    name: "treasury",
    address: "w:Ue7SSh2gfvDXsb2wPp5JTdW2PCo9bPbZk9vjYxPbeLEo:keys-all",
    balance: "98765432.125",
    unit: "ACME",
  },
];

/** Built where it is drawn: the icons are elements, which belong to the component that shows them. */
export function wallets(): WalletOption[] {
  return [
    {
      id: "orbit",
      name: "Orbit",
      description: "Browser extension",
      icon: tile({ from: "#6d5efc", to: "#3b2fd6", glyph: ORBIT }),
      available: true,
      recent: true,
    },
    {
      id: "summit",
      name: "Summit Wallet",
      description: "Browser extension",
      icon: tile({ from: "#12b886", to: "#087f5b", glyph: PEAK }),
      available: true,
      tag: "Installed",
    },
    {
      id: "vault",
      name: "In-app vault",
      description: "Keys sealed in this browser",
      icon: tile({ from: "#495057", to: "#212529", glyph: RING }),
      available: true,
      accounts: ACCOUNTS.map((account) => ({ ...account, balance: undefined, active: false })),
      newAccount: true,
    },
    {
      id: "mobile",
      name: "Acme Mobile",
      description: "Scan a code with the phone app",
      icon: tile({ from: "#f76707", to: "#d9480f", glyph: GRID }),
      available: true,
    },
    {
      id: "spark",
      name: "Spark",
      description: "Desktop app",
      icon: tile({ from: "#f59f00", to: "#e67700", glyph: BOLT }),
      available: false,
      installUrl: "https://example.com/spark",
    },
    { id: "plain", name: "Nimbus", description: "Hardware wallet", available: false },
  ];
}
