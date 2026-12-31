import { createHash } from 'node:crypto'
import { mark, wordmark } from './brand.mjs'

const MEGABYTE = 1_000_000

const STEPS = {
  mac: {
    needs: 'Voor een Mac met een Apple-chip, M1 of nieuwer.',
    warning:
      'Je Mac waarschuwt bij de eerste start, want de app is nog niet bij Apple aangemeld. Zo kom je verder:',
    steps: [
      "Open het bestand en sleep de app naar Programma's (Applications).",
      'Open Unfold Desktop. Je Mac zegt dat Apple de app niet kan controleren. Klik op <b>Gereed</b> (Done), niet op Verplaats naar prullenmand (Move to Trash).',
      'Ga binnen een uur naar Systeeminstellingen, Privacy en beveiliging (System Settings, Privacy &amp; Security). Klik onderaan op <b>Open toch</b> (Open Anyway) en typ het wachtwoord van je Mac.'
    ],
    after:
      'Daarna opent de app gewoon. <a href="https://support.apple.com/nl-nl/guide/mac-help/mh40617/15.0/mac/15.0">De stappen bij Apple</a>'
  },
  windows: {
    needs: 'Voor Windows 10 en 11 op een gewone pc.',
    warning:
      'Windows waarschuwt bij de eerste start, want de app is nog niet bij Microsoft aangemeld. Zo kom je verder:',
    steps: [
      'Open het bestand. Houdt je browser de download tegen, kies dan Behouden.',
      'Windows zegt dat het je pc heeft beveiligd. Klik op <b>Meer informatie</b> en dan op <b>Toch uitvoeren</b>.',
      'De app installeert zich en zet een snelkoppeling op je bureaublad.'
    ],
    after:
      'Zie je geen Toch uitvoeren, dan blokkeert Windows of je werkgever apps zonder handtekening. Op die computer werkt de app nog niet.'
  },
  linux: {
    needs: 'Voor Linux op een gewone pc (x86-64).',
    warning: '',
    steps: [
      'Maak het bestand uitvoerbaar: <code>chmod +x Unfold-Desktop-*.AppImage</code>',
      'Open het. Installeren hoeft niet.'
    ],
    after: ''
  }
}

const GOOD_TO_KNOW = [
  [
    'Je Unfold',
    'Klik rechts in de app op het papieren vliegtuigje en vul het adres van je Unfold in. Dan zie je naast je eigen agents wat er op je wacht. Zonder Unfold werkt de app ook.'
  ],
  [
    'Je eigen agent',
    'Je hebt Git nodig, en Claude Code of Codex, ingelogd met je eigen abonnement. De app start wat al op je computer staat.'
  ],
  [
    'Je code',
    'Die gaat naar de AI die jij kiest, net als in je terminal. De app stuurt geen code of gebruiksgegevens naar ons of naar de makers van Orca, het programma waarop hij is gebouwd.'
  ],
  [
    'Nieuwe versies',
    'Bij het starten en daarna eens per dag vraagt de app aan unfoldhq.dev of er een nieuwe versie is. Is die er, dan zie je een melding. Bijwerken doe je zelf: download de nieuwe versie en installeer die over de oude heen. Je instellingen blijven staan. Een Mac waarschuwt dan weer één keer. Uitzetten kan in de instellingen, onder General.'
  ],
  ['Heb je Orca al?', 'Dan draait Unfold Desktop ernaast, met eigen instellingen.']
]

