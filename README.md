# neon-rush

**Neon Rush · Moto Battle Arena** è un gioco di sopravvivenza 3D per 2–20 piloti, con allenamento contro cinque bot.

[Gioca su GitHub Pages](https://varisco07.github.io/neon-rush/)

![Moto di Neon Rush nell’arena Neo Tokyo](public/art/rush.webp)

## In pista

1. Premi sul casco per scegliere nome e colore. Trascina la moto per vedere il modello 3D da ogni lato. Se il colore è già occupato, la lobby ne assegna uno libero.
2. Scegli **Crea lobby**. Attendi lo stato **Online** e condividi il link o il codice a sei cifre. Puoi aggiungere bot o rimuovere piloti.
3. Premi **Avvia partita**. L’host deve mantenere la scheda aperta e in primo piano. Se esce, la stanza si chiude.
4. Per entrare con un codice usa **Entra in lobby**. Per giocare da solo scegli **Allenamento**.

Ogni pilota ha tre vite. Perdi una vita se tocchi una scia, anche la tua, o ti schianti contro un edificio, una parete o il bordo rosa. Le scie svaniscono dopo 10 secondi. Al rientro hai una breve protezione dalle scie. Vince l’ultimo pilota rimasto.

## Neo Tokyo

Esplora una città di 800 × 800 metri tra 64 grattacieli e 4 tunnel. Le rampe verdi salgono sui 5 ponti. Puoi attraversare un sottopasso senza urtare le scie lasciate sul ponte. Le 4 rampe viola ti lanciano in aria anche se non hai raccolto il salto.

Il radar indica i tre punti energia. Passa nel cerchio per raccoglierne uno. **Puoi avere una sola energia per volta.** Finché la conservi o il suo effetto è attivo, le altre restano disponibili per gli avversari. Ogni punto ricompare altrove dopo 22–38 secondi.

- **Scudo azzurro** — assorbe il primo contatto con una scia. Scade dopo 15 secondi.
- **Turbo dorato** — parte al 100% e si consuma in 4 secondi, senza ricarica automatica.
- **Salto viola** — ti permette di saltare una volta per superare una scia.

Premi una volta **E** o fai **clic sinistro** per usare l’energia raccolta. Se perdi una vita, perdi anche l’energia.

| Azione | Tastiera e mouse | Touch |
| --- | --- | --- |
| Acceleratore | W oppure ↑ | GAS |
| Sterzo | A e D oppure ← e → | Frecce |
| Usa energia | E o clic sinistro | Fulmine |
| Freno | S o ↓ | — |
| Menu | Esc | Pausa |

## Avvio locale

Usa Node.js 22.12 o successivo. Esegui `npm ci` e poi `npm run dev`. Per avviare i test delle regole esegui `npm test`. Per la versione di produzione usa `npm run build` e `npm run preview`.

GitHub Pages serve **main /docs**. Dopo aver modificato il codice rigenera e includi la cartella `docs` nel commit.

## Tecnologia

Three.js e WebGL 2 per l’arena, Web Audio per gli effetti e tre brani sintetizzati. Le immagini del menu, del casco, della fibra di carbonio, delle facciate e del panorama sono generate e incluse in WebP. Le moto sono modelli procedurali tridimensionali. Il gioco passa alla visuale 2D dall’alto se WebGL non è disponibile.

PeerJS Cloud mette in contatto i browser. La partita è simulata dal browser dell’host a 60 passi al secondo e sincronizzata con WebRTC. Le schede dello stesso browser possono usare BroadcastChannel. Reti che limitano WebRTC o indisponibilità del servizio di segnalazione possono impedire le connessioni remote. Non esiste un server di gioco permanente. Condividi il codice solo con le persone che vuoi invitare.

I caratteri e le librerie inclusi hanno le rispettive licenze in [public/licenses](public/licenses).
