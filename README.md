<div align="center">

<img src="build/appicon.png" alt="" width="96" height="96">

# Masar

**Find out where your connection slows down, and prove it.**

A Windows app for route tracing (MTR), speed tests, DNS lookups and port checks, in Arabic and English.

[![Release](https://img.shields.io/github/v/release/mhmdrfx/Masar?label=release&color=0f5f6b)](https://github.com/mhmdrfx/Masar/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/mhmdrfx/Masar/ci.yml?branch=main&label=CI)](https://github.com/mhmdrfx/Masar/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-0f5f6b)](LICENSE)

**[Download for Windows 10 and 11](https://github.com/mhmdrfx/Masar/releases/latest)** &nbsp;·&nbsp; **[اقرأها بالعربية](README.ar.md)**

<img src="docs/screenshots/masar-trace-en.gif" alt="A route trace running in Masar: samples arrive every second, the verdict appears after 20 of them, and every router is listed with its loss, average and jitter" width="100%">

</div>

## What it does

Masar answers the question behind most connection problems: is the fault in your own network, at your provider, or further away? It gives the verdict in plain words first, with the measurements below it.

| Tool | What you get |
| :--- | :--- |
| **Trace route** | Every router between you and the target, checked once a second over ICMP, TCP or UDP. Shows loss, latency and jitter for each one, its network and location, and a chart of recent samples. |
| **Speed test** | Download, upload and latency, with the line idle and under load, so you can see why calls break up during a download. Uses multiple connections or one, and keeps your past results. |
| **DNS records** | A, AAAA, CNAME, MX, NS, TXT, SOA, CAA and PTR records with the time of each reply. Supports encrypted queries (DoH) and shows DNSSEC status. |
| **Ports and certificate** | Which TCP ports answer on a host and how quickly, and whether its TLS certificate is valid. |
| **Reports** | A printable report to send to your provider (PDF), plus CSV, JSON and a text summary. |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/masar-speed-live-en.png" alt="A speed test in progress, with a live dial"></td>
    <td width="50%"><img src="docs/screenshots/masar-speed-score-en.png" alt="The speed test result, with a verdict and notes on how far to trust it"></td>
  </tr>
  <tr>
    <td align="center">Speed test in progress</td>
    <td align="center">Result, and how far to trust it</td>
  </tr>
</table>

The images use sample data, and the trace plays at four times its real speed.

### Why trust the results

- **No early verdicts.** A trace is judged only after 20 samples, and a single lost packet is ignored.
- **No false blame.** Many routers ignore probes on purpose. Masar blames one only when its loss or delay reaches the destination.
- **Honest speeds.** The warm-up and the slowest and fastest slices are left out. Masar tells you when the test server is far away or something could not be measured.

### Made to be comfortable

- Arabic (right to left) and English, switched with one click.
- Three themes: charcoal, paper and high contrast, or match the system.
- Works with the keyboard alone, and is designed with screen readers and Windows contrast themes in mind.

## Install

1. Download **`Masar-Setup.exe`** from the [latest release](https://github.com/mhmdrfx/Masar/releases/latest).
2. Run it and follow the steps. Windows asks for permission to install.
3. Open Masar from the desktop or the Start menu.

It needs 64-bit Windows 10 or 11. Masar runs without administrator rights; only the UDP trace may need them. New versions are offered inside the app.

<details>
<summary><strong>Windows warns about an unknown publisher</strong></summary>

<br>

Masar is not digitally signed yet, so this warning is expected. To check that your file is the published one, run this command in the download folder and compare the result with `Masar-Setup.exe.sha256` on the release page:

```powershell
(Get-FileHash .\Masar-Setup.exe).Hash
```

Every published installer is built from this repository by [GitHub Actions](.github/workflows/release.yml).

</details>

<details>
<summary><strong>Install with winget</strong></summary>

<br>

Not available yet: the package is [waiting for Microsoft's approval](https://github.com/microsoft/winget-pkgs/pull/476844). Once it is accepted, this command will work:

```powershell
winget install mhmdrfx.Masar
```

</details>

## Keyboard shortcuts

| Keys | Action |
| :--- | :--- |
| `Ctrl` `+` / `Ctrl` `-` | Make the interface larger or smaller |
| `Ctrl` `0` | Return to the normal size |
| `Ctrl` `L` | Switch between Arabic and English |
| `Ctrl` `B` | Fold or unfold the sidebar |

## Privacy

Masar has no servers of its own and collects no data about you. There is no telemetry, tracking, analytics or advertising. Reports, settings and speed test history stay on your device.

It connects to the internet only for the purposes below. As with any connection, the services it reaches can see your IP address.

| When | What Masar contacts |
| :--- | :--- |
| **Shortly after it starts** | GitHub (`api.github.com`), to check for a new version. To stop this, turn off "Check automatically at startup" in Settings. An update is downloaded only when you choose to install it, and its SHA-256 checksum is verified first. |
| **You open the speed screen** | `speed.cloudflare.com`, to find the test server and show your provider and public IP address. The test itself starts only when you run it. |
| **You run a speed test** | `speed.cloudflare.com` for speed, and the public DNS services of Cloudflare, Google, Quad9 and OpenDNS for response times. |
| **You run a trace** | The target you enter. To name the routers on the way, Masar asks your DNS server for their names, and sends their public IP addresses to `ipwho.is` and Team Cymru (over DNS) for their network and location. Private addresses are never sent to these two services. |
| **You look up DNS, scan ports or check a certificate** | Only the DNS server you select and the targets you enter. |

## Build from source

You need [Go](https://go.dev/dl/) 1.26 or later, [Node.js](https://nodejs.org/) 22 or later, and [NSIS](https://nsis.sourceforge.io/) 3 for the installer.

```powershell
git clone https://github.com/mhmdrfx/Masar.git
cd Masar
go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.1

npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
go test ./...

wails build -nsis
```

The app and the installer are written to `build/bin/`. Use `wails dev` while developing, or `npm --prefix frontend run dev` to work on the interface in a browser with sample data.

| Path | Contents |
| :--- | :--- |
| `internal/mtr` | Trace engine and the health verdict |
| `internal/nettools` | Speed test, DNS, ports and TLS |
| `app.go`, `updater.go` | Methods the interface calls, and in-app updates |
| `frontend/src` | React interface: `screens`, `ui`, `hooks`, and `lib` for verdicts, text and reports |
| `build/windows` | Icon, manifest and installer script |
| `docs` | Screenshots, release notes and the [release guide](docs/RELEASING.md) |

## Help and contributing

- Found a bug or have an idea? [Open an issue](https://github.com/mhmdrfx/Masar/issues/new/choose) in Arabic or English.
- Found a security problem? Report it privately, as described in [SECURITY.md](SECURITY.md).
- Sending a pull request? Run the tests above first, and add a test with each bug fix.

## License

[MIT](LICENSE). Made with ❤️ in 🇸🇦