const STYLE = `
@font-face{font-family:Archivo;font-weight:380 800;font-stretch:100% 110%;font-display:swap;src:url(/fonts/archivo-latin.woff2) format("woff2")}
:root{color-scheme:light dark;--ink:#141a1d;--paper:#f4f6f2;--bg:var(--paper);--fg:var(--ink);--muted:#5e6b66;--raised:#fbfcfb;--accent:#cc394d;--on-accent:#fff;--line:color-mix(in oklab,var(--fg) 14%,var(--bg));--control:color-mix(in oklab,var(--fg) 50%,var(--bg))}
@media (prefers-color-scheme:dark){:root{--bg:#111619;--fg:var(--paper);--muted:#8c9a94;--raised:#1b2023;--accent:#d65162;--on-accent:#111619}}
*{box-sizing:border-box;margin:0}
body{background:var(--bg);color:var(--fg);font:400 1.0625rem/1.58 Archivo,system-ui,sans-serif;padding:clamp(1.25rem,4vw,3rem)}
main,header,footer{max-width:46rem;margin-inline:auto}
header{margin-bottom:clamp(2.5rem,8vw,5rem)}
.lockup{height:2rem;width:auto;display:block}
.lockup .ink{fill:var(--fg)}.lockup .accent{fill:var(--accent)}
h1{font-size:clamp(2.3rem,1.3rem + 4vw,4.25rem);font-weight:800;font-stretch:110%;letter-spacing:-.04em;line-height:1;margin-left:-.045em;text-wrap:balance}
h2{font-size:clamp(1.3125rem,1.2rem + .46vw,1.625rem);font-weight:700;font-stretch:106%;letter-spacing:-.014em;line-height:1.2}
.lede{font-size:clamp(1.1875rem,1.125rem + .28vw,1.375rem);line-height:1.45;max-width:38rem;margin-top:1.4rem;text-wrap:pretty}
fieldset{border:0;padding:0;margin-top:clamp(2rem,6vw,3.5rem)}
legend{font-weight:600;font-stretch:104%;padding:0;margin-bottom:.75rem}
.choices{display:flex;flex-wrap:wrap;gap:.5rem}
.choice{position:relative;display:inline-flex}
.choice input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.choice span{display:flex;align-items:center;min-height:48px;padding:.6rem 1.125rem;border:1px solid var(--control);border-radius:4px;background:var(--raised);font-weight:600;font-stretch:104%}
.choice:hover span{border-color:var(--fg)}
.choice input:checked+span{background:var(--fg);border-color:var(--fg);color:var(--bg)}
.choice input:focus-visible+span,.button:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.system{display:none;margin-top:1.5rem;padding:clamp(1.25rem,4vw,2rem);background:var(--raised);border:1px solid var(--line);border-radius:8px}
main:has(#mac:checked) .system.mac,main:has(#windows:checked) .system.windows,main:has(#linux:checked) .system.linux{display:block}
.button{display:inline-flex;align-items:center;min-height:48px;padding:.75rem 1.375rem;border-radius:4px;background:var(--accent);color:var(--on-accent);font-weight:600;font-stretch:104%;line-height:1.2;text-decoration:none}
.button:hover{background:color-mix(in oklab,var(--accent) 85%,var(--fg))}
.note{color:var(--muted);font-size:.9375rem;margin-top:.75rem}
ol{padding-left:1.35em;margin-top:1rem}.warning{margin-top:1.5rem}li+li{margin-top:.6em}li::marker{color:var(--muted);font-weight:600}
.after{margin-top:1.25rem}
a{color:inherit;text-decoration-color:var(--accent);text-decoration-thickness:2px;text-underline-offset:.2em}
code{font:.875em ui-monospace,Menlo,Consolas,monospace;background:color-mix(in oklab,var(--fg) 7%,transparent);padding:.15em .35em;border-radius:4px;overflow-wrap:anywhere}
section{margin-top:clamp(2.5rem,8vw,4.5rem)}
dl{margin-top:1.25rem;display:grid;gap:.15rem 2rem}dd{margin-bottom:1.1rem}
@media (min-width:40rem){dl{grid-template-columns:11rem 1fr}}
dt{font-weight:600;font-stretch:104%}
section>p{margin-top:1rem;max-width:38rem}
footer{margin-top:clamp(2.5rem,8vw,4.5rem);padding-top:1.25rem;border-top:1px solid var(--line);color:var(--muted);font-size:.9375rem}
summary{cursor:pointer}footer ul{list-style:none;padding:0;margin-top:.75rem}
`

const PICK_OWN_SYSTEM = `
const agent = navigator.userAgent
const own = /Windows/.test(agent) ? 'windows' : /Linux|X11/.test(agent) && !/Android/.test(agent) ? 'linux' : 'mac'
document.getElementById(own).checked = true
`

function choice({ system, label }, index) {
  return `<label class="choice"><input type="radio" name="system" id="${system}"${index === 0 ? ' checked' : ''}><span>${label}</span></label>`
}

function systemPanel(file) {
  const { needs, warning, steps, after } = STEPS[file.system]
  return `<div class="system ${file.system}">
<a class="button" href="${file.name}" download>Download voor ${file.label}</a>
<p class="note">${needs} ${Math.round(file.bytes / MEGABYTE)} MB.</p>
${warning && `<p class="warning">${warning}</p>`}
<ol>${steps.map((step) => `<li>${step}</li>`).join('')}</ol>
${after && `<p class="after">${after}</p>`}
</div>`
}

function sourceOf(inlinePart) {
  return `'sha256-${createHash('sha256').update(inlinePart).digest('base64')}'`
}

const POLICY = `default-src 'none'; style-src ${sourceOf(STYLE)}; script-src ${sourceOf(PICK_OWN_SYSTEM)}; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'`

export function downloadPage({ version, files }) {
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="robots" content="noindex,nofollow">
<title>Unfold Desktop installeren</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${STYLE}</style>
</head>
<body>
<header><svg class="lockup" viewBox="0 0 220.948 44.643" role="img" aria-label="Unfold">
<svg viewBox="${mark.bounds}" width="44.032" height="44.643"><path class="ink" d="${mark.ink}"/><path class="accent" d="${mark.accent}"/></svg>
<svg viewBox="${wordmark.viewBox}" x="55.192" y="3.256" width="165.756" height="36.392"><path class="ink" d="${wordmark.d}"/></svg>
</svg></header>
<main>
<h1>Unfold Desktop installeren</h1>
<p class="lede">Je opent er een project in, zet Claude Code of Codex aan het werk en ziet per agent of die bezig is, klaar is of op jou wacht.</p>
<fieldset><legend>Waarop ga je hem gebruiken?</legend><div class="choices">${files.map(choice).join('')}</div></fieldset>
${files.map((file) => systemPanel(file)).join('\n')}
<section><h2>Goed om te weten</h2><dl>${GOOD_TO_KNOW.map(([term, text]) => `<dt>${term}</dt><dd>${text}</dd>`).join('')}</dl></section>
<section><h2>Wat je met de app mag</h2>
<p>Unfold is een fork van <a href="https://github.com/stablyai/orca">Orca</a>. Je mag de app gebruiken, aanpassen en delen volgens de <a href="https://github.com/unfold-hq/unfold-client/blob/main/LICENSE">MIT-licentie</a>. Neem bij verspreiding de auteursrechtvermeldingen en de licentietekst mee.</p>
<p>Delen van de app zijn door anderen gemaakt en houden hun eigen licentie. Die licenties zitten in de app.</p></section>
</main>
<footer><details><summary>Versie ${version} en controlegetallen (SHA-256)</summary><ul>${files.map((file) => `<li>${file.label}: <code>${file.sha256}</code></li>`).join('')}</ul></details></footer>
<script>${PICK_OWN_SYSTEM}</script>
</body>
</html>
`
}
