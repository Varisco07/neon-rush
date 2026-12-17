# neon-rush

**Neon Rush · Moto Battle Arena** è un gioco di sopravvivenza 3D per 2–8 piloti, con allenamento contro cinque bot.

[Gioca su GitHub Pages](https://varisco07.github.io/neon-rush/)

![Moto di Neon Rush nell’arena Neo Tokyo](public/art/rush.webp)

## In pista

1. Premi sul casco per scegliere nome e colore. Se il colore è già occupato, la lobby ne assegna uno libero.
2. Scegli **Crea lobby**. Attendi lo stato **Online** e condividi il link o il codice a sei cifre. Puoi aggiungere bot o rimuovere piloti.
3. Premi **Avvia partita**. L’host deve mantenere la scheda aperta e in primo piano. Se esce, la stanza si chiude.
4. Per entrare con un codice usa **Entra in lobby**. Per giocare da solo scegli **Allenamento**.

La moto accelera automaticamente. Ogni pilota ha tre vite. Le scie degli avversari e il bordo dell’arena fanno esplodere la moto. La propria scia è innocua e svanisce dopo 10 secondi. Il rientro include un breve scudo. Vince l’ultimo pilota rimasto.

| Azione | Tastiera | Touch |
| --- | --- | --- |
| Sterzo | A e D oppure ← e → | Frecce |
| Turbo | Spazio, W o ↑ | Fulmine |
| Freno | S o ↓ | — |
| Menu | Esc | Pausa |

## Avvio locale

Usa Node.js 22.12 o successivo. Esegui `npm ci` e poi `npm run dev`. Per avviare i test delle regole esegui `npm test`. Per la versione di produzione usa `npm run build` e `npm run preview`.

GitHub Pages serve **main /docs**. Dopo aver modificato il codice rigenera e includi la cartella `docs` nel commit.

## Tecnologia

Three.js e WebGL 2 per l’arena, Web Audio per gli effetti e tre brani sintetizzati. Le immagini del menu, del casco e del panorama sono generate e incluse in WebP. Le moto sono modelli procedurali tridimensionali. Il gioco passa alla visuale 2D dall’alto se WebGL non è disponibile.

PeerJS Cloud mette in contatto i browser. La partita è simulata dal browser dell’host a 60 passi al secondo e sincronizzata con WebRTC. Le schede dello stesso browser possono usare BroadcastChannel. Reti che limitano WebRTC o indisponibilità del servizio di segnalazione possono impedire le connessioni remote. Non esiste un server di gioco permanente. Condividi il codice solo con le persone che vuoi invitare.

I caratteri e le librerie inclusi hanno le rispettive licenze in [public/licenses](public/licenses).
