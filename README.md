# OpenTill

A till for a desktop and a POS terminal. Sales, stock, customers, and credit or debit notes are stored on the device, so the counter keeps working when the network drops.

This is not an EFRIS system. Receipts are till receipts stored on the device. They are not fiscal documents and they are not sent to URA.

## Sign in

- Cashier: `cashier` / `1234`
- Manager: `manager` / `2468`

Online and offline follow the network on this machine. There is no manual switch.

## Run it

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000 on this computer, or install the page as an app (Chrome: install icon in the address bar). On a POS terminal, open the same address while it is on the network once. After that, the installed app opens from the device. The app is a Next.js client. Receipts stay in the browser database on that machine.

Desktop window:

```bash
npm run desktop
```

Packaged files, with no dev server:

```bash
npm run build
npm run start
npx electron .
```

`npm run start` serves the built Next.js app. Point `OPENTILL_URL` at that address if the desktop window should open the built copy. To let other terminals on the LAN use it, open port 3000 from `npm run start`.

## Offline

- Offline mode keeps every receipt on this till.
- If the network drops, the sale is still stored. The sale is not blocked.
- Nothing on this till is submitted as an EFRIS document.

## Keys

- F2 focuses search
- A barcode scanner should type into search and send Enter
- F8 opens the receipt preview
