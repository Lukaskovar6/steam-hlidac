// Vytvori klic pro upozorneni. Verejna cast jde do aplikace, tajna jen do souboru tajny-klic.txt.
import fs from 'node:fs'; import * as webpush from 'web-push';
if (fs.existsSync('tajny-klic.txt')) { console.log('Klíč už existuje, nechávám ho beze změny.'); process.exit(0); }
const k = webpush.generateVAPIDKeys(), c = JSON.parse(fs.readFileSync('web/config.json', 'utf8'));
fs.writeFileSync('tajny-klic.txt', k.privateKey); fs.writeFileSync('web/config.json', JSON.stringify({ ...c, klic: k.publicKey }, null, 2) + '\n'); console.log('Klíč je v souboru tajny-klic.txt.');
