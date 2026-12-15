# Camminare insieme (prima versione)

Web app installabile (PWA) in italiano, per accompagnare il percorso di recupero.
Nessun server, nessun account: i dati restano nel `localStorage` del telefono.

## Cosa c'è
- **Oggi**: riflessione del giorno (34 schede riscritte brevi, con fonte per titolo), contatore giorni facoltativo.
- **Come sto**: check-in di umore, sonno, energia, voglia di usare, nota; propone una lettura in base alle risposte; storico 7 giorni.
- **Argomenti**: 12 temi + ricerca libera + letture salvate.
- **Parliamo**: assistente a regole, senza internet. Chiede come stai, propone letture, esercizio di respiro, chiamata alla persona di fiducia. Riconosce parole di crisi (apre subito i numeri di aiuto) e domande mediche (rimanda al medico/servizio).
- **Aiuto** sempre in alto: 112 + due numeri modificabili nelle Impostazioni (segnaposto da confermare).

## File
`index.html`, `styles.css`, `app.js` (logica), `content.js` (schede e risposte: si modifica qui il testo),
`sw.js` (offline), `manifest.webmanifest`, `icons/`.

## Provarla
Pubblicata con Netlify (collegato a questo repository, config in `netlify.toml`): ogni push su `main` aggiorna il sito.
In locale: `python -m http.server` nella cartella e aprire http://localhost:8000.
Quando si cambiano i file, aumentare `CACHE` in `sw.js` (es. `camminare-insieme-v3`) perché i telefoni scarichino la nuova versione.
